import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { once } from 'node:events';
import express from 'express';
import jwt from 'jsonwebtoken';
import PDFDocument from 'pdfkit';
import { catalogueLimiter } from '../src/middleware/rateLimitMiddleware.js';
import swagger from '../src/config/swagger.js';
import { summarize } from '../src/services/reportService.js';

// Run under node --test in an isolated worker. Replace db.js before either
// the middleware or router can import the production client.
process.env.JWT_SECRET = 'isolated-report-test-only';
const dbURL = new URL('../src/db.js', import.meta.url).href;
const hook = registerHooks({
  load(url, context, next) {
    if (url === dbURL) {
      return { shortCircuit: true, format: 'module', source: 'export default { book: {}, user: {} };' };
    }
    return next(url, context);
  }
});
const { default: db } = await import(dbURL);
const { default: routes } = await import('../src/routes/reportRoutes.js');
hook.deregister();

const book = {
  title: 'Filosofía y educación', isbn: null, publisher: 'Edición académica',
  authors: [{ author: { name: 'María Pérez' } }],
  categories: [{ category: { id: 1, name: 'Filosofía' } }],
  price: { toString: () => '19.99' }, inventory: { quantity: 3 }
};
const missing = { title: 'Sin datos', isbn: null, publisher: null,
  authors: [], categories: [], price: null, inventory: null };
let server, rows, query;

before(async () => {
  const app = express();
  app.use('/api/reports', routes);
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
});
after(() => server.close());
beforeEach(async () => {
  await catalogueLimiter.resetKey('127.0.0.1');
  db.category = { findUnique: async ({ where }) => where.name === 'Filosofía' ? where : null };
  rows = [book];
  query = undefined;
  db.user.findUnique = async ({ where }) => ({
    isActive: true, role: { name: where.id === 1 ? 'ADMIN' : 'USER' }
  });
  db.book.findMany = async options => {
    query = options;
    return rows;
  };
});

function request(id, report = 'inventory') {
  const headers = {};
  if (id) headers.authorization = 'Bearer ' + jwt.sign({ userId: id }, process.env.JWT_SECRET);
  return fetch(`http://127.0.0.1:${server.address().port}/api/reports/${report}`, { headers });
}

async function pdfPages(report = 'inventory') {
  const response = await request(1, report);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'application/pdf');
  const name = report === 'inventory' ? 'inventario' : 'estadisticas';
  assert.equal(response.headers.get('content-disposition').replaceAll('"', ''),
    'attachment; filename=' + name + '-libreria-pangea.pdf');
  const content = Buffer.from(await response.arrayBuffer()).toString('latin1');
  assert.ok(content.startsWith('%PDF-'));
  assert.ok(content.trimEnd().endsWith('%%EOF'));
  return content.match(/\/Type \/Page\b/g).length;
}

test('ADMIN downloads a PDF of active titles only', async () => {
  assert.equal(await pdfPages(), 1);
  assert.deepEqual(query.where, { isActive: true });
});
test('missing token rejected before inventory lookup', async () => {
  assert.equal((await request()).status, 401);
  assert.equal(query, undefined);
});
test('regular user rejected before inventory lookup', async () => {
  assert.equal((await request(2)).status, 403);
  assert.equal(query, undefined);
});
test('empty inventory generates one page and zero totals', async () => {
  rows = [];
  assert.deepEqual(summarize(rows), { titles: 0, units: 0, outOfStock: 0, valueCents: 0n });
  assert.equal(await pdfPages(), 1);
});
test('missing fields, zero quantities and exact centavo arithmetic', async t => {
  rows = [book, missing, { ...book, inventory: { quantity: 0 } },
    { ...missing, inventory: { quantity: 4 } },
    { ...book, price: '0.10', inventory: { quantity: 7 } }];
  assert.deepEqual(summarize(rows), { titles: 5, units: 14, outOfStock: 2, valueCents: 6067n });
  const spy = t.mock.method(PDFDocument.prototype, 'text');
  assert.equal(await pdfPages(), 1);
  const labels = spy.mock.calls.map(call => call.arguments[0]);
  for (const label of ['LIBRERÍA PANGEA', 'Reporte de inventario', 'Bs 60,67', 'Bs 19,99',
    'María Pérez', 'Filosofía', 'Edición académica', '—']) assert.ok(labels.includes(label));
  assert.equal(summarize([{ price: '99999999.99', inventory: { quantity: 10000001 } }]).valueCents,
    9999999999n * 10000001n);
});
test('multiple pages repeat table headers and page numbers', async t => {
  rows = Array.from({ length: 100 }, (_, i) => ({ ...book, title: 'Libro ' + i }));
  const spy = t.mock.method(PDFDocument.prototype, 'text');
  const pages = await pdfPages();
  assert.ok(pages > 1);
  const labels = spy.mock.calls.map(call => call.arguments[0]);
  assert.equal(labels.filter(s => s === 'Título').length, pages);
  assert.equal(labels.filter(s => s.startsWith('Libro ')).length, 100);
  for (let i = 1; i <= pages; i++) assert.ok(labels.includes('Página ' + i));
});
test('oversized unbroken text can continue across pages', async () => {
  rows = [{ ...book, publisher: 'W'.repeat(2000) }];
  assert.ok(await pdfPages() > 2);
});
test('query failures do not expose internal details', async () => {
  db.book.findMany = async () => { throw new Error('private'); };
  const response = await request(1);
  assert.equal(response.status, 500);
  assert.doesNotMatch(await response.text(), /private/);
});
test('render failure returns JSON without PDF headers', async t => {
  t.mock.method(PDFDocument.prototype, 'text', () => { throw new Error('private'); });
  const response = await request(1);
  assert.equal(response.status, 500);
  assert.equal(response.headers.get('content-disposition'), null);
  assert.match(response.headers.get('content-type'), /application\/json/);
  assert.doesNotMatch(await response.text(), /private/);
});

test('asynchronous PDF stream errors are handled before sending headers', async t => {
  t.mock.method(PDFDocument.prototype, 'end', function () {
    queueMicrotask(() => this.destroy(new Error('private')));
  });
  const response = await request(1);
  assert.equal(response.status, 500);
  assert.equal(response.headers.get('content-disposition'), null);
  assert.doesNotMatch(await response.text(), /private/);
});

test('statistics PDF requires an authenticated administrator', async () => {
  assert.equal((await request(undefined, 'statistics')).status, 401);
  assert.equal((await request(2, 'statistics')).status, 403);
  assert.equal(query, undefined);
});

test('statistics PDF draws proportional bars and availability arcs', async t => {
  rows = [book, book, { ...missing, inventory: { quantity: 3 } }, missing, book];
  const arcs = t.mock.method(PDFDocument.prototype, 'arc');
  const rects = t.mock.method(PDFDocument.prototype, 'rect');
  const text = t.mock.method(PDFDocument.prototype, 'text');
  assert.equal(await pdfPages('statistics'), 1);
  assert.deepEqual(query.where, { isActive: true });
  const labels = text.mock.calls.map(c => c.arguments[0]);
  for (const label of ['Bs 179,91', 'Sin categoría', 'Filosofía', 'Disponibles', 'Agotados',
    'Libros por categoría', 'Unidades en stock por categoría', 'Página 1']) assert.ok(labels.includes(label), label);
  assert.equal(arcs.mock.calls.length, 2);
  const [first, last] = arcs.mock.calls.map(c => c.arguments);
  assert.equal(first[4], last[3]);
  assert.equal((first[4] - first[3]) / (last[4] - first[3]), 4 / 5);
  const bars = rects.mock.calls.map(c => c.arguments).filter(([x,,, h]) => x > 400 && h === 10);
  assert.equal(bars.length, 8);
  assert.ok(Math.abs(bars[5][2] / bars[1][2] - 2 / 3) < 1e-6);
  assert.ok(Math.abs(bars[7][2] / bars[3][2] - 1 / 3) < 1e-6);
});

test('statistics handles empty and entirely depleted inventory', async t => {
  const arcs = t.mock.method(PDFDocument.prototype, 'arc');
  const text = t.mock.method(PDFDocument.prototype, 'text');
  rows = [];
  assert.equal(await pdfPages('statistics'), 1);
  assert.ok(text.mock.calls.some(c => c.arguments[0] === 'No hay libros activos para mostrar.'));
  assert.equal(arcs.mock.calls.length, 0);
  rows = [missing];
  assert.equal(await pdfPages('statistics'), 1);
  assert.equal(arcs.mock.calls.length, 1);
});

test('statistics keeps long names across pages', async t => {
  rows = [{ ...book, categories: [{ category: { id: 1, name: 'W'.repeat(2000) } }] }];
  const text = t.mock.method(PDFDocument.prototype, 'text');
  const pages = await pdfPages('statistics');
  assert.ok(pages > 2);
  const labels = text.mock.calls.map(c => c.arguments[0]);
  assert.equal(labels.filter(s => /^W+$/.test(s)).join('').length, 2000);
  assert.equal(labels.filter(s => s === 'Libros por categoría').length, pages);
});

async function cataloguePdf(filter = '', id) {
  const response = await request(id, 'catalogue' + filter);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'application/pdf');
  assert.equal(response.headers.get('content-disposition').replaceAll('"', ''), 'attachment; filename=catalogo-libreria-pangea.pdf');
  const text = Buffer.from(await response.arrayBuffer()).toString('latin1');
  assert.ok(text.startsWith('%PDF-') && text.trimEnd().endsWith('%%EOF'));
  return text;
}

test('public PDF includes every active title across pages and omits internal data', async t => {
  const text = t.mock.method(PDFDocument.prototype, 'text');
  rows = Array.from({ length: 100 }, (_, i) => ({
    ...book, id: 876543, title: 'Título ' + i, publisher: 'INTERNO',
    inventory: { quantity: 987654 }, user: { name: 'PRIVADO' },
  }));
  rows[1].inventory = null;
  rows[2].price = null;
  const pdf = await cataloguePdf();
  assert.deepEqual(query.where, { isActive: true });
  assert.deepEqual(query.select.authors.where, { author: { isActive: true } });
  assert.deepEqual(Object.keys(query.select).sort(), ['authors', 'inventory', 'isbn', 'price', 'title']);
  assert.equal(pdf.match(/\/Type \/Page\b/g).length, 17);
  const labels = text.mock.calls.map(call => call.arguments[0]);
  assert.equal(labels.filter(s => s.startsWith('Título ')).length, 100);
  for (const value of ['Título 99', 'Página 17 de 17', 'Todas las categorías', 'LIBRERÍA PANGEA',
    'María Pérez', 'Bs 19,99', 'Consultar precio', 'Disponible', 'Agotado', 'Generado en Bolivia',
    'Tel. +591 70187001', 'Instagram @libreria_pangea']) assert.ok(labels.includes(value), value);
  assert.doesNotMatch(labels.join(' '), /876543|987654|INTERNO|PRIVADO|inventario|unidades|stock/i);
  assert.match(pdf, /wa\.me\/59170187001/);
  assert.match(pdf, /google\.com\/maps/);
});

test('customers can download a category including more than one web page', async t => {
  rows = Array.from({ length: 15 }, (_, i) => ({ ...book, title: 'Obra ' + i }));
  const text = t.mock.method(PDFDocument.prototype, 'text');
  const pdf = await cataloguePdf('?category=Filosof%C3%ADa', 2);
  assert.deepEqual(query.where, { isActive: true, categories: { some: { category: { name: 'Filosofía' } } } });
  assert.equal(pdf.match(/\/Type \/Page\b/g).length, 3);
  const labels = text.mock.calls.map(call => call.arguments[0]);
  assert.equal(labels.filter(s => s === 'Filosofía').length, 3);
  assert.ok(labels.includes('Obra 14'));
});

test('invalid filters and unknown categories never query books', async () => {
  for (const filter of ['category=', 'category=%20', 'category=A&category=B', 'category[]=A',
    'category=%00', 'category=' + 'X'.repeat(101), 'page=2']) {
    assert.equal((await request(null, 'catalogue?' + filter)).status, 400);
  }
  assert.equal((await request(null, 'catalogue?category=Desconocida')).status, 404);
  assert.equal(query, undefined);
});

test('an empty category still has a printable page', async t => {
  rows = [];
  const text = t.mock.method(PDFDocument.prototype, 'text');
  const pdf = await cataloguePdf('?category=Filosof%C3%ADa');
  assert.equal(pdf.match(/\/Type \/Page\b/g).length, 1);
  assert.ok(text.mock.calls.some(call => call.arguments[0].startsWith('No hay libros')));
});

test('only bounded ISBN JPEGs are embedded, other sources get vector placeholders', async t => {
  // 40 x 60 plain JPEG fixture. No cover provider is contacted.
  const jpeg = Buffer.from('/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAA8ACgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD5/ooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigD//Z', 'base64');
  const localFetch = globalThis.fetch;
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.startsWith('http://127.0.0.1:')) return localFetch(url, options);
    calls.push({ url, options });
    const headers = { 'Content-Type': 'image/jpeg' };
    if (url.includes('0306406152')) return new Response(jpeg, { headers });
    if (url.includes('080442957X')) return new Response(Buffer.alloc(200000), { headers });
    if (url.includes('9780306406157')) return new Response('unavailable', { status: 404 });
    throw new Error('network');
  });
  rows = [null, 'https://invalid.test/photo', '0-306-40615-2', '080442957X', '9780306406157', '9786073117364']
    .map(isbn => ({ ...book, isbn }));
  const text = t.mock.method(PDFDocument.prototype, 'text');
  const pdf = await cataloguePdf();
  assert.equal(calls.length, 4);
  for (const { url, options } of calls) {
    assert.match(url, /^https:\/\/covers\.openlibrary\.org\/b\/isbn\/[0-9X]+-M\.jpg\?default=false$/);
    assert.equal(options.redirect, 'error');
    assert.ok(options.signal);
  }
  assert.equal(text.mock.calls.filter(c => c.arguments[0] === 'PANGEA').length, 5);
  assert.match(pdf, /\/Subtype \/Image/);
  assert.doesNotMatch(pdf, /invalid\.test|0306406152/);
  await cataloguePdf();
  assert.equal(calls.length, 4);
});

test('oversized results fail explicitly and query errors are private', async () => {
  rows = Array(501).fill(book);
  assert.equal((await request(null, 'catalogue')).status, 422);
  assert.equal(query.take, 501);
  db.book.findMany = async () => { throw new Error('private'); };
  const response = await request(null, 'catalogue');
  assert.equal(response.status, 500);
  assert.doesNotMatch(await response.text(), /private/);
  assert.equal(response.headers.get('content-disposition'), null);
});

test('public catalogue traffic is rate limited independently of administrative reports', async () => {
  for (let i = 0; i < 10; i++) assert.equal((await request(null, 'catalogue?category=')).status, 400);
  const limited = await request(null, 'catalogue');
  assert.equal(limited.status, 429);
  assert.ok(limited.headers.get('retry-after'));
  assert.equal((await request(null, 'statistics')).status, 401);
  assert.equal(await pdfPages(), 1);
});

test('Swagger marks the catalogue PDF as public with an optional category', () => {
  const operation = swagger.paths['/api/reports/catalogue'].get;
  assert.deepEqual(operation.security, []);
  assert.equal(operation.parameters[0].name, 'category');
  assert.equal(operation.responses[200].content['application/pdf'].schema.format, 'binary');
  assert.ok(operation.responses[429]);
});

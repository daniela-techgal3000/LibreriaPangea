import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import express from 'express';
import jwt from 'jsonwebtoken';
import swagger from '../src/config/swagger.js';
import { validate } from '../prisma/seed.js';
import { currentYear, duplicateErrors, limits, validateCatalog } from '../../catalogValidation.mjs';

process.env.JWT_SECRET = 'isolated-catalog-test';
const url = new URL('../src/db.js', import.meta.url).href;
const hook = registerHooks({
  load(target, context, next) {
    if (target !== url) return next(target, context);
    return { shortCircuit: true, format: 'module', source: 'export default {}' };
  }
});
const { default: db } = await import(url);
const { catalogJsonError } = await import('../src/utils/catalogInput.js');
const app = express();
app.use(express.json());
app.use(catalogJsonError);
const paths = { book: 'books', category: 'categories', author: 'authors' };
for (const [kind, path] of Object.entries(paths)) {
  const { default: router } = await import('../src/routes/' + kind + 'Routes.js');
  app.use('/api/' + path, router);
}
hook.deregister();

let server, writes;
before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
});
after(() => server.close());
beforeEach(() => {
  writes = [];
  db.user = { findUnique: async ({ where }) => ({
    isActive: true, role: { name: where.id === 1 ? 'ADMIN' : 'USER' }
  }) };
  db.$transaction = callback => callback(db);
  for (const kind of Object.keys(paths)) {
    const record = { id: 1, name: 'Ciencia', isbn: '0-306-40615-2', isActive: true };
    db[kind] = {
      findMany: async () => [record],
      count: async ({ where }) => where.id.in.filter(id => id === 1).length,
      ...Object.fromEntries(['create', 'update', 'delete'].map(method => [method, async args => {
        writes.push({ kind, method, ...args });
        return args.data;
      }])),
    };
  }
});

async function request(path, body, method = 'POST', user = 1) {
  const headers = { 'Content-Type': 'application/json' };
  if (user) headers.authorization = 'Bearer ' + jwt.sign({ userId: user }, process.env.JWT_SECRET);
  const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
    method, headers, body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  return { status: response.status, ...await response.json() };
}

test('all seed books, names, categories, prices and quantities remain compatible', () => {
  const rows = JSON.parse(readFileSync(new URL('../prisma/catalog.json', import.meta.url)));
  assert.equal(validate(rows).books, rows.length);
  const seen = [];
  for (const { edition, category, authors, quantity, ...book } of rows) {
    const { data, errors } = validateCatalog('book', book);
    assert.deepEqual(errors, {}, edition);
    assert.deepEqual(duplicateErrors('book', data, seen, null), {});
    seen.push(data);
    for (const name of authors) assert.deepEqual(validateCatalog('author', { name }).errors, {});
    assert.deepEqual(validateCatalog('category', { name: category }).errors, {});
    assert.ok(Number.isInteger(quantity) && quantity >= 0);
  }
  const withQuantity = quantity => [{ ...rows[0], quantity }, ...rows.slice(1)];
  validate(withQuantity(2147483647));
  for (const q of [-1, 0.5, '1', 2147483648]) assert.throws(() => validate(withQuantity(q)), /quantity/);
});

test('text boundaries and optional values', () => {
  for (const [kind, fields] of Object.entries(limits)) {
    for (const [key, max] of Object.entries(fields)) {
      const input = kind === 'book' ? { title: 'Libro' } : { name: 'Nombre' };
      const atLimit = key === 'isbn' ? ' '.repeat(max - 10) + '0306406152' : 'ñ'.repeat(max);
      assert.deepEqual(validateCatalog(kind, { ...input, [key]: atLimit }).errors, {});
      for (const value of [atLimit + 'a', {}, false, 12, [], 'a\0b']) {
        assert.ok(validateCatalog(kind, { ...input, [key]: value }).errors[key]);
      }
    }
  }
  const cleared = { publisher: null, isbn: null, publicationYear: null, price: null, description: null };
  assert.deepEqual(validateCatalog('book', { ...cleared, isbn: ' ', price: '' }, true).data, cleared);
});

test('ISBN checksums, year and decimal boundaries', () => {
  const check = values => validateCatalog('book', { title: 'Libro', ...values });
  for (const isbn of ['0-8044-2957-x', '0306406152', '978 0 306 40615 7', '9791090636071']) {
    assert.deepEqual(check({ isbn }).errors, {}, isbn);
  }
  for (const [key, values] of Object.entries({
    isbn: ['123', '9780306406158', '0306406153', '4006381333931', 'X306406152'],
    price: [-1, '0.001', 100000000, '1e4', true, [], {}, 'NaN', Infinity],
    publicationYear: [0, -1, currentYear() + 1, '2e3', 1.2, true, [], {}],
    authorIds: [[0], ['1'], [1, 1], [2147483648], [false], null],
    categoryIds: [[-1], [1.2], [1, 1], '1', {}],
  })) {
    for (const value of values) assert.ok(check({ [key]: value }).errors[key], key + ' ' + value);
  }
  assert.equal(check({ price: 0, publicationYear: '1' }).data.price, '0');
  assert.deepEqual(check({ price: '99999999.99', publicationYear: currentYear() }).errors, {});
});

test('ADMIN checks, malformed JSON, unexpected fields, whitespace and invalid path IDs prevent writes', async () => {
  for (const path of Object.values(paths)) {
    const key = path === 'books' ? 'title' : 'name';
    const body = { [key]: 'Texto' };
    assert.equal((await request(path, body, 'POST', null)).status, 401);
    assert.equal((await request(path, body, 'POST', 2)).status, 403);
    for (const input of ['{', null, [], {}, { [key]: '  ' }, { [key]: 1 }, { ...body, isActive: true }]) {
      const result = await request(path, input);
      assert.equal(result.status, 400);
      assert.ok(result.errors);
    }
    for (const id of ['0', '-1', '1.2', '1e2', '2147483648']) {
      assert.equal((await request(path + '/' + id, body, 'PUT')).status, 400);
      assert.equal((await request(path + '/' + id, undefined, 'DELETE')).status, 400);
    }
  }
  assert.equal(writes.length, 0);
});

test('duplicates include legacy ISBNs and case/space variants, excluding the current record', async () => {
  for (const [path, body] of [['books', { title: 'Libro', isbn: '9780306406157' }],
    ['categories', { name: ' CIENCIA ' }]]) {
    assert.equal((await request(path, body)).status, 409);
    assert.equal((await request(path + '/2', body, 'PUT')).status, 409);
    assert.equal((await request(path + '/1', body, 'PUT')).status, 200);
  }
  assert.equal(writes.length, 2);
  db.book.create = async () => { throw { code: 'P2002' }; };
  assert.equal((await request('books', { title: 'Libro', isbn: '080442957X' })).status, 409);
  db.category.update = async () => { throw { code: 'P2025' }; };
  assert.equal((await request('categories/10', { name: 'Historia' }, 'PUT')).status, 404);
});

test('linked records must exist and authors must be active, omitted links remain unchanged', async () => {
  const book = { title: '  Libro ', price: 0 };
  for (const field of ['authorIds', 'categoryIds']) {
    assert.equal((await request('books', { ...book, [field]: [2] })).status, 400);
  }
  assert.equal(writes.length, 0);
  db.author.count = async ({ where }) => where.isActive ? 1 : 0;
  const result = await request('books', { ...book, authorIds: [1], categoryIds: [1] });
  assert.equal(result.status, 201);
  assert.deepEqual(result.data, { title: 'Libro', price: '0', authors: { create: [{ authorId: 1 }] },
    categories: { create: [{ categoryId: 1 }] } });
  const update = await request('books/1', { categoryIds: [], price: null }, 'PUT');
  assert.deepEqual(update.data, { price: null, categories: { deleteMany: {}, create: [] } });
});

test('public lists, author and category edits, logical deletion and category deletion', async () => {
  for (const path of Object.values(paths)) {
    assert.equal((await request(path, undefined, 'GET', null)).status, 200);
    if (path !== 'books') {
      const body = { name: "  María-José O'Neill 李  " };
      assert.equal((await request(path, body)).status, 201);
      const result = await request(path + '/1', body, 'PUT');
      assert.equal(result.status, 200);
      assert.deepEqual(result.data, { name: body.name.trim() });
    }
    assert.equal((await request(path + '/1', undefined, 'DELETE')).status, 200);
    const last = writes.at(-1);
    if (path === 'categories') assert.equal(last.method, 'delete');
    else assert.deepEqual(last.data, { isActive: false });
  }
});

test('Swagger declares the catalog validation constraints', () => {
  for (const [kind, path] of Object.entries(paths)) {
    for (const operation of [swagger.paths['/api/' + path].post, swagger.paths['/api/' + path + '/{id}'].put]) {
      const schema = operation.requestBody.content['application/json'].schema;
      assert.equal(schema.additionalProperties, false);
      for (const [key, max] of Object.entries(limits[kind])) assert.equal(schema.properties[key].maxLength, max);
      assert.ok(operation.responses[400]);
    }
  }
});

test('public catalogue selects active records and exposes availability without private fields', async () => {
  let query;
  db.book.findMany = async options => {
    query = options;
    const book = {
      id: 3, title: 'Libro', isbn: null, price: '45.50', isActive: true,
      authors: [{ author: { name: 'Adela', biography: 'Privado' } }],
      categories: [{ category: { name: 'Ciencia' } }],
      inventory: { quantity: 19 },
    };
    return [book, { ...book, id: 4, inventory: null }, { ...book, id: 5, inventory: { quantity: 0 } }];
  };
  const response = await request('books/catalogue', undefined, 'GET', null);
  assert.equal(response.status, 200);
  assert.deepEqual(query.where, { isActive: true });
  assert.deepEqual(query.select.authors.where, { author: { isActive: true } });
  assert.equal(query.take, undefined);
  assert.deepEqual(response.data[0], {
    id: 3, title: 'Libro', isbn: null, price: '45.50',
    authors: ['Adela'], categories: ['Ciencia'], available: true,
  });
  assert.deepEqual(response.data.map(book => book.available), [true, false, false]);
  await request('books/catalogue?featured=true', undefined, 'GET', null);
  assert.equal(query.take, 8);
  assert.equal(writes.length, 0);
});

test('catalogue handles empty results and keeps query errors private', async () => {
  db.book.findMany = async () => [];
  assert.deepEqual((await request('books/catalogue', undefined, 'GET', null)).data, []);
  db.book.findMany = async () => { throw new Error('private'); };
  const result = await request('books/catalogue', undefined, 'GET', null);
  assert.equal(result.status, 500);
  assert.doesNotMatch(result.message, /private/);
});

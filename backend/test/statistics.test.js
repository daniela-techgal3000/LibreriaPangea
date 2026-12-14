import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { once } from 'node:events';
import express from 'express';
import jwt from 'jsonwebtoken';
import swagger from '../src/config/swagger.js';

// Replace the client for both the router and the real authentication middleware.
process.env.JWT_SECRET = 'isolated-statistics-test';
const url = new URL('../src/db.js', import.meta.url).href;
const hook = registerHooks({
  load(target, context, next) {
    if (target !== url) return next(target, context);
    return { shortCircuit: true, format: 'module', source: 'export default { book: {}, user: {} };' };
  }
});
const { default: db } = await import(url);
const { default: routes } = await import('../src/routes/statisticsRoutes.js');
hook.deregister();

let server, query, books;
before(async () => {
  const app = express();
  app.use('/api/statistics', routes);
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
});
after(() => server.close());
beforeEach(() => {
  books = [];
  query = undefined;
  db.user.findUnique = async ({ where }) => ({
    isActive: true, role: { name: where.id === 1 ? 'ADMIN' : 'USER' }
  });
  db.book.findMany = async options => {
    query = options;
    return books;
  };
});

function request(id) {
  const headers = {};
  if (id) headers.authorization = 'Bearer ' + jwt.sign({ userId: id }, process.env.JWT_SECRET);
  return fetch(`http://127.0.0.1:${server.address().port}/api/statistics/inventory`, { headers });
}

test('ADMIN receives active inventory with overlapping categories and exact totals', async () => {
  const a = { category: { id: 1, name: 'Ciencia' } };
  const b = { category: { id: 2, name: 'Historia' } };
  books = [
    { price: { toString: () => '19.99' }, inventory: { quantity: 3 }, categories: [a, b] },
    { price: null, inventory: { quantity: 4 }, categories: [a] },
    { price: '20', inventory: null, categories: [b] },
    { price: '0.1', inventory: { quantity: 7 }, categories: [] },
    { price: null, inventory: { quantity: 0 }, categories: [] }
  ];
  const response = await request(1);
  assert.equal(response.status, 200);
  assert.deepEqual(query.where, { isActive: true });
  assert.deepEqual(await response.json(), { success: true, data: {
    titles: 5, units: 14, available: 3, outOfStock: 2, valueCents: '6067',
    categories: [
      { id: 1, name: 'Ciencia', titles: 2, units: 7 },
      { id: 2, name: 'Historia', titles: 2, units: 3 },
      { id: null, name: 'Sin categoría', titles: 2, units: 7 }
    ]
  } });
});

test('empty inventory returns zero totals', async () => {
  const response = await request(1);
  assert.deepEqual((await response.json()).data, {
    titles: 0, units: 0, available: 0, outOfStock: 0, valueCents: '0', categories: []
  });
});

test('unauthenticated requests cannot query inventory', async () => {
  assert.equal((await request()).status, 401);
  assert.equal(query, undefined);
});

test('regular users cannot query inventory', async () => {
  assert.equal((await request(2)).status, 403);
  assert.equal(query, undefined);
});

test('database errors remain private', async () => {
  db.book.findMany = async () => { throw new Error('private'); };
  const response = await request(1);
  assert.equal(response.status, 500);
  assert.doesNotMatch(await response.text(), /private/);
});

test('Swagger documents the protected endpoint and its JSON response', () => {
  const operation = swagger.paths['/api/statistics/inventory'].get;
  assert.deepEqual(operation.security, [{ bearerAuth: [] }]);
  assert.deepEqual(Object.keys(operation.responses), ['200', '401', '403', '500']);
  const schema = operation.responses[200].content['application/json'].schema;
  assert.equal(schema.properties.data.properties.valueCents.type, 'string');
});

test('Swagger describes the protected statistics PDF', () => {
  const operation = swagger.paths['/api/reports/statistics'].get;
  assert.deepEqual(operation.security, [{ bearerAuth: [] }]);
  assert.equal(operation.responses[200].content['application/pdf'].schema.format, 'binary');
});

import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { cartKey, cartSummary, createCartStore, money, priceInCents } from './src/utils/cart.js';

const guest = cartKey(null);
const book = { id: 10, available: true, price: '19.99' };
let saved;
beforeEach(() => {
  saved = new Map();
  globalThis.window = { localStorage: {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, data) => saved.set(key, data),
  } };
});

test('duplicates increase quantity and the minimum is one until removal', () => {
  const cart = createCartStore(guest);
  assert.ok(cart.add(book));
  assert.ok(cart.add(book));
  assert.deepEqual(cart.snapshot(), [{ id: 10, quantity: 2 }]);
  cart.decrease(10);
  cart.decrease(10);
  assert.equal(cart.snapshot()[0].quantity, 1);
  cart.remove(10);
  assert.deepEqual(createCartStore(guest).snapshot(), []);
  assert.equal(cartSummary([], []).canCheckout, false);
});

test('unavailable titles and quantities above known stock cannot be added', () => {
  const cart = createCartStore(guest);
  assert.equal(cart.add({ ...book, available: false }), false);
  assert.equal(cart.add({ ...book, stock: 0 }), false);
  const limited = { ...book, stock: 2 };
  assert.ok(cart.add(limited));
  assert.ok(cart.add(limited));
  assert.equal(cart.add(limited), false);
  assert.equal(cart.add({ ...book, inventory: { quantity: 2 } }), false);
  assert.equal(cart.snapshot()[0].quantity, 2);
});

test('totals use exact centavos across products, including zero and large values', () => {
  const items = [{ id: 10, quantity: 3 }, { id: 11, quantity: 2 }];
  const summary = cartSummary(items, [book, { id: 11, available: true, price: 0.1 }]);
  assert.equal(summary.lines[0].subtotal, 5997n);
  assert.equal(summary.lines[1].subtotal, 20n);
  assert.equal(summary.total, 6017n);
  assert.equal(money(summary.total), 'Bs 60,17');
  assert.equal(summary.canCheckout, true);
  assert.equal(priceInCents('99999999.99'), 9999999999n);
  assert.equal(priceInCents(0), 0n);
  for (const price of [null, undefined, true, '1.999', -1, '']) assert.equal(priceInCents(price), null);
});

test('cart rechecks price, existence and availability against current catalogue', () => {
  const items = [{ id: 10, quantity: 2 }];
  for (const books of [[], [{ ...book, available: false }], [{ ...book, stock: 1 }], [{ ...book, price: null }]]) {
    assert.equal(cartSummary(items, books).canCheckout, false);
  }
  assert.equal(cartSummary(items, [{ ...book, price: '20' }]).total, 4000n);
});

test('persistence separates guest and account carts and only saves book IDs and quantities', () => {
  const first = cartKey({ id: 1, name: 'Persona' });
  const second = cartKey({ id: 2 });
  createCartStore(first).add(book);
  createCartStore(guest).add({ ...book, id: 20 });
  assert.deepEqual(createCartStore(second).snapshot(), []);
  assert.deepEqual(createCartStore(first).snapshot(), [{ id: 10, quantity: 1 }]);
  assert.deepEqual(createCartStore(guest).snapshot(), [{ id: 20, quantity: 1 }]);
  assert.equal(saved.get(first), '[{"id":10,"quantity":1}]');
  assert.equal(createCartStore(cartKey({})).add(book), false);
});

test('malformed JSON, duplicates and invalid records are safely ignored', () => {
  for (const value of ['{', 'null', 'false', '{}', '[null,{},4]']) {
    saved.set(guest, value);
    assert.deepEqual(createCartStore(guest).snapshot(), []);
  }
  saved.set(guest, JSON.stringify([
    { id: 1, quantity: 0 }, { id: 2, quantity: -1 }, { id: 3, quantity: '1' },
    { id: 4, quantity: 1.5 }, { id: '10', quantity: 1 }, { id: 5, quantity: 1e25 },
    { id: 10, quantity: 1, price: '0' }, { id: 10, quantity: 1 },
  ]));
  assert.deepEqual(createCartStore(guest).snapshot(), [{ id: 10, quantity: 1 }]);
});

test('blocked storage leaves a working in-memory cart', () => {
  Object.defineProperty(window, 'localStorage', { get() { throw new Error('unavailable'); } });
  const cart = createCartStore(guest);
  assert.ok(cart.add(book));
  assert.equal(cart.snapshot().length, 1);
});

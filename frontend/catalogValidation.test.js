import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import useCatalogValidation, { validateForm } from './src/services/useCatalogValidation.js';

const numberField = badInput => ({ validity: { badInput } });
const form = { elements: { price: numberField(false), publicationYear: numberField(false) } };

function runValidation(kind, values, rows = [], id = null) {
  let body;
  function Form() {
    const { validate, errors } = useCatalogValidation(kind, rows, id);
    if (body === undefined) body = validate(values, form);
    return JSON.stringify(errors);
  }
  const markup = renderToStaticMarkup(createElement(Form));
  return { body, markup };
}

test('invalid book submission returns no payload and retains all entered values', () => {
  const values = Object.freeze({ title: ' ', isbn: '0306406153', price: '1.333', publicationYear: '0' });
  const { body, markup } = runValidation('book', values);
  assert.equal(body, null);
  for (const field of Object.keys(values)) assert.ok(markup.includes(field));
  assert.equal(values.price, '1.333');
});

test('incomplete browser numbers cannot silently clear optional fields', () => {
  for (const field of ['price', 'publicationYear']) {
    const invalid = { elements: { ...form.elements, [field]: numberField(true) } };
    const { fields } = validateForm('book', { title: 'Libro', [field]: '' }, invalid, [], null);
    assert.ok(fields[field]);
  }
});

test('duplicate category and ISBN feedback excludes the row being edited', () => {
  const books = [{ id: 5, title: 'Libro', isbn: '0306406152' }];
  const book = { title: 'Libro', isbn: '978-0-306-40615-7' };
  assert.match(runValidation('book', book, books).markup, /registrado/);
  assert.equal(runValidation('book', book, books, 5).body.isbn, '9780306406157');
  const categories = [{ id: 7, name: 'Ficción moderna' }];
  const input = { name: ' FICCIÓN   moderna ' };
  assert.equal(runValidation('category', input, categories).body, null);
  assert.equal(runValidation('category', input, categories, 7).body.name, input.name.trim());
});

test('author names and biographies have independent errors and preserve international spelling', () => {
  const invalid = runValidation('author', { name: ' ', biography: 'x'.repeat(5001) });
  assert.equal(invalid.body, null);
  assert.match(invalid.markup, /biography/);
  assert.match(invalid.markup, /name/);
  const name = "María-José O'Neill 李";
  assert.deepEqual(runValidation('author', { name, biography: '' }).body, { name, biography: null });
});

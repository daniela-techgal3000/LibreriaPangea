import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { insertCatalog, validate } from './seed.js'

const rows = JSON.parse(readFileSync(new URL('./catalog.json', import.meta.url), 'utf8'))

test('catalog coverage and validation failures', () => {
  const stats = validate(rows)
  assert.equal(stats.books, 100)
  assert.equal(stats.categories, 8)
  assert.ok(stats.outOfStock > 0 && stats.outOfStock < rows.length)
  assert.throws(() => validate([rows[0], { ...rows[1], isbn: rows[0].isbn },
    ...rows.slice(2)]), /Row 2: invalid or duplicate ISBN/)
  for (const patch of [{ isbn: '9780000000000' },
    { title: '' }, { authors: [] }, { category: undefined }, { price: 39 },
    { price: 351 }, { quantity: -1 }, { quantity: 1.5 }, { quantity: undefined }]) {
    assert.throws(() => validate([{ ...rows[0], ...patch }, ...rows.slice(1)]), /Row 1:/)
  }
})

function table(records = []) {
  return {
    records,
    findMany: async () => records,
    async create({ data }) {
      const record = { id: records.length + 1, isActive: true, ...data }
      records.push(record)
      return record
    }
  }
}

test('nested creates match the catalog and a second pass adds nothing', async () => {
  const tx = { book: table(), author: table(), category: table() }
  assert.equal((await insertCatalog(tx, rows)).created, 100)
  assert.equal((await insertCatalog(tx, rows)).created, 0)
  assert.equal(tx.author.records.length, validate(rows).authors)
  assert.equal(tx.category.records.length, 8)
  for (const [i, book] of tx.book.records.entries()) {
    assert.equal(book.inventory.create.quantity, rows[i].quantity)
    assert.deepEqual(book.authors.create.map(link =>
      tx.author.records[link.author.connect.id - 1].name), rows[i].authors)
    assert.equal(tx.category.records[book.categories.create.category.connect.id - 1].name, rows[i].category)
  }
})

test('existing titles, formatted ISBNs, inactive and ambiguous authors are preserved', async () => {
  const tx = {
    book: table([{ title: rows[0].title.toUpperCase(), isActive: false },
      { title: 'Otra edición', isbn: rows[1].isbn.replace('978', '978-') }]),
    author: table([{ name: rows[2].authors[0], isActive: false },
      ...[1, 2].map(id => ({ id, name: rows[3].authors[0], isActive: true }))]),
    category: table()
  }
  const before = JSON.stringify(tx)
  assert.equal((await insertCatalog(tx, rows.slice(0, 4))).skipped, 4)
  assert.equal(JSON.stringify(tx), before)
})

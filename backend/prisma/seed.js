import { readFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { pathToFileURL } from 'node:url'

const categories = ['Literatura', 'Ciencia', 'Tecnología', 'Filosofía',
  'Historia', 'Psicología', 'Literatura infantil', 'Desarrollo personal']
const key = value => value.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()
const filled = value => typeof value === 'string' && value.trim().length > 0

// Match formatted ISBNs and equivalent legacy ISBN-10 records.
function isbnKey(value) {
  const digits = value.replace(/[\s-]/g, '')
  return /^\d{9}[\dXx]$/.test(digits) ? '978' + digits.slice(0, 9) : digits.slice(0, 12)
}

export function validate(rows) {
  const editions = new Set(), titles = new Set(), isbns = new Set(), authors = new Set()
  for (const [i, b] of rows.entries()) {
    const check = (ok, field) => assert(ok, `Row ${i + 1}: invalid or duplicate ${field}`)
    check(/^\/books\/OL\d+M$/.test(b.edition) && !editions.has(b.edition), 'edition')
    editions.add(b.edition)
    check(filled(b.title) && !titles.has(key(b.title)), 'title')
    titles.add(key(b.title))
    check(Array.isArray(b.authors) && b.authors.length && b.authors.every(filled)
      && new Set(b.authors.map(key)).size === b.authors.length, 'authors')
    b.authors.forEach(name => authors.add(key(name)))
    check(categories.includes(b.category), 'category')
    check(Number.isInteger(b.price) && b.price >= 40 && b.price <= 350, 'price')
    check(Number.isInteger(b.quantity) && b.quantity >= 0 && b.quantity <= 2147483647, 'quantity')
    check(b.publisher === undefined || filled(b.publisher), 'publisher')
    const year = b.publicationYear
    check(year === undefined || (Number.isInteger(year) && year > 0 && year <= new Date().getFullYear()), 'year')
    if (b.isbn !== undefined) {
      check(typeof b.isbn === 'string' && /^97[89]\d{10}$/.test(b.isbn)
        && [...b.isbn].reduce((sum, digit, j) => sum + digit * (j % 2 ? 3 : 1), 0) % 10 === 0
        && !isbns.has(b.isbn), 'ISBN')
      isbns.add(b.isbn)
    }
  }
  assert(categories.every(name => rows.some(b => b.category === name)), 'Missing category')
  return { books: rows.length, authors: authors.size, categories: categories.length,
    isbns: isbns.size, outOfStock: rows.filter(b => !b.quantity).length }
}

// A null entry marks a name shared by multiple records. Never guess which to use.
function indexNames(records) {
  const index = new Map()
  for (const record of records) {
    const name = key(record.name)
    index.set(name, index.has(name) ? null : record)
  }
  return index
}

export async function insertCatalog(tx, rows) {
  const existing = await tx.book.findMany({ select: { title: true, isbn: true } })
  const titles = new Set(existing.map(b => key(b.title)))
  const isbns = new Set(existing.filter(b => b.isbn).map(b => isbnKey(b.isbn)))
  const authors = indexNames(await tx.author.findMany({ select: { id: true, name: true, isActive: true } }))
  const groups = indexNames(await tx.category.findMany({ select: { id: true, name: true } }))
  let created = 0
  for (const b of rows) {
    if (titles.has(key(b.title)) || (b.isbn && isbns.has(isbnKey(b.isbn)))) continue
    const group = key(b.category)
    if (groups.get(group) === null || b.authors.some(name =>
      authors.has(key(name)) && !authors.get(key(name))?.isActive)) continue

    if (!groups.has(group)) {
      groups.set(group, await tx.category.create({ data: { name: b.category } }))
    }
    const links = []
    for (const name of b.authors) {
      const id = key(name)
      if (!authors.has(id)) authors.set(id, await tx.author.create({ data: { name } }))
      links.push({ author: { connect: { id: authors.get(id).id } } })
    }
    await tx.book.create({ data: {
      title: b.title, isbn: b.isbn ?? null, publisher: b.publisher ?? null,
      publicationYear: b.publicationYear ?? null, price: b.price,
      authors: { create: links },
      categories: { create: { category: { connect: { id: groups.get(group).id } } } },
      inventory: { create: { quantity: b.quantity } }
    } })
    created++
  }
  return { created, skipped: rows.length - created }
}

async function main() {
  const rows = JSON.parse(readFileSync(new URL('./catalog.json', import.meta.url), 'utf8'))
  console.log(validate(rows))
  if (process.argv.length === 2) return
  assert(process.argv.length === 3 && process.argv[2] === '--apply', 'Expected --apply or no arguments')
  const { default: prisma } = await import('../src/db.js')
  try {
    console.log(await prisma.$transaction(tx => insertCatalog(tx, rows),
      { isolationLevel: 'Serializable', timeout: 120000 }))
  } finally {
    await prisma.$disconnect()
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch(error => {
    console.error(error.code === 'ERR_ASSERTION' ? error.message : 'Catalog seed failed: ' + (error.code ?? error.name))
    process.exitCode = 1
  })
}

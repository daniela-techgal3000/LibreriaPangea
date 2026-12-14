// Prisma Decimal(10, 2) converts to a decimal string without floating-point arithmetic.
export function cents(price) {
  if (price == null) return null;
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(String(price));
  if (!match) throw new Error('Precio inválido');
  return BigInt(match[1] + match[2] + (match[3] ?? '').padEnd(2, '0'));
}

export function summarize(books) {
  const totals = { titles: books.length, units: 0, outOfStock: 0, valueCents: 0n };
  for (const book of books) {
    const quantity = book.inventory?.quantity ?? 0;
    totals.units += quantity;
    if (quantity === 0) totals.outOfStock++;
    totals.valueCents += (cents(book.price) ?? 0n) * BigInt(quantity);
  }
  return totals;
}

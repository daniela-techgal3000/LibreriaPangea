import { summarize } from './inventoryTotals.js';

export async function inventoryStatistics(prisma) {
  const books = await prisma.book.findMany({
    where: { isActive: true },
    select: {
      price: true,
      inventory: { select: { quantity: true } },
      categories: { select: { category: { select: { id: true, name: true } } } }
    }
  });

  const { titles, units, outOfStock, valueCents } = summarize(books);
  const groups = new Map();
  for (const book of books) {
    // BookCategory has a composite primary key, so each link counts once.
    const links = book.categories.length ? book.categories : [{ category: null }];
    for (const { category } of links) {
      const id = category?.id ?? null;
      if (!groups.has(id)) {
        groups.set(id, { id, name: category?.name ?? 'Sin categoría', titles: 0, units: 0 });
      }
      const group = groups.get(id);
      group.titles++;
      group.units += book.inventory?.quantity ?? 0;
    }
  }

  return {
    titles, units, available: titles - outOfStock, outOfStock,
    valueCents: valueCents.toString(),
    categories: [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'))
  };
}

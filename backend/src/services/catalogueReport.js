import { dateFormat, money, renderReport, wrap } from './reportService.js';
import { cents } from './inventoryTotals.js';
import { catalogueCovers } from './catalogueCovers.js';
import { city, coverUrl, instagram, landmark, maps, phone, street, telephone, whatsapp } from '../../../storefront.mjs';

const red = '#B81928';
const ink = '#19191C';
const muted = '#55545A';
const cream = '#F8F6F0';
const maxBooks = 500;
const perPage = 6;

function drawCover(doc, bytes, x, y) {
  doc.roundedRect(x, y, 94, 116, 5).fill(cream);
  if (bytes) {
    try {
      const image = doc.openImage(bytes);
      if (image.width >= 20 && image.height >= 20 && image.width <= 1200 && image.height <= 1600 &&
          image.bits === 8 && image.colorSpace) {
        doc.image(image, x + 8, y + 5, { fit: [78, 106], align: 'center', valign: 'center' });
        return;
      }
    } catch {
      // An unreadable JPEG should affect only its own card.
    }
  }
  doc.roundedRect(x + 12, y + 8, 70, 100, 3).fill(ink);
  doc.rect(x + 12, y + 8, 5, 100).fill(red);
  doc.save().lineWidth(1.3).strokeColor('white');
  for (const side of [-1, 1]) {
    doc.moveTo(x + 49, y + 38).lineTo(x + 49 + side * 14, y + 34)
      .lineTo(x + 49 + side * 14, y + 53).lineTo(x + 49, y + 57).closePath().stroke();
  }
  doc.restore();
  doc.font('Helvetica-Bold').fontSize(9).fillColor('white')
    .text('PANGEA', x + 30, y + 75, { lineBreak: false });
}

function textBlock(doc, text, x, y, size, maxLines) {
  const width = 248;
  let lines = wrap(doc.fontSize(size), text, width);
  while (lines.length > maxLines && size > 9) {
    size--;
    lines = wrap(doc.fontSize(size), text, width);
  }
  if (lines.length > maxLines) {
    let last = lines[maxLines - 1];
    while (doc.widthOfString(last + '…') > width) last = last.slice(0, -1);
    lines[maxLines - 1] = last + '…';
  }
  for (const line of lines.slice(0, maxLines)) {
    doc.text(line, x, y, { lineBreak: false });
    y += size + 2;
  }
  return y;
}

function card(doc, book, image, x, y) {
  doc.roundedRect(x, y, 384, 132, 8).fillAndStroke('white', '#E2DED4');
  drawCover(doc, image, x + 8, y + 8);
  const left = x + 116;
  doc.font('Helvetica-Bold').fillColor(ink);
  const bottom = textBlock(doc, book.title, left, y + 13, 15, 3);
  doc.font('Helvetica').fillColor(muted);
  textBlock(doc, book.author, left, bottom + 5, 11, 2);
  doc.rect(left, y + 98, 252, 0.7).fill('#E2DED4');
  doc.font('Helvetica-Bold').fontSize(13).fillColor(ink)
    .text(book.price, left, y + 108, { lineBreak: false });
  doc.roundedRect(x + 294, y + 104, 74, 20, 10).fill(book.available ? ink : red);
  doc.fontSize(10).fillColor('white').text(book.available ? 'Disponible' : 'Agotado',
    x + 294, y + 109, { width: 74, align: 'center' });
}

function draw(doc, books, covers, category) {
  const pages = Math.max(1, Math.ceil(books.length / perPage));
  const generated = dateFormat.format(new Date());
  for (let page = 1; page <= pages; page++) {
    doc.addPage();
    doc.rect(0, 0, doc.page.width, doc.page.height).fill(cream);
    doc.rect(0, 0, doc.page.width, 5).fill(red);
    doc.font('Helvetica-Bold').fontSize(15).fillColor(red)
      .text('LIBRERÍA PANGEA', 30, 18, { lineBreak: false });
    doc.fontSize(23).fillColor(ink).text('Catálogo de libros', 30, 39, { lineBreak: false });
    doc.fontSize(12).text(category || 'Todas las categorías', 30, 68, { width: 782 });
    doc.font('Helvetica').fontSize(10).fillColor(muted)
      .text('Generado en Bolivia', 520, 23, { width: 292, align: 'right' })
      .text(generated, 520, 38, { width: 292, align: 'right' });

    if (!books.length) {
      doc.fontSize(15).text('No hay libros disponibles para esta selección.', 30, 250,
        { width: 782, align: 'center' });
    }
    const offset = (page - 1) * perPage;
    books.slice(offset, offset + perPage).forEach((book, index) => {
      card(doc, book, covers.get(coverUrl(book.isbn)), 30 + index % 2 * 398,
        98 + Math.floor(index / 2) * 143);
    });

    doc.rect(0, 535, doc.page.width, 61).fill(ink);
    doc.font('Helvetica-Bold').fontSize(10).fillColor('white')
      .text(`${street} ${landmark} · ${city}`, 30, 548, { link: maps, lineBreak: false })
      .text(`Página ${page} de ${pages}`, 665, 557, { width: 147, align: 'right' });
    doc.font('Helvetica').fontSize(10)
      .text(`Tel. ${phone}`, 30, 567, { link: telephone, lineBreak: false })
      .text('WhatsApp', 144, 567, { link: whatsapp, underline: true, lineBreak: false })
      .text('Instagram @libreria_pangea', 220, 567, { link: instagram, underline: true, lineBreak: false });
  }
}

export async function catalogueReport(prisma, category) {
  const where = { isActive: true };
  if (category) {
    const found = await prisma.category.findUnique({ where: { name: category }, select: { name: true } });
    if (!found) return { status: 404, message: 'La categoría seleccionada no existe.' };
    where.categories = { some: { category: { name: found.name } } };
  }
  const rows = await prisma.book.findMany({
    where, take: maxBooks + 1, orderBy: [{ title: 'asc' }, { id: 'asc' }],
    select: {
      title: true, isbn: true, price: true,
      authors: {
        where: { author: { isActive: true } },
        select: { author: { select: { name: true } } },
      },
      inventory: { select: { quantity: true } },
    },
  });
  if (rows.length > maxBooks) {
    return { status: 422, message: 'El catálogo supera los 500 libros. Seleccione una categoría más pequeña.' };
  }
  const books = rows.map(row => ({
    title: row.title, isbn: row.isbn,
    author: row.authors.map(link => link.author.name).join(', ') || 'Autor no indicado',
    price: row.price == null ? 'Consultar precio' : money(cents(row.price)),
    available: (row.inventory?.quantity ?? 0) > 0,
  }));
  const covers = await catalogueCovers(books);
  const pdf = await renderReport('Catálogo de libros', doc => draw(doc, books, covers, category));
  return { pdf };
}

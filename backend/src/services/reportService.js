import { inventoryStatistics } from './statisticsService.js';
import PDFDocument from 'pdfkit';
import { buffer } from 'node:stream/consumers';
import { cents, summarize } from './inventoryTotals.js';

export { summarize, money, dateFormat, renderReport, wrap };

const red = '#B81928';
const ink = '#19191C';
const muted = '#56565E';
const left = 30;
const width = 782;
const bottom = 542;
const lineHeight = 12;
const columns = [
  ['Título', 185], ['ISBN', 91], ['Autores', 133], ['Categorías', 109],
  ['Editorial', 117], ['Precio unit.', 88], ['Unid.', 59]
];
const dateFormat = new Intl.DateTimeFormat('es-BO', {
  timeZone: 'America/La_Paz', dateStyle: 'long', timeStyle: 'short', hourCycle: 'h23'
});

function money(value) {
  if (value == null) return '—';
  const absolute = value < 0n ? -value : value;
  const whole = String(absolute / 100n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `Bs ${value < 0n ? '-' : ''}${whole},${String(absolute % 100n).padStart(2, '0')}`;
}

// Measure using the same font as the cell. Split even a single oversized word.
function wrap(doc, text, limit) {
  const lines = [];
  let line = '';
  for (const word of (text?.trim() || '—').split(/\s+/)) {
    const next = line ? line + ' ' + word : word;
    if (doc.widthOfString(next) <= limit) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    line = '';
    for (const char of word) {
      if (doc.widthOfString(line + char) > limit) {
        lines.push(line);
        line = '';
      }
      line += char;
    }
  }
  lines.push(line);
  return lines;
}

function reportLayout(doc, totals, title) {
  const generatedAt = new Date();
  const indicators = [
    ['Títulos activos', String(totals.titles)], ['Unidades en stock', String(totals.units)],
    ['Títulos agotados', String(totals.outOfStock)], ['Valor del inventario', money(BigInt(totals.valueCents))]
  ];
  let page = 0;
  let y;
  const box = (x, top, w, h, color) => doc.rect(x, top, w, h).fill(color);
  function label(text, x, top, size, color = ink, bold = false, right = false) {
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(size).fillColor(color);
    doc.text(text, right ? x - doc.widthOfString(text) : x, top, { lineBreak: false });
  }

  function startPage() {
    doc.addPage();
    page++;
    box(0, 0, doc.page.width, 5, red);
    label('LIBRERÍA PANGEA', left, 23, 15, red, true);
    label(title, left, 44, 21, ink, true);
    label('Generado en Bolivia', 812, 27, 9, muted, false, true);
    label(dateFormat.format(generatedAt), 812, 43, 11, ink, true, true);
    y = 80;
    if (page === 1) {
      indicators.forEach(([name, value], i) => {
        const x = left + i * 190;
        box(x, y, i === 3 ? 212 : 182, 54, '#F4F4F5');
        box(x, y, 3, 54, red);
        label(name, x + 12, y + 9, 9, muted);
        doc.font('Helvetica-Bold').fontSize(16);
        const size = Math.min(16, 16 * 186 / doc.widthOfString(value));
        label(value, x + 12, y + 24, size, i === 2 ? red : ink, true);
      });
      y += 68;
    }
    box(left, 550, width, 1, red);
    label('Los precios y las cantidades de la carga inicial son datos de demostración.', left, 558, 8, muted);
    label('Sin registro de inventario se cuentan 0 unidades. El valor excluye los títulos sin precio.', left, 570, 8, muted);
    label(`Página ${page}`, 812, 562, 9, ink, true, true);
    return y;
  }

  return { box, label, startPage };
}

function draw(doc, books, title) {
  const layout = reportLayout(doc, summarize(books), title);
  const { box, label } = layout;
  let y;
  function startPage() {
    y = layout.startPage();
    box(left, y, width, 24, ink);
    let x = left;
    columns.forEach(([name, w], i) => {
      label(name, x + (i >= 5 ? w - 6 : 6), y + 7, 9, 'white', true, i >= 5);
      x += w;
    });
    y += 24;
  }

  startPage();
  if (!books.length) label('No hay libros activos registrados.', left + 6, y + 14, 11, muted);
  books.forEach((book, index) => {
    const quantity = book.inventory?.quantity ?? 0;
    const values = [
      book.title, book.isbn, book.authors.map(a => a.author.name).join(', '),
      book.categories.map(c => c.category.name).join(', '), book.publisher,
      money(cents(book.price)), String(quantity)
    ];
    doc.font('Helvetica').fontSize(9);
    const cells = values.map((value, i) => wrap(doc, value, columns[i][1] - 12));
    const count = Math.max(...cells.map(cell => cell.length));
    const rowHeight = count * lineHeight + 10;
    if (y + rowHeight > bottom && (rowHeight <= bottom - 104 || y + lineHeight + 10 > bottom)) {
      startPage();
    }
    // Keep normal rows intact and allow very long rows to span multiple pages.
    for (let offset = 0; offset < count;) {
      const take = Math.min(count - offset, Math.floor((bottom - y - 10) / lineHeight));
      const height = take * lineHeight + 10;
      box(left, y, width, height, index % 2 ? '#F4F4F5' : 'white');
      let x = left;
      cells.forEach((lines, i) => {
        const w = columns[i][1];
        lines.slice(offset, offset + take).forEach((line, j) => {
          label(line, x + (i >= 5 ? w - 6 : 6), y + 6 + j * lineHeight, 9,
            i === 6 && quantity === 0 ? red : ink, false, i >= 5);
        });
        x += w;
      });
      y += height;
      offset += take;
      if (offset < count) startPage();
    }
  });
}

export async function inventoryReport(prisma) {
  const books = await prisma.book.findMany({
    where: { isActive: true },
    orderBy: [{ title: 'asc' }, { id: 'asc' }],
    select: {
      title: true, isbn: true, publisher: true, price: true,
      authors: { select: { author: { select: { name: true } } } },
      categories: { select: { category: { select: { name: true } } } },
      inventory: { select: { quantity: true } }
    }
  });
  const title = 'Reporte de inventario';
  return renderReport(title, doc => draw(doc, books, title));
}

export async function statisticsReport(prisma) {
  const data = await inventoryStatistics(prisma);
  const title = 'Reporte de estadísticas de inventario';
  return renderReport(title, doc => drawStatistics(doc, data, title));
}

function drawStatistics(doc, data, title) {
  const { startPage, box, label } = reportLayout(doc, data, title);
  const format = new Intl.NumberFormat('es-BO').format;
  const charts = [
    { metric: 'titles', name: 'Libros por categoría', legend: 'Títulos', x: 411, color: red },
    { metric: 'units', name: 'Unidades en stock por categoría', legend: 'Unidades', x: 615, color: ink }
  ];
  // Keep scales consistent across continuation pages.
  for (const chart of charts) {
    chart.max = data.categories.reduce((max, row) => Math.max(max, row[chart.metric]), 0);
    doc.font('Helvetica-Bold').fontSize(10);
    chart.width = 185 - doc.widthOfString(format(chart.max));
  }

  function availability(top) {
    label('Disponibles vs. agotados', left, top, 13, ink, true);
    const cx = 121;
    const cy = top + 103;
    const start = -Math.PI / 2;
    const split = start + 2 * Math.PI * data.available / data.titles;
    doc.save().lineWidth(20);
    if (data.available) doc.arc(cx, cy, 59, start, split).stroke(ink);
    if (data.outOfStock) doc.arc(cx, cy, 59, split, start + 2 * Math.PI).stroke(red);
    doc.restore();
    const total = format(data.titles);
    doc.font('Helvetica-Bold').fontSize(20);
    const size = Math.min(20, 1600 / doc.widthOfString(total));
    doc.fontSize(size);
    label(total, cx - doc.widthOfString(total) / 2, cy - 15, size, ink, true);
    label('Títulos', cx - 15, cy + 9, 10, muted);
    [['Disponibles', data.available, ink], ['Agotados', data.outOfStock, red]].forEach(([name, count, color], i) => {
      const y = top + 198 + i * 25;
      box(44, y, 10, 10, color);
      label(name, 62, y, 11);
      label(format(count), 201, y, 11, ink, true, true);
    });
  }

  let y;
  function nextPage() {
    const top = startPage() + 10;
    availability(top);
    label('Categoría', 239, top, 12, ink, true);
    for (const { x, name, color, legend } of charts) {
      label(name, x, top, 12, ink, true);
      box(x, top + 23, 12, 8, color);
      label(legend, x + 18, top + 22, 10, muted);
    }
    y = top + 43;
    box(232, y - 1, 580, 1, ink);
    label('Cada libro cuenta en todas sus categorías. Por eso, la suma por categoría puede superar el total general.',
      left, 526, 10, muted);
  }

  if (!data.titles) {
    label('No hay libros activos para mostrar.', left, startPage() + 20, 13, muted);
    return;
  }
  nextPage();
  const limit = 514;
  for (const row of data.categories) {
    doc.font('Helvetica').fontSize(10);
    const lines = wrap(doc, row.name, 157);
    if (y + lines.length * lineHeight + 14 > limit && lines.length * lineHeight + 14 <= limit - 133) {
      nextPage();
    }
    for (let offset = 0; offset < lines.length;) {
      if (y + lineHeight + 14 > limit) nextPage();
      const take = Math.min(lines.length - offset, Math.floor((limit - y - 14) / lineHeight));
      const height = take * lineHeight + 14;
      lines.slice(offset, offset + take).forEach((line, i) => label(line, 239, y + 8 + i * lineHeight, 10));
      for (const { metric, x, color, max, width } of charts) {
        const center = y + height / 2;
        box(x, center - 5, width, 10, '#F4F4F5');
        if (row[metric]) box(x, center - 5, width * row[metric] / max, 10, color);
        label(format(row[metric]), x + 195, center - 5, 10, ink, true, true);
      }
      y += height;
      box(232, y - 1, 580, 1, '#E4E4E7');
      offset += take;
    }
  }
}

function renderReport(title, render) {
  // Finish rendering before Express commits a successful download.
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 0, autoFirstPage: false,
    info: { Title: title, Author: 'Librería Pangea' } });
  const output = buffer(doc);
  try {
    render(doc);
    doc.end();
  } catch (error) {
    doc.destroy(error);
  }
  return output;
}

export const maxId = 2147483647;
export const limits = {
  book: { title: 200, publisher: 200, description: 5000, isbn: 32 },
  author: { name: 150, biography: 5000 },
  category: { name: 100 },
};

export function currentYear() {
  return Number(new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'America/La_Paz' }).format());
}

export function validId(value) {
  return Number.isInteger(value) && value > 0 && value <= maxId;
}

function validIsbn(code) {
  if (/^\d{9}[\dX]$/.test(code)) {
    return [...code].reduce((sum, digit, i) =>
      sum + (digit === 'X' ? 10 : Number(digit)) * (10 - i), 0) % 11 === 0;
  }
  return /^97[89]\d{10}$/.test(code) &&
    [...code].reduce((sum, digit, i) => sum + Number(digit) * (i % 2 ? 3 : 1), 0) % 10 === 0;
}

// Match older formatted ISBNs and the corresponding 978 edition.
export function isbnKey(value) {
  const digits = value.replace(/[\s-]/g, '');
  return /^\d{9}[\dXx]$/.test(digits) ? '978' + digits.slice(0, 9) : digits.slice(0, 12);
}

export function categoryKey(name) {
  return name.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function duplicateErrors(kind, data, rows, editingId) {
  if (kind === 'book' && data.isbn && rows.some(row =>
    row.id !== editingId && row.isbn && isbnKey(row.isbn) === isbnKey(data.isbn))) {
    return { isbn: 'El ISBN ya está registrado.' };
  }
  if (kind === 'category' && data.name && rows.some(row =>
    row.id !== editingId && categoryKey(row.name) === categoryKey(data.name))) {
    return { name: 'Esta categoría ya está registrada.' };
  }
  return {};
}

const labels = {
  title: 'El título', publisher: 'La editorial', description: 'La descripción',
  isbn: 'El ISBN', name: 'El nombre', biography: 'La biografía',
};

export function validateCatalog(kind, input, updating = false) {
  const data = {};
  const errors = {};
  const allowed = Object.keys(limits[kind]);
  if (kind === 'book') allowed.push('price', 'publicationYear', 'authorIds', 'categoryIds');
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      !Object.keys(input).length || Object.keys(input).some(key => !allowed.includes(key))) {
    return { data, errors: { body: 'Envíe un objeto JSON con campos permitidos y al menos un valor.' } };
  }

  for (const [key, max] of Object.entries(limits[kind])) {
    const required = key === 'name' || (key === 'title' && (!updating || Object.hasOwn(input, key)));
    if (!required && !Object.hasOwn(input, key)) continue;
    const value = input[key];
    if (value != null && (typeof value !== 'string' || value.includes('\0'))) {
      errors[key] = labels[key] + ' debe ser texto válido.';
    } else if (required && !value?.trim()) {
      errors[key] = labels[key] + ' es obligatorio.';
    } else if (value?.length > max) {
      errors[key] = labels[key] + ' admite hasta ' + max + ' caracteres.';
    } else {
      data[key] = value?.trim() || null;
    }
  }
  if (data.isbn) {
    const code = data.isbn.replace(/[ -]/g, '').toUpperCase();
    if (!validIsbn(code)) errors.isbn = 'Ingrese un ISBN-10 o ISBN-13 con dígito de control válido.';
    data.isbn = code;
  }

  for (const key of ['price', 'publicationYear']) {
    if (!Object.hasOwn(input, key)) continue;
    const raw = input[key];
    const value = typeof raw === 'string' ? raw.trim() : raw;
    if (value === null || value === '') {
      data[key] = null;
      continue;
    }
    const numeric = typeof value === 'string' || typeof value === 'number';
    if (key === 'price') {
      if (!numeric || !/^\d{1,8}(?:\.\d{1,2})?$/.test(value)) {
        errors.price = 'Ingrese un precio entre 0 y 99999999,99 con hasta dos decimales.';
      } else data.price = String(value);
    } else {
      const year = currentYear();
      if (!numeric || !/^\d{1,4}$/.test(value) || Number(value) < 1 || Number(value) > year) {
        errors.publicationYear = 'Ingrese un año entero entre 1 y ' + year + '.';
      } else data.publicationYear = Number(value);
    }
  }
  for (const key of ['authorIds', 'categoryIds']) {
    if (!Object.hasOwn(input, key)) continue;
    const ids = input[key];
    if (!Array.isArray(ids) || !ids.every(validId) || new Set(ids).size !== ids.length) {
      const label = key === 'authorIds' ? 'autores' : 'categorías';
      errors[key] = 'Envíe una lista de IDs de ' + label + ' enteros positivos sin repetir.';
    } else data[key] = ids;
  }
  return { data, errors };
}

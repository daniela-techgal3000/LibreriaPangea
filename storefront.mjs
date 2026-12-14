// Public contact details and cover source shared by the website and PDF.
export const street = 'Av. Illimani esq. Bueno N° 1597';
export const landmark = '(A una cuadra del Príncipe de Paz)';
export const city = 'La Paz, Bolivia';
export const phone = '+591 70187001';
export const telephone = 'tel:' + phone.replaceAll(' ', '');
export const instagram = 'https://www.instagram.com/libreria_pangea/';
const message = 'Hola, Librería Pangea. Quisiera recibir información sobre sus libros y servicios.';
export const whatsapp = `https://wa.me/59170187001?text=${encodeURIComponent(message)}`;
const destination = `Librería Pangea, ${street} ${landmark}, ${city}`;
export const maps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(destination)}`;

export function coverUrl(isbn) {
  if (typeof isbn !== 'string' || isbn.length > 32) return null;
  const code = isbn.replace(/[\s-]/g, '').toUpperCase();
  if (!/^(?:\d{9}[\dX]|97[89]\d{10})$/.test(code)) return null;
  return `https://covers.openlibrary.org/b/isbn/${code}-M.jpg?default=false`;
}

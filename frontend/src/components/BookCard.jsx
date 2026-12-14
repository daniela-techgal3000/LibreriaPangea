import { useEffect, useRef, useState } from 'react';
import { useCart } from '../context/useCart';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router';
import { stockLimit } from '../utils/cart';
import BookCover from './BookCover';

const prices = new Intl.NumberFormat('es-BO', {
  minimumFractionDigits: 2, maximumFractionDigits: 2,
});

function AddToCart({ book }) {
  const { items, add, ready, loading } = useCart();
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [added, setAdded] = useState(false);
  const timer = useRef(null);
  const quantity = items.find(item => item.id === book.id)?.quantity ?? 0;
  const atLimit = quantity >= stockLimit(book);
  useEffect(() => () => clearTimeout(timer.current), []);

  if (loading || (isAuthenticated && !ready)) return null;

  function handleAdd() {
    if (!isAuthenticated) {
      navigate('/login', { state: { cartLogin: true } });
      return;
    }
    if (!add(book)) return;
    setAdded(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAdded(false), 1500);
  }

  return (
    <button type="button" onClick={handleAdd} disabled={atLimit}
      className="mt-4 min-h-11 w-full rounded-lg bg-pangea-red px-2 py-2 text-sm text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-neutral-600">
      <span role="status">{added ? '¡Añadido!' : atLimit && quantity ? 'Límite alcanzado' : 'Añadir al carrito'}</span>
    </button>
  );
}

export default function BookCard({ book, showCart }) {
  return (
    <article className="flex min-w-0 flex-col rounded-xl border border-black/10 bg-white wrap-anywhere shadow-sm">
      <div className="flex aspect-[5/6] max-h-72 items-center justify-center rounded-t-xl bg-[#f6f4ef] p-3 sm:p-5">
        <BookCover book={book} />
      </div>
      <div className="flex flex-1 flex-col p-3 sm:p-5">
        <p className="mb-2 text-xs font-semibold text-red-700">
          {book.categories.join(' · ') || 'Sin categoría'}
        </p>
        <h3 className="text-base leading-snug text-neutral-950 sm:text-lg">{book.title}</h3>
        <p className="mt-1 mb-4 text-sm text-neutral-600">
          {book.authors.join(', ') || 'Autor no indicado'}
        </p>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-3">
          <span className="font-bold text-neutral-950 sm:text-lg">
            {book.price == null ? 'Consultar precio' : `Bs ${prices.format(book.price)}`}
          </span>
          <span className={`flex items-center gap-1.5 text-xs font-semibold ${book.available ? 'text-neutral-800' : 'text-red-700'}`}>
            <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
            {book.available ? 'Disponible' : 'Agotado'}
          </span>
        </div>
        {showCart && <AddToCart book={book} />}
      </div>
    </article>
  );
}

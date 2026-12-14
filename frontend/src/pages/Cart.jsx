import { useRef } from 'react';
import { Link } from 'react-router';
import { FiArrowLeft, FiMinus, FiPlus, FiShoppingCart, FiTrash2 } from 'react-icons/fi';
import BookCover from '../components/BookCover';
import CatalogueData from '../components/CatalogueData';
import { useCart } from '../context/useCart';
import { cartSummary, money } from '../utils/cart';

const primary = 'min-h-12 w-full rounded-lg bg-pangea-red px-4 py-3 text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-neutral-500';
const step = 'grid size-11 place-items-center rounded-lg hover:bg-neutral-100 disabled:text-neutral-400 disabled:hover:bg-transparent';
const panel = 'min-w-0 rounded-xl border border-neutral-200 bg-white p-4 shadow-sm sm:p-6';

function CartLine({ line }) {
  const { add, decrease, remove } = useCart();
  const { id, book, quantity, unit, subtotal, limit } = line;
  const title = book?.title ?? 'Libro fuera del catálogo';
  return (
    <li className={panel}>
      <div className="flex items-center gap-4">
        <div className="flex h-36 w-24 shrink-0 justify-center">
          <BookCover book={book ?? { title }} />
        </div>
        <div className="min-w-0">
          <h2 className="text-lg leading-snug sm:text-xl">{title}</h2>
          <p className="mt-1 text-sm text-neutral-600">{book?.authors.join(', ') || 'Autor no indicado'}</p>
          <p className="mt-3 text-sm">Precio unitario <strong className="block sm:inline">{money(unit)}</strong></p>
          {quantity > limit && (
            <p className="mt-2 text-sm text-red-700">
              {limit === 0 ? 'No disponible. Elimina este libro para continuar.' : 'Reduce la cantidad para continuar.'}
            </p>
          )}
          {unit === null && book && <p className="mt-2 text-sm text-red-700">Precio pendiente de confirmación.</p>}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-neutral-200 pt-4">
        <div className="flex items-center rounded-lg border border-neutral-300">
          <button type="button" className={step} disabled={quantity <= 1}
            aria-label={`Disminuir cantidad de ${title}`} onClick={() => decrease(id)}><FiMinus /></button>
          <span className="min-w-9 text-center font-semibold tabular-nums">{quantity}</span>
          <button type="button" className={step} disabled={quantity >= limit}
            aria-label={`Aumentar cantidad de ${title}`} onClick={() => add(book)}><FiPlus /></button>
        </div>
        <button type="button" onClick={() => remove(id)} aria-label={`Eliminar ${title}`}
          className="inline-flex min-h-11 items-center gap-2 text-sm text-red-700 hover:underline">
          <FiTrash2 aria-hidden="true" /> Eliminar
        </button>
        <p className="flex w-full justify-between gap-2 sm:w-auto sm:flex-col sm:gap-0 sm:text-right">
          <span className="text-sm text-neutral-600">Subtotal</span>
          <strong>{money(subtotal)}</strong>
        </p>
      </div>
    </li>
  );
}

function Summary({ lines, total, canCheckout }) {
  const { count } = useCart();
  const dialog = useRef(null);
  return (
    <aside className={panel}>
      <h2 className="mb-5 text-xl">Resumen de compra</h2>
      <dl className="space-y-3 text-sm">
        <div className="flex justify-between gap-3"><dt>Total de productos</dt><dd>{count}</dd></div>
        <div className="flex justify-between gap-3"><dt>Subtotal</dt><dd>{money(total)}</dd></div>
        <div className="flex flex-wrap justify-between gap-2 border-t border-neutral-200 pt-4 text-lg">
          <dt className="font-bold">Total</dt><dd>{money(total)}</dd>
        </div>
      </dl>
      <button type="button" className={primary + ' mt-6'} disabled={!canCheckout}
        onClick={() => dialog.current.showModal()}>Finalizar compra</button>
      <Link to="/catalogo" className="mt-3 flex min-h-11 items-center justify-center gap-2 font-semibold hover:text-red-700">
        <FiArrowLeft aria-hidden="true" /> Seguir explorando
      </Link>
      {canCheckout && (
        <dialog ref={dialog} aria-labelledby="demo-title" aria-describedby="demo-description"
          className="m-auto max-h-[90svh] w-[calc(100%-2rem)] max-w-lg rounded-2xl bg-white p-5 text-neutral-950 shadow-xl backdrop:bg-black/65 sm:p-8">
          <h2 id="demo-title" className="border-l-4 border-pangea-red pl-3 text-2xl">Resumen de tu compra</h2>
          <p id="demo-description" className="my-5 rounded-lg bg-[#f8f6f0] p-4 font-medium">
            Esta función es una demostración. No se ha realizado ningún cobro ni pedido.
          </p>
          <ul className="max-h-[35svh] divide-y divide-neutral-200 overflow-y-auto">
            {lines.map(({ id, book, quantity, subtotal }) => (
              <li key={id} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
                <span>{quantity} × {book.title}</span><strong>{money(subtotal)}</strong>
              </li>
            ))}
          </ul>
          <p className="mb-6 flex flex-wrap justify-between gap-2 border-t border-neutral-200 pt-4 text-lg">
            Total <strong>{money(total)}</strong>
          </p>
          <button type="button" className={primary} onClick={() => dialog.current.close()}>Cerrar</button>
        </dialog>
      )}
    </aside>
  );
}

function CartContents({ books }) {
  const { items } = useCart();
  const summary = cartSummary(items, books);
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      {items.length ? (
        <ul className="min-w-0 space-y-4">
          {summary.lines.map(line => <CartLine key={line.id} line={line} />)}
        </ul>
      ) : (
        <div className={panel + ' flex flex-col items-center justify-center text-center'}>
          <FiShoppingCart aria-hidden="true" className="my-5 size-16 rounded-full bg-red-50 p-4 text-red-700" />
          <h2 className="text-xl">Tu carrito está vacío</h2>
          <p className="mt-2 mb-6 text-neutral-600">Explora el catálogo y añade tu próxima lectura.</p>
        </div>
      )}
      <Summary {...summary} />
    </div>
  );
}

export default function Cart() {
  const { loading, items, ready } = useCart();
  return (
    <div className="flex-1 bg-[#f8f6f0] text-neutral-950">
      <section className="mx-auto max-w-6xl px-4 py-10 wrap-anywhere sm:px-6 md:py-14">
        <h1 className="mb-8 border-l-4 border-pangea-red pl-4 text-3xl sm:text-4xl">Carrito de compras</h1>
        {loading ? <p role="status">Cargando carrito…</p> : !ready ? (
          <p role="alert">No se pudo identificar la cuenta para abrir el carrito.</p>
        ) : items.length ? (
          <CatalogueData>{books => <CartContents books={books} />}</CatalogueData>
        ) : <CartContents books={[]} />}
      </section>
    </div>
  );
}

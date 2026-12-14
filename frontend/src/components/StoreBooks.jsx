import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { FiArrowRight, FiChevronLeft, FiChevronRight, FiSearch, FiDownload } from 'react-icons/fi';
import CatalogueData from './CatalogueData';
import useReportDownload from '../services/useReportDownload';
import BookCard from './BookCard';

const pageSize = 12;
const action = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-pangea-red px-6 py-3 text-sm font-semibold text-white hover:bg-red-700';
const pageButton = 'grid size-11 place-items-center rounded-lg border border-neutral-300 hover:bg-neutral-100 disabled:opacity-40';

function searchable(text) {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
}

function Grid({ books, showCart = false }) {
  return (
    <div className="grid grid-cols-1 gap-4 min-[360px]:grid-cols-2 md:grid-cols-3 md:gap-6 lg:grid-cols-4">
      {books.map(book => <BookCard key={book.id} book={book} showCart={showCart} />)}
    </div>
  );
}

function Catalogue({ books }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const results = useRef(null);
  const filter = category ? '?' + new URLSearchParams({ category }) : '';
  const { generatingReport, downloadReport, reportError } = useReportDownload(
    '/reports/catalogue' + filter, 'catalogo-libreria-pangea.pdf'
  );
  const categories = [...new Set(books.flatMap(book => book.categories))]
    .sort((a, b) => a.localeCompare(b, 'es'));
  const term = searchable(query.trim());
  const matches = books.filter(book =>
    (!category || book.categories.includes(category)) &&
    [book.title, ...book.authors].some(text => searchable(text).includes(term))
  );
  const pages = Math.ceil(matches.length / pageSize);
  const start = (page - 1) * pageSize;

  function changePage(next) {
    setPage(next);
    results.current.focus({ preventScroll: true });
    results.current.scrollIntoView({ block: 'start' });
  }

  return (
    <>
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <label className="min-w-0 text-sm sm:col-span-2">
          Buscar por título o autor
          <span className="relative mt-2 block">
            <FiSearch aria-hidden="true" className="absolute top-4 left-4 text-gray-500" />
            <input type="search" value={query} placeholder="Título o autor"
              onChange={event => { setQuery(event.target.value); setPage(1); }}
              className="h-12 w-full rounded-lg border border-neutral-300 pr-3 pl-11 text-base font-normal" />
          </span>
        </label>
        <label className="min-w-0 text-sm">
          Categoría
          <select disabled={generatingReport} className="mt-2 block h-12 w-full rounded-lg border border-neutral-300 bg-white px-3 text-base font-normal"
            value={category} onChange={event => { setCategory(event.target.value); setPage(1); }}>
            <option value="">Todas las categorías</option>
            {categories.map(name => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
      </div>
      <div ref={results} tabIndex={-1} className="scroll-mt-4">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p role="status" className="text-sm text-neutral-600">
            {matches.length
              ? `Mostrando ${start + 1}–${Math.min(start + pageSize, matches.length)} de ${matches.length}`
              : 'No encontramos libros con esos criterios.'}
          </p>
          <button type="button" className={`${action} disabled:cursor-wait disabled:opacity-70`}
            onClick={downloadReport} disabled={generatingReport}
            title={category ? 'Todos los libros de ' + category : 'Todas las categorías'}>
            <FiDownload aria-hidden="true" className="shrink-0" />
            {generatingReport ? 'Generando PDF…' : 'Descargar catálogo PDF'}
          </button>
        </div>
        {reportError && <p role="alert" className="mb-5 text-red-800">{reportError}</p>}
        {matches.length ? <Grid showCart books={matches.slice(start, start + pageSize)} /> : (
          <button type="button" className={action} disabled={generatingReport} onClick={() => { setQuery(''); setCategory(''); setPage(1); }}>
            Limpiar filtros
          </button>
        )}
      </div>
      {pages > 1 && (
        <nav aria-label="Páginas del catálogo" className="mt-10 flex items-center justify-center gap-5">
          <button type="button" aria-label="Página anterior" className={pageButton}
            disabled={page === 1} onClick={() => changePage(page - 1)}><FiChevronLeft /></button>
          <span>Página {page} de {pages}</span>
          <button type="button" aria-label="Página siguiente" className={pageButton}
            disabled={page === pages} onClick={() => changePage(page + 1)}><FiChevronRight /></button>
        </nav>
      )}
    </>
  );
}

export default function StoreBooks({ featured = false }) {
  const Heading = featured ? 'h2' : 'h1';

  useEffect(() => {
    if (!featured) window.scrollTo(0, 0);
  }, [featured]);

  return (
    <section className="mx-auto w-full max-w-7xl px-5 py-12 text-neutral-950 sm:px-6 md:px-12 md:py-16">
      <Heading className="mb-8 border-l-4 border-pangea-red pl-4 text-3xl sm:text-4xl">
        {featured ? 'Descubre nuestros libros' : 'Catálogo de libros'}
      </Heading>
      <CatalogueData featured={featured}>
        {books => {
          if (!books.length) return <p role="status">Todavía no hay libros en el catálogo.</p>;
          return featured ? <Grid books={books.slice(0, 8)} /> : <Catalogue books={books} />;
        }}
      </CatalogueData>
      {featured && (
        <div className="mt-9 text-center">
          <Link to="/catalogo" className={`${action} w-full sm:w-auto`}>
            Ver catálogo completo <FiArrowRight aria-hidden="true" />
          </Link>
        </div>
      )}
    </section>
  );
}

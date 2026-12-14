import { useEffect, useState } from 'react';
import api from '../services/api';

function BookResults({ featured, retry, children }) {
  const [books, setBooks] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    api.get('/books/catalogue', { signal, params: featured ? { featured: true } : undefined })
      .then(({ data }) => {
        if (!data.success || !Array.isArray(data.data)) throw new Error();
        if (!signal.aborted) setBooks(data.data);
      })
      .catch(() => { if (!signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [featured]);

  if (failed) return (
    <div role="alert" className="rounded-xl bg-red-50 p-6 text-center">
      <p className="mb-3">No se pudieron cargar los libros.</p>
      <button type="button" className="min-h-11 rounded-lg bg-pangea-red px-6 py-3 text-sm text-white hover:bg-red-700" onClick={retry}>Reintentar</button>
    </div>
  );
  if (!books) return <p role="status">Cargando libros…</p>;
  return children(books);
}

export default function CatalogueData({ featured = false, children }) {
  const [attempt, setAttempt] = useState(0);
  return (
    <BookResults key={attempt} featured={featured} retry={() => setAttempt(n => n + 1)}>
      {children}
    </BookResults>
  );
}

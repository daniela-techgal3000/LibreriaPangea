import { useEffect, useState } from 'react';
import { FaFilePdf } from 'react-icons/fa';
import useCatalogValidation from '../services/useCatalogValidation';
import { validId, limits, currentYear } from '../../../catalogValidation.mjs';
import api from '../services/api';
import useReportDownload from '../services/useReportDownload';

const Books = () => {
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [editingId, setEditingId] = useState(null);
  const { errors, field, validate, setErrors } = useCatalogValidation('book', books, editingId);
  const { generatingReport, reportError, downloadReport } = useReportDownload(
    '/reports/inventory', 'inventario-libreria-pangea.pdf'
  );

  const emptyForm = {
    title: '',
    isbn: '',
    description: '',
    publisher: '',
    publicationYear: '',
    price: '',
  };

  const [form, setForm] = useState(emptyForm);

  // Retrieve books from the backend
  const loadBooks = (signal) => api.get('/books', { signal })
    .then(({ data: result }) => {
      if (signal?.aborted) return;
      if (!result.success) {
        setError(result.message || 'No se pudieron cargar los libros.');
        return;
      }
      setBooks(Array.isArray(result.data) ? result.data : []);
    })
    .catch(err => {
      if (!signal?.aborted) setError(err.response?.data?.message || 'No se pudieron cargar los libros.');
    })
    .finally(() => { if (!signal?.aborted) setLoading(false); });

  useEffect(() => {
    const controller = new AbortController();
    loadBooks(controller.signal);
    return () => controller.abort();
  }, []);

  // Update form fields
  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  // Register or update a book
  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');

    const body = validate(form, e.currentTarget);
    if (!body) return;

    try {
      const response = editingId
        ? await api.put(`/books/${editingId}`, body)
        : await api.post('/books', body);
      const result = response.data;

      if (!result.success) {
        setError(result.message || 'No se pudo guardar el libro.');
        return;
      }

      setMessage(result.message);
      setForm(emptyForm);
      setEditingId(null);
      setLoading(true);
      await loadBooks();
    } catch (err) {
      setErrors(err.response?.data?.errors || {});
      setError(err.response?.data?.message || 'No se pudo guardar el libro.');
    }
  };

  // Load a book into the form for editing
  const handleEdit = (book) => {
    if (!validId(book.id)) return setError('El ID del registro no es válido.');
    setErrors({});
    setEditingId(book.id);

    setForm({
      title: book.title || '',
      isbn: book.isbn || '',
      description: book.description || '',
      publisher: book.publisher || '',
      publicationYear: book.publicationYear || '',
      price: book.price ?? '',
    });

    setMessage('');
    setError('');

    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Logically delete a book
  const handleDelete = async (id) => {
    if (!validId(id)) return setError('El ID del registro no es válido.');
    const confirmed = window.confirm(
      '¿Está seguro de que desea eliminar este libro?'
    );

    if (!confirmed) return;

    try {
      setError('');
      setMessage('');

      const response = await api.delete(`/books/${id}`);
      const result = response.data;

      if (!result.success) {
        setError(result.message || 'No se pudo eliminar el libro.');
        return;
      }

      setMessage(result.message);
      setLoading(true);
      await loadBooks();
    } catch (err) {
      setError(err.response?.data?.message || 'No se pudo eliminar el libro.');
    }
  };

  const cancelEdit = () => {
    setErrors({});
    setEditingId(null);
    setForm(emptyForm);
    setError('');
    setMessage('');
  };

  return (
    <div className="min-h-screen bg-gray-100 px-4 py-10 md:px-10">
      <div className="mx-auto max-w-7xl">

        <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl sm:text-3xl text-gray-900">
              Gestión de Libros
            </h1>
            <p className="mt-2 text-gray-600">
              Registre, consulte, edite y elimine libros de Librería Pangea.
            </p>
          </div>
          <button
            type="button"
            onClick={downloadReport}
            disabled={generatingReport}
            aria-busy={generatingReport}
            className="flex w-full max-w-full md:w-auto md:shrink-0 items-center justify-center gap-2 rounded-lg bg-red-700 px-6 py-3 font-semibold text-white hover:bg-red-800 disabled:cursor-wait disabled:opacity-70"
          >
            <FaFilePdf aria-hidden="true" />
            {generatingReport ? 'Generando reporte...' : 'Descargar reporte PDF'}
          </button>
        </div>

        {reportError && (
          <div role="alert" className="mb-5 rounded-lg bg-red-100 p-4 text-red-800">
            {reportError}
          </div>
        )}

        {message && (
          <div className="mb-5 rounded-lg bg-green-100 p-4 text-green-800">
            {message}
          </div>
        )}

        {error && (
          <div className="mb-5 rounded-lg bg-red-100 p-4 text-red-800">
            {error}
          </div>
        )}

        {/* Book form */}
        <section className="mb-10 rounded-xl bg-white p-4 sm:p-6 shadow">
          <h2 className="mb-5 text-xl text-gray-800">
            {editingId ? 'Editar libro' : 'Registrar nuevo libro'}
          </h2>

          <form noValidate onSubmit={handleSubmit}>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">

              <div>
                <label htmlFor="title" className="mb-1 block font-medium text-gray-700">
                  Título *
                </label>
                <input
                  {...field('title')}
                  maxLength={limits.book.title}
                  value={form.title}
                  onChange={handleChange}
                  required
                  className="w-full rounded-lg border border-gray-300 p-3"
                  placeholder="Título del libro"
                />
                {errors.title && <p role="alert" id="title-error" className="mt-1 text-sm text-red-700">{errors.title}</p>}
              </div>

              <div>
                <label htmlFor="isbn" className="mb-1 block font-medium text-gray-700">
                  ISBN
                </label>
                <input
                  {...field('isbn')}
                  maxLength={limits.book.isbn}
                  value={form.isbn}
                  onChange={handleChange}
                  className="w-full rounded-lg border border-gray-300 p-3"
                  placeholder="ISBN"
                />
                {errors.isbn && <p role="alert" id="isbn-error" className="mt-1 text-sm text-red-700">{errors.isbn}</p>}
              </div>

              <div>
                <label htmlFor="publisher" className="mb-1 block font-medium text-gray-700">
                  Editorial
                </label>
                <input
                  {...field('publisher')}
                  maxLength={limits.book.publisher}
                  value={form.publisher}
                  onChange={handleChange}
                  className="w-full rounded-lg border border-gray-300 p-3"
                  placeholder="Editorial"
                />
                {errors.publisher && <p role="alert" id="publisher-error" className="mt-1 text-sm text-red-700">{errors.publisher}</p>}
              </div>

              <div>
                <label htmlFor="publicationYear" className="mb-1 block font-medium text-gray-700">
                  Año de publicación
                </label>
                <input
                  type="number"
                  {...field('publicationYear')}
                  value={form.publicationYear}
                  onChange={handleChange}
                  min="1"
                  max={currentYear()}
                  step="1"
                  className="w-full rounded-lg border border-gray-300 p-3"
                  placeholder="Ej. 1967"
                />
                {errors.publicationYear && <p role="alert" id="publicationYear-error" className="mt-1 text-sm text-red-700">{errors.publicationYear}</p>}
              </div>

              <div>
                <label htmlFor="price" className="mb-1 block font-medium text-gray-700">
                  Precio
                </label>
                <input
                  type="number"
                  {...field('price')}
                  value={form.price}
                  onChange={handleChange}
                  min="0"
                  max="99999999.99"
                  step="0.01"
                  className="w-full rounded-lg border border-gray-300 p-3"
                  placeholder="Ej. 90"
                />
                {errors.price && <p role="alert" id="price-error" className="mt-1 text-sm text-red-700">{errors.price}</p>}
              </div>

              <div>
                <label htmlFor="description" className="mb-1 block font-medium text-gray-700">
                  Descripción
                </label>
                <textarea
                  {...field('description')}
                  maxLength={limits.book.description}
                  value={form.description}
                  onChange={handleChange}
                  rows="2"
                  className="w-full rounded-lg border border-gray-300 p-3"
                  placeholder="Descripción del libro"
                />
                {errors.description && <p role="alert" id="description-error" className="mt-1 text-sm text-red-700">{errors.description}</p>}
              </div>

            </div>

            <div className="mt-5 flex flex-col sm:flex-row sm:flex-wrap gap-3">
              <button
                type="submit"
                className="rounded-lg bg-red-700 px-6 py-3 font-semibold text-white hover:bg-red-800"
              >
                {editingId ? 'Guardar cambios' : 'Registrar libro'}
              </button>

              {editingId && (
                <button
                  type="button"
                  onClick={cancelEdit}
                  className="rounded-lg bg-gray-500 px-6 py-3 font-semibold text-white hover:bg-gray-600"
                >
                  Cancelar
                </button>
              )}
            </div>
          </form>
        </section>

        {/* Books list */}
        <section className="rounded-xl bg-white p-4 sm:p-6 shadow">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl text-gray-800">
              Libros registrados
            </h2>
            <span className="rounded-full bg-red-100 px-4 py-2 font-semibold text-red-800">
              {books.length} libros
            </span>
          </div>

          {loading ? (
            <p className="py-8 text-center text-gray-500">
              Cargando libros...
            </p>
          ) : books.length === 0 ? (
            <p className="py-8 text-center text-gray-500">
              No hay libros registrados.
            </p>
          ) : (
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Tabla de libros">
              <table className="w-full min-w-[750px] text-left">
                <thead className="bg-gray-100 text-gray-700">
                  <tr>
                    <th className="p-3">Título</th>
                    <th className="p-3">ISBN</th>
                    <th className="p-3">Editorial</th>
                    <th className="p-3">Precio</th>
                    <th className="p-3">Acciones</th>
                  </tr>
                </thead>

                <tbody className="[&_td]:wrap-anywhere">
                  {books.map((book) => (
                    <tr key={book.id} className="border-b border-gray-200">
                      <td className="p-3 font-medium">{book.title}</td>
                      <td className="p-3">{book.isbn || '—'}</td>
                      <td className="p-3">{book.publisher || '—'}</td>
                      <td className="p-3">
                        {book.price !== null
                          ? Number(book.price).toFixed(2)
                          : '—'}
                      </td>
                      <td className="p-3">
                        <div className="flex w-max gap-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleEdit(book)}
                            className="rounded bg-blue-600 px-3 py-2 text-white hover:bg-blue-700"
                          >
                            Editar
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDelete(book.id)}
                            className="rounded bg-red-600 px-3 py-2 text-white hover:bg-red-700"
                          >
                            Eliminar
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

      </div>
    </div>
  );
};

export default Books;

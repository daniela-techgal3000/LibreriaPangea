import { useEffect, useState } from 'react';
import useCatalogValidation from '../services/useCatalogValidation';
import { validId, limits } from '../../../catalogValidation.mjs';
import api from '../services/api';

function Authors() {
  const [authors, setAuthors] = useState([]);
  const [name, setName] = useState('');
  const [biography, setBiography] = useState('');
  const [editingId, setEditingId] = useState(null);
  const { errors, field, validate, setErrors } = useCatalogValidation('author', authors, editingId);
  const [message, setMessage] = useState('');

  const loadAuthors = (signal) => api.get('/authors', { signal })
    .then(({ data: result }) => {
      if (signal?.aborted) return;
      if (!result.success) {
        setMessage(result.message || 'Error al cargar autores');
        return;
      }
      setAuthors(Array.isArray(result.data) ? result.data : []);
    })
    .catch(err => {
      if (!signal?.aborted) setMessage(err.response?.data?.message || 'Error al cargar autores');
    });

  useEffect(() => {
    const controller = new AbortController();
    loadAuthors(controller.signal);
    return () => controller.abort();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage('');

    const body = validate({ name, biography }, e.currentTarget);
    if (!body) return;

    try {
      const response = editingId
        ? await api.put(`/authors/${editingId}`, body)
        : await api.post('/authors', body);

      const result = response.data;

      if (!result.success) {
        setMessage(result.message || 'No se pudo guardar el autor');
        return;
      }

      setMessage(result.message || 'Autor guardado correctamente.');
      setName('');
      setBiography('');
      setEditingId(null);
      await loadAuthors();
    } catch (err) {
      setErrors(err.response?.data?.errors || {});
      setMessage(err.response?.data?.message || 'No se pudo guardar el autor');
    }
  };

  const handleEdit = (author) => {
    if (!validId(author.id)) return setMessage('El ID del registro no es válido.');
    setErrors({});
    setName(author.name);
    setBiography(author.biography || '');
    setEditingId(author.id);
    setMessage('');
  };

  const handleDelete = async (id) => {
    if (!validId(id)) return setMessage('El ID del registro no es válido.');
    if (!window.confirm('¿Seguro que deseas eliminar este autor?')) {
      return;
    }

    try {
      const response = await api.delete(`/authors/${id}`);

      const result = response.data;

      if (!result.success) {
        setMessage(result.message || 'No se pudo eliminar el autor');
        return;
      }

      setMessage(result.message || 'Autor eliminado correctamente.');
      await loadAuthors();
    } catch (err) {
      setMessage(err.response?.data?.message || 'No se pudo eliminar el autor');
    }
  };

  const cancelEdit = () => {
    setErrors({});
    setName('');
    setBiography('');
    setEditingId(null);
    setMessage('');
  };

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6">
      <h1 className="text-2xl sm:text-3xl text-gray-800 mb-2">
        Gestión de Autores
      </h1>

      <p className="text-gray-600 mb-6">
        Registra, consulta, modifica y elimina autores de libros.
      </p>

      <form
        noValidate onSubmit={handleSubmit}
        className="bg-white shadow rounded-lg p-4 sm:p-6 mb-8"
      >
        <label htmlFor="name" className="block text-gray-700 mb-2">
          Nombre del autor
        </label>

        <input
          type="text"
          {...field('name')}
          maxLength={limits.author.name}
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ej. Gabriel García Márquez"
          className="w-full border border-gray-300 rounded-lg p-3 mb-4"
        />
        {errors.name && <p role="alert" id="name-error" className="mt-1 text-sm text-red-700">{errors.name}</p>}

        <label htmlFor="biography" className="block text-gray-700 mb-2">
          Biografía
        </label>

        <textarea
          {...field('biography')}
          maxLength={limits.author.biography}
          value={biography}
          onChange={(e) => setBiography(e.target.value)}
          placeholder="Escribe una breve biografía del autor..."
          rows="4"
          className="w-full border border-gray-300 rounded-lg p-3 mb-4"
        />
        {errors.biography && <p role="alert" id="biography-error" className="mt-1 text-sm text-red-700">{errors.biography}</p>}

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            type="submit"
            className="bg-red-700 hover:bg-red-800 text-white px-5 py-2 rounded-lg"
          >
            {editingId ? 'Guardar cambios' : 'Registrar autor'}
          </button>

          {editingId && (
            <button
              type="button"
              onClick={cancelEdit}
              className="bg-gray-500 hover:bg-gray-600 text-white px-5 py-2 rounded-lg"
            >
              Cancelar
            </button>
          )}
        </div>

        {message && (
          <p className="mt-4 text-sm text-gray-700">{message}</p>
        )}
      </form>

      <div className="bg-white shadow rounded-lg overflow-x-auto" tabIndex={0} role="region" aria-label="Tabla de autores">
        <table className="w-full min-w-[620px] text-left">
          <thead className="bg-gray-100">
            <tr>
              <th className="p-4">ID</th>
              <th className="p-4">Nombre</th>
              <th className="p-4">Biografía</th>
              <th className="p-4">Acciones</th>
            </tr>
          </thead>

          <tbody className="[&_td]:wrap-anywhere">
            {authors.map((author) => (
              <tr key={author.id} className="border-t">
                <td className="p-4">{author.id}</td>
                <td className="p-4">{author.name}</td>
                <td className="p-4">{author.biography || 'Sin biografía'}</td>
                <td className="p-4">
                  <div className="flex w-max gap-2 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleEdit(author)}
                      className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-2 sm:py-1 rounded"
                    >
                      Editar
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDelete(author.id)}
                      className="bg-red-700 hover:bg-red-800 text-white px-3 py-2 sm:py-1 rounded"
                    >
                      Eliminar
                    </button>
                  </div>
                </td>
              </tr>
            ))}

            {authors.length === 0 && (
              <tr>
                <td colSpan="4" className="p-6 text-center text-gray-500">
                  No hay autores registrados.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default Authors;

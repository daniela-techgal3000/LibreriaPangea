import { useEffect, useState } from 'react';
import useCatalogValidation from '../services/useCatalogValidation';
import { validId, limits } from '../../../catalogValidation.mjs';
import api from '../services/api';

function Categories() {
  const [categories, setCategories] = useState([]);
  const [name, setName] = useState('');
  const [editingId, setEditingId] = useState(null);
  const { errors, field, validate, setErrors } = useCatalogValidation('category', categories, editingId);
  const [message, setMessage] = useState('');

  const loadCategories = (signal) => api.get('/categories', { signal })
    .then(({ data: result }) => {
      if (signal?.aborted) return;
      if (!result.success) {
        setMessage(result.message || 'Error al cargar categorías');
        return;
      }
      setCategories(Array.isArray(result.data) ? result.data : []);
    })
    .catch(err => {
      if (!signal?.aborted) setMessage(err.response?.data?.message || 'Error al cargar categorías');
    });

  useEffect(() => {
    const controller = new AbortController();
    loadCategories(controller.signal);
    return () => controller.abort();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage('');

    const body = validate({ name }, e.currentTarget);
    if (!body) return;

    try {
      const response = editingId
        ? await api.put(`/categories/${editingId}`, body)
        : await api.post('/categories', body);

      const result = response.data;

      if (!result.success) {
        setMessage(result.message || 'No se pudo guardar la categoría');
        return;
      }

      setMessage(result.message || 'Categoría guardada correctamente.');
      setName('');
      setEditingId(null);
      await loadCategories();
    } catch (err) {
      setErrors(err.response?.data?.errors || {});
      setMessage(err.response?.data?.message || 'No se pudo guardar la categoría');
    }
  };

  const handleEdit = (category) => {
    if (!validId(category.id)) return setMessage('El ID del registro no es válido.');
    setErrors({});
    setName(category.name);
    setEditingId(category.id);
    setMessage('');
  };

  const handleDelete = async (id) => {
    if (!validId(id)) return setMessage('El ID del registro no es válido.');
    if (!window.confirm('¿Seguro que deseas eliminar esta categoría?')) {
      return;
    }

    try {
      const response = await api.delete(`/categories/${id}`);

      const result = response.data;

      if (!result.success) {
        setMessage(result.message || 'No se pudo eliminar la categoría');
        return;
      }

      setMessage(result.message || 'Categoría eliminada correctamente.');
      await loadCategories();
    } catch (err) {
      setMessage(err.response?.data?.message || 'No se pudo eliminar la categoría');
    }
  };

  const cancelEdit = () => {
    setErrors({});
    setName('');
    setEditingId(null);
    setMessage('');
  };

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6">
      <h1 className="text-2xl sm:text-3xl text-gray-800 mb-2">
        Gestión de Categorías
      </h1>
      <p className="text-gray-600 mb-6">
        Registra, consulta, modifica y elimina categorías de libros.
      </p>

      <form
        noValidate onSubmit={handleSubmit}
        className="bg-white shadow rounded-lg p-4 sm:p-6 mb-8"
      >
        <label htmlFor="name" className="block text-gray-700 mb-2">
          Nombre de la categoría
        </label>

        <input
          type="text"
          {...field('name')}
          maxLength={limits.category.name}
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ej. Literatura"
          className="w-full border border-gray-300 rounded-lg p-3 mb-4"
        />
        {errors.name && <p role="alert" id="name-error" className="mt-1 text-sm text-red-700">{errors.name}</p>}

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            type="submit"
            className="bg-red-700 hover:bg-red-800 text-white px-5 py-2 rounded-lg"
          >
            {editingId ? 'Guardar cambios' : 'Registrar categoría'}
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

      <div className="bg-white shadow rounded-lg overflow-x-auto" tabIndex={0} role="region" aria-label="Tabla de categorías">
        <table className="w-full min-w-[440px] text-left">
          <thead className="bg-gray-100">
            <tr>
              <th className="p-4">ID</th>
              <th className="p-4">Nombre</th>
              <th className="p-4">Acciones</th>
            </tr>
          </thead>

          <tbody className="[&_td]:wrap-anywhere">
            {categories.map((category) => (
              <tr key={category.id} className="border-t">
                <td className="p-4">{category.id}</td>
                <td className="p-4">{category.name}</td>
                <td className="p-4">
                  <div className="flex w-max gap-2 whitespace-nowrap">
                    <button
                      onClick={() => handleEdit(category)}
                      className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-2 sm:py-1 rounded"
                    >
                      Editar
                    </button>

                    <button
                      onClick={() => handleDelete(category.id)}
                      className="bg-red-700 hover:bg-red-800 text-white px-3 py-2 sm:py-1 rounded"
                    >
                      Eliminar
                    </button>
                  </div>
                </td>
              </tr>
            ))}

            {categories.length === 0 && (
              <tr>
                <td colSpan="3" className="p-6 text-center text-gray-500">
                  No hay categorías registradas.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default Categories;

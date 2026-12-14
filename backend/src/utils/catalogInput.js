import { duplicateErrors, validateCatalog, validId } from '../../../catalogValidation.mjs';
import prisma from '../db.js';

function reject(res, status, errors) {
  return res.status(status).json({ success: false, message: Object.values(errors)[0], errors });
}

export function catalogJsonError(error, req, res, next) {
  if (error.type === 'entity.parse.failed') return reject(res, 400, { body: 'El JSON enviado no es válido.' });
  if (error.type === 'entity.too.large') return reject(res, 413, { body: 'El cuerpo de la solicitud es demasiado grande.' });
  next(error);
}

export function catalogId(req, res, next) {
  const raw = req.params.id;
  if (!/^[1-9]\d{0,9}$/.test(raw) || !validId(Number(raw))) {
    return reject(res, 400, { id: 'El ID debe ser un entero positivo de hasta 2147483647.' });
  }
  req.catalogId = Number(raw);
  next();
}

async function prepareLinks(tx, data, updating) {
  const errors = {};
  for (const [field, model, relation, foreignKey] of [
    ['authorIds', 'author', 'authors', 'authorId'],
    ['categoryIds', 'category', 'categories', 'categoryId'],
  ]) {
    const ids = data[field];
    if (!ids) continue;
    const where = { id: { in: ids } };
    if (model === 'author') where.isActive = true;
    if (ids.length && await tx[model].count({ where }) !== ids.length) {
      errors[field] = model === 'author'
        ? 'Seleccione autores existentes y activos.' : 'Seleccione categorías existentes.';
      continue;
    }
    delete data[field];
    data[relation] = {
      ...(updating && { deleteMany: {} }),
      create: ids.map(id => ({ [foreignKey]: id })),
    };
  }
  return errors;
}

async function save(tx, kind, data, id) {
  // Include inactive books and legacy separators in duplicate checks.
  if (kind === 'category' || data.isbn) {
    const select = kind === 'category' ? { id: true, name: true } : { id: true, isbn: true };
    const records = await tx[kind].findMany({ select });
    const errors = duplicateErrors(kind, data, records, id);
    if (Object.keys(errors).length) return { status: 409, errors };
  }
  if (kind === 'book') {
    const errors = await prepareLinks(tx, data, Boolean(id));
    if (Object.keys(errors).length) return { status: 400, errors };
  }
  const record = id
    ? await tx[kind].update({ where: { id }, data })
    : await tx[kind].create({ data });
  return { record };
}

export function catalogWrite(kind, message) {
  return async (req, res) => {
    const id = req.catalogId;
    const { data, errors } = validateCatalog(kind, req.body, Boolean(id));
    if (Object.keys(errors).length) return reject(res, 400, errors);
    try {
      // Serialize normalized duplicate checks with writes, including link replacement.
      const result = await prisma.$transaction(tx => save(tx, kind, data, id), {
        isolationLevel: 'Serializable',
      });
      if (result.errors) return reject(res, result.status, result.errors);
      res.status(id ? 200 : 201).json({ success: true, message, data: result.record });
    } catch (error) {
      if (error.code === 'P2025') return reject(res, 404, { id: 'No se encontró el registro.' });
      if (error.code === 'P2002') {
        return reject(res, 409, kind === 'category'
          ? { name: 'Esta categoría ya está registrada.' } : { isbn: 'El ISBN ya está registrado.' });
      }
      if (['P2003', 'P2034'].includes(error.code)) {
        return reject(res, 409, { body: 'Los datos cambiaron. Actualice la lista e inténtelo de nuevo.' });
      }
      res.status(500).json({ success: false, message: 'No se pudo guardar el registro.' });
    }
  };
}

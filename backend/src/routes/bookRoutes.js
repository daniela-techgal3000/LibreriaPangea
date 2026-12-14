import express from 'express';
import prisma from '../db.js';
import { authenticateToken, authorizeRoles } from '../middleware/authMiddleware.js';
import { catalogId, catalogWrite } from '../utils/catalogInput.js';

const router = express.Router();

// GET all books
/**
 * @openapi
 * /api/books:
 *   get:
 *     summary: Obtener libros activos
 *     description: Endpoint público. Devuelve los libros activos del más reciente al más antiguo.
 *     tags:
 *       - Libros
 *     responses:
 *       200:
 *         description: Lista de libros activos obtenida correctamente
 *       500:
 *         description: Error interno del servidor
 */
router.get('/', async (req, res) => {
  try {
    const books = await prisma.book.findMany({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
    });

    res.json({
      success: true,
      data: books,
    });
  } catch (error) {
    console.error('Error retrieving books:', error);

    res.status(500).json({
      success: false,
      message: 'No se pudieron obtener los libros.',
    });
  }
});


/**
 * @openapi
 * /api/books/catalogue:
 *   get:
 *     summary: Consultar el catálogo público de libros activos
 *     description: Incluye autores activos, categorías y disponibilidad sin cantidades de inventario.
 *     tags: [Libros]
 *     parameters:
 *       - in: query
 *         name: featured
 *         schema: { type: boolean, default: false }
 *         description: Devuelve solo los ocho libros más recientes.
 *     responses:
 *       200:
 *         description: Lista de libros con precio en bolivianos y disponibilidad.
 *       500:
 *         description: No se pudo consultar el catálogo.
 */
router.get('/catalogue', async (req, res) => {
  try {
    const books = await prisma.book.findMany({
      where: { isActive: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...(req.query.featured === 'true' && { take: 8 }),
      select: {
        id: true, title: true, isbn: true, price: true,
        authors: {
          where: { author: { isActive: true } },
          select: { author: { select: { name: true } } },
        },
        categories: { select: { category: { select: { name: true } } } },
        inventory: { select: { quantity: true } },
      },
    });
    const data = books.map(book => ({
      id: book.id,
      title: book.title,
      isbn: book.isbn,
      price: book.price,
      authors: book.authors.map(link => link.author.name),
      categories: book.categories.map(link => link.category.name),
      available: (book.inventory?.quantity ?? 0) > 0,
    }));
    res.json({ success: true, data });
  } catch {
    res.status(500).json({ success: false, message: 'No se pudo consultar el catálogo.' });
  }
});

// POST - Create a new book
/**
 * @openapi
 * /api/books:
 *   post:
 *     summary: Crear un libro
 *     description: Acceso exclusivo para usuarios con el rol ADMIN.
 *     tags:
 *       - Libros
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             additionalProperties: false
 *             minProperties: 1
 *             required:
 *               - title
 *             properties:
 *               title:
 *                 type: string
 *                 maxLength: 200
 *                 minLength: 1
 *                 description: Título no vacío tras quitar los espacios de los extremos.
 *               isbn:
 *                 type: string
 *                 maxLength: 32
 *                 nullable: true
 *                 description: ISBN-10 o ISBN-13 único con dígito de control válido. Admite espacios y guiones. Vacío equivale a nulo.
 *               description:
 *                 type: string
 *                 maxLength: 5000
 *                 nullable: true
 *                 description: Si se omite o se envía una cadena vacía, se guarda como nulo.
 *               publisher:
 *                 type: string
 *                 maxLength: 200
 *                 nullable: true
 *                 description: Si se omite o se envía una cadena vacía, se guarda como nulo.
 *               publicationYear:
 *                 description: Año de 1 al año actual en Bolivia. Vacío equivale a nulo.
 *                 anyOf:
 *                   - type: integer
 *                     nullable: true
 *                     minimum: 1
 *                   - type: string
 *               price:
 *                 description: Precio de 0 a 99999999.99 con hasta dos decimales. Vacío equivale a nulo.
 *                 anyOf:
 *                   - type: number
 *                     nullable: true
 *                     minimum: 0
 *                     maximum: 99999999.99
 *                     multipleOf: 0.01
 *                   - type: string
 *               authorIds:
 *                 type: array
 *                 uniqueItems: true
 *                 description: Autores activos. La lista sustituye los vínculos y omitirla los conserva.
 *                 items: { type: integer, minimum: 1, maximum: 2147483647 }
 *               categoryIds:
 *                 type: array
 *                 uniqueItems: true
 *                 description: Categorías existentes. La lista sustituye los vínculos y omitirla los conserva.
 *                 items: { type: integer, minimum: 1, maximum: 2147483647 }
 *     responses:
 *       201:
 *         description: Libro registrado correctamente
 *       400:
 *         description: ID, cuerpo JSON o campos inválidos. Se devuelve un mapa errors por campo.
 *       413:
 *         description: Solicitud demasiado grande
 *       401:
 *         description: Autenticación requerida, token inválido o usuario inactivo
 *       403:
 *         description: Se requiere el rol ADMIN
 *       409:
 *         description: ISBN duplicado o conflicto de escritura
 *       500:
 *         description: Error interno del servidor
 */
router.post('/', authenticateToken, authorizeRoles('ADMIN'), catalogWrite('book', 'Libro registrado correctamente.'));


// PUT - Update an existing book
/**
 * @openapi
 * /api/books/{id}:
 *   put:
 *     summary: Actualizar un libro
 *     description: Acceso exclusivo para usuarios con el rol ADMIN. Actualiza únicamente los campos enviados.
 *     tags:
 *       - Libros
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 2147483647
 *         description: ID del libro
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             additionalProperties: false
 *             minProperties: 1
 *             properties:
 *               title:
 *                 type: string
 *                 maxLength: 200
 *                 minLength: 1
 *                 description: Título no vacío tras quitar los espacios de los extremos.
 *               isbn:
 *                 type: string
 *                 maxLength: 32
 *                 nullable: true
 *                 description: ISBN-10 o ISBN-13 único con dígito de control válido. Admite espacios y guiones. Vacío equivale a nulo.
 *               description:
 *                 type: string
 *                 maxLength: 5000
 *                 nullable: true
 *               publisher:
 *                 type: string
 *                 maxLength: 200
 *                 nullable: true
 *               publicationYear:
 *                 description: Año de 1 al año actual en Bolivia. Vacío equivale a nulo.
 *                 anyOf:
 *                   - type: integer
 *                     nullable: true
 *                     minimum: 1
 *                   - type: string
 *               price:
 *                 description: Precio de 0 a 99999999.99 con hasta dos decimales. Vacío equivale a nulo.
 *                 anyOf:
 *                   - type: number
 *                     nullable: true
 *                     minimum: 0
 *                     maximum: 99999999.99
 *                     multipleOf: 0.01
 *                   - type: string
 *               authorIds:
 *                 type: array
 *                 uniqueItems: true
 *                 description: Autores activos. La lista sustituye los vínculos y omitirla los conserva.
 *                 items: { type: integer, minimum: 1, maximum: 2147483647 }
 *               categoryIds:
 *                 type: array
 *                 uniqueItems: true
 *                 description: Categorías existentes. La lista sustituye los vínculos y omitirla los conserva.
 *                 items: { type: integer, minimum: 1, maximum: 2147483647 }
 *     responses:
 *       200:
 *         description: Libro actualizado correctamente
 *       400:
 *         description: ID, cuerpo JSON o campos inválidos. Se devuelve un mapa errors por campo.
 *       413:
 *         description: Solicitud demasiado grande
 *       401:
 *         description: Autenticación requerida, token inválido o usuario inactivo
 *       403:
 *         description: Se requiere el rol ADMIN
 *       404:
 *         description: Libro no encontrado
 *       409:
 *         description: ISBN duplicado o conflicto de escritura
 *       500:
 *         description: Error interno del servidor
 */
router.put('/:id', authenticateToken, authorizeRoles('ADMIN'), catalogId, catalogWrite('book', 'Libro actualizado correctamente.'));

// DELETE - Logically delete a book
/**
 * @openapi
 * /api/books/{id}:
 *   delete:
 *     summary: Eliminar lógicamente un libro
 *     description: Acceso exclusivo para usuarios con el rol ADMIN. Establece isActive en false, conserva el registro y excluye el libro del listado público.
 *     tags:
 *       - Libros
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 2147483647
 *         description: ID del libro
 *     responses:
 *       200:
 *         description: Libro desactivado correctamente
 *       400:
 *         description: ID inválido
 *       413:
 *         description: Solicitud demasiado grande
 *       401:
 *         description: Autenticación requerida, token inválido o usuario inactivo
 *       403:
 *         description: Se requiere el rol ADMIN
 *       404:
 *         description: Libro no encontrado
 *       500:
 *         description: Error interno del servidor
 */
router.delete('/:id', authenticateToken, authorizeRoles('ADMIN'), catalogId, async (req, res) => {
  try {
    const id = req.catalogId;

    const deletedBook = await prisma.book.update({
      where: { id },
      data: {
        isActive: false,
      },
    });

    res.json({
      success: true,
      message: 'Libro eliminado correctamente.',
      data: deletedBook,
    });

  } catch (error) {
    console.error('Error deleting book:', error);

    if (error.code === 'P2025') {
      return res.status(404).json({
        success: false,
        message: 'No se encontró el libro.',
      });
    }

    res.status(500).json({
      success: false,
      message: 'No se pudo eliminar el libro.',
    });
  }
});

export default router;

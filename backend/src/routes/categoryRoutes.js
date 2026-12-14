import express from 'express';
import prisma from '../db.js';
import { authenticateToken, authorizeRoles } from '../middleware/authMiddleware.js';
import { catalogId, catalogWrite } from '../utils/catalogInput.js';

const router = express.Router();

// GET - Retrieve all categories (Public access)
/**
 * @openapi
 * /api/categories:
 *   get:
 *     summary: Obtener todas las categorías
 *     description: Endpoint público. Devuelve las categorías de la más reciente a la más antigua.
 *     tags:
 *       - Categorías
 *     responses:
 *       200:
 *         description: Lista de categorías obtenida correctamente
 *       500:
 *         description: Error interno del servidor
 */
router.get('/', async (req, res) => {
  try {
    const categories = await prisma.category.findMany({
      orderBy: {
        createdAt: 'desc',
      },
    });

    res.json({
      success: true,
      data: categories,
    });
  } catch (error) {
    console.error('Error retrieving categories:', error);

    res.status(500).json({
      success: false,
      message: 'No se pudieron obtener las categorías.',
    });
  }
});

// POST - Create a category (ADMIN only)
/**
 * @openapi
 * /api/categories:
 *   post:
 *     summary: Crear una categoría
 *     description: Acceso exclusivo para usuarios con el rol ADMIN.
 *     tags:
 *       - Categorías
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
 *               - name
 *             properties:
 *               name:
 *                 type: string
 *                 maxLength: 100
 *                 minLength: 1
 *                 description: Nombre no vacío y único sin distinguir mayúsculas ni espacios repetidos.
 *                 example: Literatura
 *     responses:
 *       201:
 *         description: Categoría creada correctamente
 *       400:
 *         description: ID, cuerpo JSON o campos inválidos. Se devuelve un mapa errors por campo.
 *       413:
 *         description: Solicitud demasiado grande
 *       401:
 *         description: Autenticación requerida
 *       403:
 *         description: Permisos insuficientes
 *       409:
 *         description: Categoría duplicada o conflicto de escritura
 *       500:
 *         description: Error interno del servidor
 */
router.post('/', authenticateToken, authorizeRoles('ADMIN'), catalogWrite('category', 'Categoría registrada correctamente.'));

// PUT - Update a category (ADMIN only)
/**
 * @openapi
 * /api/categories/{id}:
 *   put:
 *     summary: Actualizar una categoría
 *     description: Acceso exclusivo para usuarios con el rol ADMIN.
 *     tags:
 *       - Categorías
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
 *         description: ID de la categoría
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             additionalProperties: false
 *             minProperties: 1
 *             required:
 *               - name
 *             properties:
 *               name:
 *                 type: string
 *                 maxLength: 100
 *                 minLength: 1
 *                 description: Nombre no vacío y único sin distinguir mayúsculas ni espacios repetidos.
 *                 example: Literatura contemporánea
 *     responses:
 *       200:
 *         description: Categoría actualizada correctamente
 *       400:
 *         description: ID, cuerpo JSON o campos inválidos. Se devuelve un mapa errors por campo.
 *       413:
 *         description: Solicitud demasiado grande
 *       401:
 *         description: Autenticación requerida
 *       403:
 *         description: Permisos insuficientes
 *       404:
 *         description: Categoría no encontrada
 *       409:
 *         description: Categoría duplicada o conflicto de escritura
 *       500:
 *         description: Error interno del servidor
 */
router.put('/:id', authenticateToken, authorizeRoles('ADMIN'), catalogId, catalogWrite('category', 'Categoría actualizada correctamente.'));

// DELETE - Delete a category (ADMIN only)
/**
 * @openapi
 * /api/categories/{id}:
 *   delete:
 *     summary: Eliminar una categoría
 *     description: Acceso exclusivo para usuarios con el rol ADMIN. Elimina físicamente el registro de la categoría.
 *     tags:
 *       - Categorías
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
 *         description: ID de la categoría
 *     responses:
 *       200:
 *         description: Categoría eliminada correctamente
 *       400:
 *         description: ID inválido
 *       413:
 *         description: Solicitud demasiado grande
 *       401:
 *         description: Autenticación requerida
 *       403:
 *         description: Permisos insuficientes
 *       404:
 *         description: Categoría no encontrada
 *       409:
 *         description: La base de datos rechazó el borrado por una restricción de integridad referencial
 *       500:
 *         description: Error interno del servidor
 */
router.delete('/:id', authenticateToken, authorizeRoles('ADMIN'), catalogId, async (req, res) => {
  try {
    const id = req.catalogId;

    await prisma.category.delete({
      where: { id },
    });

    res.json({
      success: true,
      message: 'Categoría eliminada correctamente.',
    });
  } catch (error) {
    console.error('Error deleting category:', error);

    if (error.code === 'P2025') {
      return res.status(404).json({
        success: false,
        message: 'No se encontró la categoría.',
      });
    }

    if (error.code === 'P2003') {
      return res.status(409).json({
        success: false,
        message: 'No se puede eliminar la categoría porque está asociada a libros.',
      });
    }

    res.status(500).json({
      success: false,
      message: 'No se pudo eliminar la categoría.',
    });
  }
});

export default router;


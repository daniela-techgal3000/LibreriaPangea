import express from 'express';
import prisma from '../db.js';
import { authenticateToken, authorizeRoles } from '../middleware/authMiddleware.js';
import { catalogId, catalogWrite } from '../utils/catalogInput.js';

const router = express.Router();

// GET - Retrieve active authors (Public access)
/**
 * @openapi
 * /api/authors:
 *   get:
 *     summary: Obtener autores activos
 *     description: Endpoint público. Devuelve los autores activos del más reciente al más antiguo.
 *     tags:
 *       - Autores
 *     responses:
 *       200:
 *         description: Lista de autores activos obtenida correctamente
 *       500:
 *         description: Error interno del servidor
 */
router.get('/', async (req, res) => {
  try {
    const authors = await prisma.author.findMany({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ success: true, data: authors });
  } catch (error) {
    console.error('Error retrieving authors:', error);
    res.status(500).json({
      success: false,
      message: 'No se pudieron obtener los autores.',
    });
  }
});

// POST - Create an author (ADMIN only)
/**
 * @openapi
 * /api/authors:
 *   post:
 *     summary: Crear un autor
 *     description: Acceso exclusivo para usuarios con el rol ADMIN.
 *     tags:
 *       - Autores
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
 *                 maxLength: 150
 *                 minLength: 1
 *                 description: Nombre no vacío tras quitar los espacios de los extremos.
 *               biography:
 *                 type: string
 *                 maxLength: 5000
 *                 nullable: true
 *                 description: Una cadena vacía se guarda como nulo. Al editar, omitir conserva el valor.
 *     responses:
 *       201:
 *         description: Autor registrado correctamente
 *       400:
 *         description: ID, cuerpo JSON o campos inválidos. Se devuelve un mapa errors por campo.
 *       413:
 *         description: Solicitud demasiado grande
 *       401:
 *         description: Autenticación requerida, token inválido o usuario inactivo
 *       403:
 *         description: Se requiere el rol ADMIN
 *       409:
 *         description: Conflicto de escritura simultánea
 *       500:
 *         description: Error interno del servidor
 */
router.post('/', authenticateToken, authorizeRoles('ADMIN'), catalogWrite('author', 'Autor registrado correctamente.'));

// PUT - Update an author (ADMIN only)
/**
 * @openapi
 * /api/authors/{id}:
 *   put:
 *     summary: Actualizar un autor
 *     description: Acceso exclusivo para usuarios con el rol ADMIN.
 *     tags:
 *       - Autores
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
 *         description: ID del autor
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
 *                 maxLength: 150
 *                 minLength: 1
 *                 description: Nombre no vacío tras quitar los espacios de los extremos.
 *               biography:
 *                 type: string
 *                 maxLength: 5000
 *                 nullable: true
 *                 description: Una cadena vacía se guarda como nulo. Al editar, omitir conserva el valor.
 *     responses:
 *       200:
 *         description: Autor actualizado correctamente
 *       400:
 *         description: ID, cuerpo JSON o campos inválidos. Se devuelve un mapa errors por campo.
 *       413:
 *         description: Solicitud demasiado grande
 *       401:
 *         description: Autenticación requerida, token inválido o usuario inactivo
 *       403:
 *         description: Se requiere el rol ADMIN
 *       404:
 *         description: Autor no encontrado
 *       409:
 *         description: Conflicto de escritura simultánea
 *       500:
 *         description: Error interno del servidor
 */
router.put('/:id', authenticateToken, authorizeRoles('ADMIN'), catalogId, catalogWrite('author', 'Autor actualizado correctamente.'));

// DELETE - Logically delete an author (ADMIN only)
/**
 * @openapi
 * /api/authors/{id}:
 *   delete:
 *     summary: Eliminar lógicamente un autor
 *     description: Acceso exclusivo para usuarios con el rol ADMIN. Establece isActive en false, conserva el registro y excluye el autor del listado público.
 *     tags:
 *       - Autores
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
 *         description: ID del autor
 *     responses:
 *       200:
 *         description: Autor desactivado correctamente
 *       400:
 *         description: ID inválido
 *       413:
 *         description: Solicitud demasiado grande
 *       401:
 *         description: Autenticación requerida, token inválido o usuario inactivo
 *       403:
 *         description: Se requiere el rol ADMIN
 *       404:
 *         description: Autor no encontrado
 *       500:
 *         description: Error interno del servidor
 */
router.delete('/:id', authenticateToken, authorizeRoles('ADMIN'), catalogId, async (req, res) => {
  try {
    const id = req.catalogId;

    await prisma.author.update({
      where: { id },
      data: { isActive: false },
    });

    res.json({
      success: true,
      message: 'Autor eliminado correctamente.',
    });
  } catch (error) {
    console.error('Error deleting author:', error);

    if (error.code === 'P2025') {
      return res.status(404).json({
        success: false,
        message: 'No se encontró el autor.',
      });
    }

    res.status(500).json({
      success: false,
      message: 'No se pudo eliminar el autor.',
    });
  }
});

export default router;

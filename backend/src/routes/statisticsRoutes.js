import { Router } from 'express';
import prisma from '../db.js';
import { authenticateToken, authorizeRoles } from '../middleware/authMiddleware.js';
import { inventoryStatistics } from '../services/statisticsService.js';

const router = Router();

/**
 * @openapi
 * /api/statistics/inventory:
 *   get:
 *     tags: [Estadísticas]
 *     summary: Consultar las estadísticas de inventario
 *     description: >
 *       Solo para ADMIN. Cada libro activo cuenta una vez en el resumen y una vez
 *       en cada categoría asignada, por lo que los totales por categoría pueden
 *       superponerse. Los libros sin categoría se agrupan en Sin categoría.
 *       Sin inventario se cuentan cero unidades. El valor excluye los libros sin precio.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Resumen actual y desglose por categoría.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data:
 *                   type: object
 *                   properties:
 *                     titles: { type: integer, description: Títulos activos }
 *                     units: { type: integer, description: Unidades en stock }
 *                     available: { type: integer, description: Títulos disponibles }
 *                     outOfStock: { type: integer, description: Títulos agotados }
 *                     valueCents: { type: string, description: Valor exacto en centavos de boliviano }
 *                     categories:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           id: { type: integer, nullable: true }
 *                           name: { type: string }
 *                           titles: { type: integer }
 *                           units: { type: integer }
 *       401:
 *         description: Autenticación requerida o token inválido.
 *       403:
 *         description: Se requiere el rol ADMIN.
 *       500:
 *         description: No se pudieron consultar las estadísticas.
 */
router.get('/inventory', authenticateToken, authorizeRoles('ADMIN'), async (req, res) => {
  try {
    const data = await inventoryStatistics(prisma);
    res.set('Cache-Control', 'private, no-store').json({ success: true, data });
  } catch {
    res.status(500).json({ success: false, message: 'No se pudieron consultar las estadísticas.' });
  }
});

export default router;

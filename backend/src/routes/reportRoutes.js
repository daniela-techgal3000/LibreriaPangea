import { catalogueLimiter } from '../middleware/rateLimitMiddleware.js';
import { catalogueReport } from '../services/catalogueReport.js';
import { limits } from '../../../catalogValidation.mjs';
import { Router } from 'express';
import prisma from '../db.js';
import { authenticateToken, authorizeRoles } from '../middleware/authMiddleware.js';
import { inventoryReport, statisticsReport } from '../services/reportService.js';

const router = Router();

/**
 * @openapi
 * /api/reports/inventory:
 *   get:
 *     tags: [Reportes]
 *     summary: Descargar el reporte de inventario en PDF
 *     description: Solo para administradores. Incluye libros activos y el valor de las existencias con precio registrado en bolivianos.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Reporte de inventario listo para descargar.
 *         content:
 *           application/pdf:
 *             schema:
 *               type: string
 *               format: binary
 *       401:
 *         description: Se requiere un token válido de un usuario activo.
 *       403:
 *         description: Se requiere el rol ADMIN.
 *       500:
 *         description: Error al consultar los datos o generar el PDF.
 */
router.get('/inventory', authenticateToken, authorizeRoles('ADMIN'), async (req, res) => {
  try {
    const pdf = await inventoryReport(prisma);
    res.set('Cache-Control', 'private, no-store')
      .attachment('inventario-libreria-pangea.pdf')
      .type('application/pdf')
      .send(pdf);
  } catch {
    if (res.headersSent) return res.destroy();
    res.removeHeader('Content-Disposition');
    res.status(500).type('json').json({ message: 'No se pudo generar el reporte de inventario.' });
  }
});

/**
 * @openapi
 * /api/reports/statistics:
 *   get:
 *     tags: [Reportes]
 *     summary: Descargar el reporte de estadísticas de inventario en PDF
 *     description: Solo para administradores. Incluye indicadores de inventario, disponibilidad y gráficos por categoría.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Reporte de estadísticas de inventario listo para descargar.
 *         content:
 *           application/pdf:
 *             schema:
 *               type: string
 *               format: binary
 *       401:
 *         description: Se requiere un token válido de un usuario activo.
 *       403:
 *         description: Se requiere el rol ADMIN.
 *       500:
 *         description: Error al consultar los datos o generar el PDF.
 */
router.get('/statistics', authenticateToken, authorizeRoles('ADMIN'), async (req, res) => {
  try {
    const pdf = await statisticsReport(prisma);
    res.set('Cache-Control', 'private, no-store')
      .attachment('estadisticas-libreria-pangea.pdf')
      .type('application/pdf')
      .send(pdf);
  } catch {
    if (res.headersSent) return res.destroy();
    res.removeHeader('Content-Disposition');
    res.status(500).type('json').json({ message: 'No se pudo generar el reporte de estadísticas de inventario.' });
  }
});

let generating = 0;

/**
 * @openapi
 * /api/reports/catalogue:
 *   get:
 *     tags: [Reportes]
 *     summary: Descargar el catálogo público de Librería Pangea
 *     description: Todos los libros activos o una categoría completa, sin paginación ni filtro de búsqueda. Hasta 500 libros y 10 solicitudes por minuto por IP.
 *     security: []
 *     parameters:
 *       - in: query
 *         name: category
 *         description: Nombre exacto de la categoría. Omitir para descargar el catálogo completo.
 *         schema: { type: string, minLength: 1, maxLength: 100 }
 *     responses:
 *       200:
 *         description: Catálogo en PDF, incluso si no hay resultados.
 *         content:
 *           application/pdf:
 *             schema: { type: string, format: binary }
 *       400:
 *         description: Filtro no válido o parámetro no admitido.
 *       404:
 *         description: La categoría no existe.
 *       422:
 *         description: La selección supera el límite de libros.
 *       429:
 *         description: Demasiadas solicitudes.
 *       503:
 *         description: Generación de catálogos temporalmente ocupada.
 *       500:
 *         description: No se pudo generar el catálogo.
 */
router.get('/catalogue', catalogueLimiter, async (req, res) => {
  const { category } = req.query;
  if (Object.keys(req.query).some(key => key !== 'category') ||
      (category !== undefined && (typeof category !== 'string' || !category.trim() ||
        category.length > limits.category.name || category.includes('\0')))) {
    return res.status(400).json({ message: 'Indique una sola categoría válida o quite el filtro.' });
  }
  if (generating >= 2) {
    return res.set('Retry-After', '5').status(503).json({ message: 'El catálogo está ocupado. Inténtelo en unos segundos.' });
  }
  generating++;
  try {
    const result = await catalogueReport(prisma, category?.trim());
    if (!result.pdf) return res.status(result.status).json({ message: result.message });
    res.set('Cache-Control', 'no-store')
      .attachment('catalogo-libreria-pangea.pdf')
      .type('application/pdf')
      .send(result.pdf);
  } catch {
    if (res.headersSent) return res.destroy();
    res.removeHeader('Content-Disposition');
    res.status(500).type('json').json({ message: 'No se pudo generar el catálogo. Inténtelo de nuevo.' });
  } finally {
    generating--;
  }
});

export default router;

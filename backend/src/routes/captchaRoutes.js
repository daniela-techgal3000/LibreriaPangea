
import express from 'express';
import { generateCaptcha } from '../services/captchaService.js';
import { captchaLimiter } from '../middleware/rateLimitMiddleware.js';

const router = express.Router();

/**
 * @openapi
 * /api/captcha:
 *   get:
 *     summary: Generar un CAPTCHA
 *     description: Endpoint público. El CAPTCHA vence en cinco minutos y se consume al verificar la respuesta, incluso si es incorrecta.
 *     tags:
 *       - Autenticación
 *     responses:
 *       200:
 *         description: CAPTCHA generado correctamente
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [success, data]
 *               properties:
 *                 success:
 *                   type: boolean
 *                   enum: [true]
 *                 data:
 *                   type: object
 *                   required: [captchaId, image]
 *                   properties:
 *                     captchaId:
 *                       type: string
 *                       format: uuid
 *                     image:
 *                       type: string
 *                       description: Código SVG de la imagen CAPTCHA.
 *       429:
 *         description: Se superó el límite de 30 solicitudes por IP en un minuto.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [success, message]
 *               properties:
 *                 success:
 *                   type: boolean
 *                   enum: [false]
 *                 message:
 *                   type: string
 *       503:
 *         description: No se pudo generar el CAPTCHA. Intente nuevamente.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [success, message]
 *               properties:
 *                 success:
 *                   type: boolean
 *                   enum: [false]
 *                 message:
 *                   type: string
 */
router.get('/', captchaLimiter, (req, res) => {
  try {
    const captcha = generateCaptcha();

    res.set('Cache-Control', 'no-store');

    res.status(200).json({
      success: true,
      data: captcha,
    });
  } catch (error) {
    console.error('Error al generar CAPTCHA:', error);

    res.status(503).json({
      success: false,
      message: 'No se pudo generar el CAPTCHA. Intente nuevamente.',
    });
  }
});

export default router;


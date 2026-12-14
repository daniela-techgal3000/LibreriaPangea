import { Router } from 'express';
import { validateCaptcha } from '../middleware/captchaMiddleware.js';
import { forgotPasswordLimiter, resetPasswordLimiter } from '../middleware/rateLimitMiddleware.js';
import { getPasswordStrength } from '../utils/passwordValidator.js';
import { issueCode, resetPassword } from '../services/recoveryService.js';

const invalid = 'Correo o código de recuperación inválido o expirado.';
const unavailable = 'Recuperación no disponible temporalmente.';

function validateRequest(req, res, next) {
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  // Accept a single mailbox, never a display name, group or recipient list.
  const [local, domain, extra] = email.split('@');
  if (email.length > 254 || extra !== undefined || !domain?.includes('.') ||
      local.length > 64 || !/^[a-z0-9!#$%&'*+/=?^_`{|}~.-]+$/.test(local) ||
      local.startsWith('.') || local.endsWith('.') || local.includes('..') ||
      !domain.split('.').every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) {
    return res.status(400).json({ message: 'Correo electrónico inválido.' });
  }
  res.locals.email = email;
  next();
}

export function createRecoveryRouter(deps) {
  const router = Router();

  function configured(req, res, next) {
    const secret = deps.getSecret();
    if (typeof secret !== 'string' || Buffer.byteLength(secret.trim()) < 32) {
      return res.status(503).json({ message: unavailable });
    }
    res.locals.resetSecret = secret;
    next();
  }

/**
 * @openapi
 * /api/auth/forgot-password:
 *   post:
 *     tags: [Autenticación]
 *     summary: Solicitar un código de recuperación
 *     description: Si la cuenta está activa, se envía un código válido por diez minutos. Se permite un envío cada cinco minutos por cuenta.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, captchaId, captchaAnswer]
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 maxLength: 254
 *               captchaId:
 *                 type: string
 *                 format: uuid
 *                 description: Identificador obtenido con GET /api/captcha.
 *               captchaAnswer:
 *                 type: string
 *                 description: Texto de la imagen CAPTCHA.
 *     responses:
 *       202:
 *         description: Solicitud aceptada sin confirmar la existencia de la cuenta.
 *       400:
 *         description: Correo inválido, CAPTCHA incorrecto o expirado.
 *       429:
 *         description: Se superó el límite de 5 solicitudes por IP en 15 minutos.
 *       503:
 *         description: Recuperación no disponible temporalmente.
 */
  router.post('/forgot-password', forgotPasswordLimiter, validateCaptcha, validateRequest, configured, (req, res) => {
    const { email, resetSecret } = res.locals;
    res.status(202).json({
      message: 'Si la cuenta está activa, recibirá un código de recuperación.',
    });
    // Keep account lookup and SMTP latency out of the public response.
    setImmediate(() => {
      issueCode(deps, email, resetSecret).catch(() => {
        console.error('Error al procesar la solicitud de recuperación.');
      });
    });
  });

/**
 * @openapi
 * /api/auth/reset-password:
 *   post:
 *     tags: [Autenticación]
 *     summary: Restablecer la contraseña
 *     description: El código admite cinco intentos fallidos y se consume al cambiar la contraseña.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, code, newPassword, captchaId, captchaAnswer]
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 maxLength: 254
 *               code:
 *                 type: string
 *                 pattern: '^[0-9]{6}$'
 *                 description: Código de seis dígitos recibido por correo.
 *               newPassword:
 *                 type: string
 *                 format: password
 *                 minLength: 12
 *                 description: Máximo de 72 bytes en UTF-8 y fortaleza intermedia o fuerte.
 *               captchaId:
 *                 type: string
 *                 format: uuid
 *                 description: Identificador obtenido con GET /api/captcha.
 *               captchaAnswer:
 *                 type: string
 *                 description: Texto de la imagen CAPTCHA.
 *     responses:
 *       200:
 *         description: Contraseña actualizada correctamente.
 *       400:
 *         description: Correo inválido, contraseña inválida, código inválido o expirado, CAPTCHA incorrecto o expirado.
 *       429:
 *         description: Se superó el límite de 15 solicitudes por IP en 15 minutos.
 *       503:
 *         description: Recuperación no disponible temporalmente.
 */
  router.post('/reset-password', resetPasswordLimiter, validateCaptcha, validateRequest, configured, async (req, res) => {
    const { email, resetSecret } = res.locals;
    const { code, newPassword } = req.body;
    if (typeof code !== 'string' || !/^[0-9]{6}$/.test(code)) {
      return res.status(400).json({ message: invalid });
    }
    if (typeof newPassword !== 'string' || newPassword.length < 12 ||
        Buffer.byteLength(newPassword, 'utf8') > 72 || getPasswordStrength(newPassword) === 'débil') {
      return res.status(400).json({
        message: 'La contraseña debe tener al menos 12 caracteres, máximo 72 bytes y fortaleza intermedia o fuerte.',
      });
    }
    try {
      const ok = await resetPassword(deps, email, code, newPassword, resetSecret);
      if (!ok) return res.status(400).json({ message: invalid });
      return res.json({ message: 'Contraseña actualizada correctamente.' });
    } catch {
      return res.status(503).json({ message: unavailable });
    }
  });

  return router;
}

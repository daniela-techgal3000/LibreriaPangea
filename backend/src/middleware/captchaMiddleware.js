
import { verifyCaptcha } from '../services/captchaService.js';

export function validateCaptcha(req, res, next) {
  const { captchaId, captchaAnswer } = req.body || {};

  if (!verifyCaptcha(captchaId, captchaAnswer)) {
    return res.status(400).json({
      success: false,
      message: 'CAPTCHA incorrecto o expirado. Intente nuevamente.',
    });
  }

  next();
}

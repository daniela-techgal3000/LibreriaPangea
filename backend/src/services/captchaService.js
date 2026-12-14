
import svgCaptcha from 'svg-captcha';
import { randomUUID } from 'node:crypto';

const challenges = new Map();

const CAPTCHA_EXPIRATION = 5 * 60 * 1000;
const MAX_CHALLENGES = 1000;

export function generateCaptcha() {
  const now = Date.now();

  for (const [id, challenge] of challenges) {
    if (challenge.expiresAt <= now) {
      challenges.delete(id);
    }
  }

  if (challenges.size >= MAX_CHALLENGES) {
    throw new Error('Demasiadas solicitudes CAPTCHA');
  }

  const captcha = svgCaptcha.create({
    size: 5,
    noise: 3,
    color: true,
    background: '#f0f0f0',
    ignoreChars: '0oO1ilI',
    width: 200,
    height: 70,
  });

  const captchaId = randomUUID();

  challenges.set(captchaId, {
    answer: captcha.text.toLowerCase(),
    expiresAt: now + CAPTCHA_EXPIRATION,
  });

  return {
    captchaId,
    image: captcha.data,
  };
}

export function verifyCaptcha(captchaId, answer) {
  if (typeof captchaId !== 'string' ||
      typeof answer !== 'string') {
    return false;
  }

  const challenge = challenges.get(captchaId);

  if (!challenge) {
    return false;
  }

  challenges.delete(captchaId);

  if (Date.now() >= challenge.expiresAt) {
    return false;
  }

  return challenge.answer === answer.trim().toLowerCase();
}

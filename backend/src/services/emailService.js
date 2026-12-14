
import nodemailer from 'nodemailer';

const sendScope = 'https://www.googleapis.com/auth/gmail.send';
const diagnostics = new WeakMap();
const quotaReasons = ['rateLimitExceeded', 'userRateLimitExceeded', 'dailyLimitExceeded', 'quotaExceeded'];
const safeReasons = new Set([
  ...quotaReasons, 'invalid_grant', 'invalid_client', 'invalid_request', 'invalid_scope',
  'unauthorized_client', 'temporarily_unavailable', 'accessNotConfigured', 'domainPolicy',
  'authError', 'insufficientPermissions', 'forbidden', 'badRequest', 'backendError',
  'SERVICE_DISABLED', 'ACCESS_TOKEN_SCOPE_INSUFFICIENT',
]);

function failure(category, status, reason) {
  const error = new Error('Gmail delivery failed');
  const fields = [category];
  if (Number.isInteger(status) && status >= 100 && status <= 599) fields.push(status);
  if (reason) fields.push(reason);
  diagnostics.set(error, fields.join(' '));
  return error;
}

export function recoveryDiagnostic(error) {
  return diagnostics.get(error) ?? 'No se pudo enviar el correo de recuperación.';
}

async function rejectedRequest(response, oauth) {
  const body = await response.json().catch(() => null);
  const candidates = oauth ? [body?.error] : [
    body?.error?.details?.[0]?.reason, body?.error?.errors?.[0]?.reason,
  ];
  const reason = candidates.find(value => safeReasons.has(value));
  const { status } = response;
  if (oauth) {
    return failure(reason === 'invalid_grant' ? 'GMAIL_REFRESH_TOKEN_INVALID' : 'GMAIL_OAUTH_FAILED', status, reason);
  }
  const denied = status === 401 || (status === 403 && !quotaReasons.includes(reason));
  return failure(denied ? 'GMAIL_AUTHORIZATION_FAILED' : 'GMAIL_DELIVERY_FAILED', status, reason);
}

async function sendViaGmail(config, mail) {
  const missing = Object.keys(config).filter(key => !config[key]);
  if (missing.length) throw failure('GMAIL_CONFIG_MISSING', null, missing.join(','));
  let stage = 'GMAIL_OAUTH_FAILED';
  try {
    const options = { method: 'POST', redirect: 'error' };
    const token = await fetch('https://oauth2.googleapis.com/token', {
      ...options,
      signal: AbortSignal.timeout(15000),
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        client_id: config.clientId,
        client_secret: config.clientSecret,
        refresh_token: config.refreshToken,
        scope: sendScope,
      }),
    });
    if (!token.ok) throw await rejectedRequest(token, true);
    const { access_token, scope } = await token.json().catch(() => null) ?? {};
    if (typeof access_token !== 'string' || !access_token.trim()) {
      throw failure(stage, token.status, 'invalid_token_response');
    }
    if (scope !== undefined && (typeof scope !== 'string' || scope.trim() !== sendScope)) {
      throw failure('GMAIL_AUTHORIZATION_FAILED', token.status, 'scope_mismatch');
    }

    stage = 'GMAIL_DELIVERY_FAILED';
    // Compose MIME in memory without opening an SMTP connection.
    const composer = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: 'windows' });
    const { message } = await composer.sendMail({
      ...mail, from: { name: 'Librería Pangea', address: config.sender },
    });
    const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      ...options,
      signal: AbortSignal.timeout(15000),
      headers: { Authorization: `Bearer ${access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw: message.toString('base64url') }),
    });
    if (!response.ok) throw await rejectedRequest(response, false);
  } catch (error) {
    if (diagnostics.has(error)) throw error;
    throw failure(stage, null, error?.name === 'TimeoutError' ? 'timeout' : 'request_failed');
  }
}

export async function sendPasswordResetEmail(email, code) {
  const subject = 'Recuperación de contraseña - Librería Pangea';
  const text = `Tu código de recuperación es ${code}.
Este código vence en 10 minutos.
Si no solicitaste recuperar tu contraseña, ignora este mensaje.`;
  const gmail = {
    clientId: process.env.GMAIL_CLIENT_ID?.trim(),
    clientSecret: process.env.GMAIL_CLIENT_SECRET?.trim(),
    refreshToken: process.env.GMAIL_REFRESH_TOKEN?.trim(),
    sender: process.env.GMAIL_SENDER_EMAIL?.trim(),
  };
  if (Object.values(gmail).some(Boolean) ||
      (process.env.NODE_ENV === 'production' && !process.env.BREVO_API_KEY &&
       !process.env.BREVO_SENDER_EMAIL && !process.env.SMTP_USER && !process.env.SMTP_PASSWORD)) {
    return sendViaGmail(gmail, { to: email, subject, text });
  }

  const { BREVO_API_KEY, BREVO_SENDER_EMAIL } = process.env;
  if (BREVO_API_KEY || BREVO_SENDER_EMAIL) {
    if (!BREVO_API_KEY || !BREVO_SENDER_EMAIL) throw new Error('Incomplete Brevo configuration');
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': BREVO_API_KEY, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        sender: { name: 'Librería Pangea', email: BREVO_SENDER_EMAIL },
        to: [{ email }], subject, textContent: text,
      }),
    });
    if (!response.ok) throw new Error('Brevo rejected the email');
    return;
  }

  const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASSWORD,
    },
  });

  await transporter.sendMail({
    from: `"Librería Pangea" <${process.env.SMTP_USER}>`,
    to: email,
    subject,
    text,
  });
}

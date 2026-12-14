
import nodemailer from 'nodemailer';

const sendScope = 'https://www.googleapis.com/auth/gmail.send';

async function sendViaGmail(config, mail) {
  try {
    if (!Object.values(config).every(value => value?.trim())) throw new Error();
    const options = { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000) };
    const token = await fetch('https://oauth2.googleapis.com/token', {
      ...options,
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        client_id: config.clientId,
        client_secret: config.clientSecret,
        refresh_token: config.refreshToken,
        scope: sendScope,
      }),
    });
    if (!token.ok) throw new Error();
    const { access_token, scope } = await token.json();
    if (typeof access_token !== 'string' || !access_token.trim() ||
        (scope !== undefined && scope !== sendScope)) throw new Error();

    // Compose MIME in memory without opening an SMTP connection.
    const composer = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: 'windows' });
    const { message } = await composer.sendMail({
      ...mail, from: { name: 'Librería Pangea', address: config.sender },
    });
    const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      ...options,
      headers: { Authorization: `Bearer ${access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw: message.toString('base64url') }),
    });
    if (!response.ok) throw new Error();
  } catch {
    // Never propagate provider responses or request details containing credentials.
    throw new Error('Gmail delivery failed');
  }
}

export async function sendPasswordResetEmail(email, code) {
  const subject = 'Recuperación de contraseña - Librería Pangea';
  const text = `Tu código de recuperación es ${code}.
Este código vence en 10 minutos.
Si no solicitaste recuperar tu contraseña, ignora este mensaje.`;
  const gmail = {
    clientId: process.env.GMAIL_CLIENT_ID,
    clientSecret: process.env.GMAIL_CLIENT_SECRET,
    refreshToken: process.env.GMAIL_REFRESH_TOKEN,
    sender: process.env.GMAIL_SENDER_EMAIL,
  };
  if (Object.values(gmail).some(Boolean)) {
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

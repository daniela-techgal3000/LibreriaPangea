
import nodemailer from 'nodemailer';

export async function sendPasswordResetEmail(email, code) {
  const subject = 'Recuperación de contraseña - Librería Pangea';
  const text = `Tu código de recuperación es ${code}.
Este código vence en 10 minutos.
Si no solicitaste recuperar tu contraseña, ignora este mensaje.`;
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


import nodemailer from 'nodemailer';

export async function sendPasswordResetEmail(email, code) {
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
    subject: 'Recuperación de contraseña - Librería Pangea',
    text: `Tu código de recuperación es ${code}. 
Este código vence en 10 minutos.
Si no solicitaste recuperar tu contraseña, ignora este mensaje.`,
  });
}

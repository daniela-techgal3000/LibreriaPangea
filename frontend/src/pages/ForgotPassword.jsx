import { useNavigate } from 'react-router';
import RecoveryForm from '../components/RecoveryForm';
import { forgotPassword } from '../services/authService';

export default function ForgotPassword() {
  const navigate = useNavigate();

  async function requestCode(email, captchaId, captchaAnswer) {
    const response = await forgotPassword(email, captchaId, captchaAnswer);
    if (response.status !== 202) throw new Error();
    navigate('/reset-password', { state: { email, requested: true } });
  }

  return (
    <RecoveryForm
      title="Recupera tu contraseña"
      description="Ingresa el correo de tu cuenta para solicitar un código de recuperación."
      submit={requestCode}
      action="Enviar código"
      pending="Solicitando código…"
      fallback="No se pudo solicitar el código. Inténtalo de nuevo."
      link="/login"
      linkText="Volver a iniciar sesión"
    />
  );
}

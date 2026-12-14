import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import RecoveryForm from '../components/RecoveryForm';
import PasswordStrength from '../components/PasswordStrength';
import { getPasswordStrength } from '../utils/passwordValidator';
import { resetPassword } from '../services/authService';

export default function ResetPassword() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [visible, setVisible] = useState(false);

  function validate() {
    if (!/^[0-9]{6}$/.test(code)) return 'Ingresa los seis dígitos del código de recuperación.';
    if (password.length < 12) return 'La contraseña debe tener al menos 12 caracteres.';
    if (new TextEncoder().encode(password).length > 72) return 'La contraseña no debe superar los 72 bytes.';
    if (getPasswordStrength(password) === 'débil') return 'La contraseña es demasiado débil.';
    if (password !== confirmation) return 'Las contraseñas no coinciden.';
  }

  async function changePassword(email, captchaId, captchaAnswer) {
    const response = await resetPassword(email, code, password, captchaId, captchaAnswer);
    if (response.status !== 200) throw new Error();
    setCode('');
    setPassword('');
    setConfirmation('');
    setVisible(false);
    navigate('/login', { replace: true, state: { passwordReset: true } });
  }

  return (
    <RecoveryForm
      title="Restablece tu contraseña"
      description={
        <>
          {state?.requested && (
            <p role="status" className="font-medium text-black">
              Si la cuenta está activa, recibirá un código de recuperación.
            </p>
          )}
          <p>El código vence en 10 minutos. Puedes solicitar otro después de 5 minutos.</p>
        </>
      }
      initialEmail={state?.email}
      validate={validate}
      submit={changePassword}
      action="Cambiar contraseña"
      pending="Cambiando contraseña…"
      fallback="No se pudo cambiar la contraseña. Inténtalo de nuevo."
      link="/forgot-password"
      linkText="Solicitar otro código de recuperación"
    >
      <div>
        <label htmlFor="code" className="mb-2 block">Código de recuperación</label>
        <input id="code" type="text" inputMode="numeric" autoComplete="one-time-code"
          pattern="[0-9]{6}" placeholder="6 dígitos" required
          value={code} onChange={event => setCode(event.target.value)} />
      </div>
      <div>
        <label htmlFor="newPassword" className="mb-2 block">Nueva contraseña</label>
        <input id="newPassword" type={visible ? 'text' : 'password'} required
          autoComplete="new-password" aria-describedby="passwordHint"
          value={password} onChange={event => setPassword(event.target.value)} />
        <p id="passwordHint" className="mt-2 text-sm text-gray-700">
          Mínimo 12 caracteres, máximo 72 bytes y fortaleza intermedia o fuerte.
        </p>
        <PasswordStrength password={password} />
      </div>
      <div>
        <label htmlFor="confirmation" className="mb-2 block">Confirmar contraseña</label>
        <input id="confirmation" type={visible ? 'text' : 'password'} required
          autoComplete="new-password" value={confirmation}
          onChange={event => setConfirmation(event.target.value)} />
      </div>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={visible} onChange={event => setVisible(event.target.checked)} />
        Mostrar contraseñas
      </label>
    </RecoveryForm>
  );
}

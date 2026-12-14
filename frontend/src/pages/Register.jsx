
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { register } from '../services/authService';
import { getPasswordStrength } from '../utils/passwordValidator';
import PasswordStrength from '../components/PasswordStrength';
import Captcha from '../components/Captcha';

const Register = () => {
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [captchaId, setCaptchaId] = useState('');
  const [captchaAnswer, setCaptchaAnswer] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const navigate = useNavigate();

  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!form.name.trim()) {
      setError('El nombre es obligatorio.');
      return;
    }

    if (form.password.length < 12) {
      setError('La contraseña debe tener al menos 12 caracteres.');
      return;
    }

    if (new TextEncoder().encode(form.password).length > 72) {
      setError('La contraseña no debe superar los 72 bytes.');
      return;
    }

    if (getPasswordStrength(form.password) === 'débil') {
      setError('La contraseña es demasiado débil.');
      return;
    }

    if (form.password !== form.confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    if (!captchaId || !captchaAnswer.trim()) {
      setError('Ingrese el código de seguridad.');
      return;
    }

    try {
      setSubmitting(true);

      await register(
        form.name.trim(),
        form.email.trim(),
        form.password,
        captchaId,
        captchaAnswer
      );

      navigate('/login', { replace: true });

    } catch (err) {
      setError(
        err.response?.data?.message ||
        'No se pudo registrar la cuenta.'
      );

      setRefreshKey((previous) => previous + 1);

    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 p-4">

      <form
        onSubmit={handleSubmit}
        className="min-w-0 wrap-anywhere bg-white p-4 sm:p-8 rounded-xl shadow-md w-full max-w-md"
      >

        <h1 className="text-2xl text-center mb-6">
          Crear una cuenta
        </h1>

        {error && (
          <p
            role="alert"
            className="bg-red-100 text-red-700 p-3 rounded mb-4"
          >
            {error}
          </p>
        )}

        <label htmlFor="name" className="block mb-2">
          Nombre completo
        </label>

        <input
          id="name"
          name="name"
          value={form.name}
          onChange={handleChange}
          autoComplete="name"
          className="w-full border rounded p-3 mb-4"
          required
        />

        <label htmlFor="email" className="block mb-2">
          Correo electrónico
        </label>

        <input
          id="email"
          name="email"
          type="email"
          value={form.email}
          onChange={handleChange}
          autoComplete="email"
          className="w-full border rounded p-3 mb-4"
          required
        />

        <label htmlFor="password" className="block mb-2">
          Contraseña
        </label>

        <input
          id="password"
          name="password"
          type={showPassword ? 'text' : 'password'}
          value={form.password}
          onChange={handleChange}
          autoComplete="new-password"
          className="w-full border rounded p-3"
          required
        />

        <PasswordStrength password={form.password} />

        <p className="text-xs text-gray-500 mt-2">
          Utilice al menos 12 caracteres.
          Combine mayúsculas, minúsculas, números y símbolos.
        </p>

        <label htmlFor="confirmPassword" className="block mt-4 mb-2">
          Confirmar contraseña
        </label>

        <input
          id="confirmPassword"
          name="confirmPassword"
          type={showPassword ? 'text' : 'password'}
          value={form.confirmPassword}
          onChange={handleChange}
          autoComplete="new-password"
          className="w-full border rounded p-3 mb-3"
          required
        />

        <label className="flex items-center gap-2 mb-6 text-sm">
          <input
            type="checkbox"
            checked={showPassword}
            onChange={(e) => setShowPassword(e.target.checked)}
          />
          Mostrar contraseñas
        </label>

        <Captcha
          captchaId={captchaId}
          setCaptchaId={setCaptchaId}
          captchaAnswer={captchaAnswer}
          setCaptchaAnswer={setCaptchaAnswer}
          refreshKey={refreshKey}
          disabled={submitting}
        />

        <button
          type="submit"
          disabled={submitting || !captchaId || !captchaAnswer.trim()}
          className="w-full bg-pangea-red text-white p-3 rounded hover:bg-red-800 transition-colors disabled:cursor-not-allowed"
        >
          {submitting ? 'Registrando...' : 'Registrarse'}
        </button>

        <p className="text-center text-sm mt-5">
          ¿Ya tienes una cuenta?{' '}
          <Link
            to="/login"
            className="text-pangea-red font-semibold hover:underline"
          >
            Iniciar sesión
          </Link>
        </p>

      </form>
    </div>
  );
};

export default Register;


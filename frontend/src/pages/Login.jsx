
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../context/AuthContext';
import Captcha from '../components/Captcha';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [captchaId, setCaptchaId] = useState('');
  const [captchaAnswer, setCaptchaAnswer] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const { login } = useAuth();
  const navigate = useNavigate();
  const { state } = useLocation();

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!captchaId || !captchaAnswer.trim()) {
      setError('Ingrese el código de seguridad.');
      return;
    }

    setSubmitting(true);

    try {
      const user = await login(
        email,
        password,
        captchaId,
        captchaAnswer
      );

      if (user.role === 'ADMIN') {
        navigate('/admin/libros');
      } else {
        navigate('/');
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'No se pudo iniciar sesión'
      );

      setRefreshKey((previous) => previous + 1);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 p-4">
      <form
        onSubmit={handleSubmit}
        className="min-w-0 wrap-anywhere bg-white p-4 sm:p-8 rounded-xl shadow-md w-full max-w-md"
      >
        <h1 className="text-2xl text-center mb-6">
          Iniciar sesión
        </h1>

        {state?.cartLogin && !error && (
          <p role="status" className="mb-4 text-neutral-800">
            Inicia sesión con tu cuenta de cliente para añadir libros al carrito.
          </p>
        )}

        {state?.passwordReset && !error && (
          <p role="status" className="mb-4 text-green-800">
            Contraseña actualizada correctamente. Inicia sesión con tu nueva contraseña.
          </p>
        )}

        {error && (
          <p className="bg-red-100 text-red-700 p-3 rounded mb-4" role="alert">
            {error}
          </p>
        )}

        <label className="block mb-2" htmlFor="email">
          Correo electrónico
        </label>

        <input
          id="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          className="w-full border rounded p-3 mb-4"
          required
        />

        <label className="block mb-2" htmlFor="password">
          Contraseña
        </label>

        <input
          id="password"
          type={showPassword ? 'text' : 'password'}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          className="w-full border rounded p-3 mb-3"
          required
        />

        <label className="flex items-center gap-2 mb-6 text-sm">
          <input
            type="checkbox"
            checked={showPassword}
            onChange={(e) => setShowPassword(e.target.checked)}
          />
          Mostrar contraseña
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
          {submitting ? 'Ingresando...' : 'Ingresar'}
        </button>
        <Link to="/forgot-password" className="block mt-5 text-center text-pangea-red underline">
          ¿Olvidaste tu contraseña?
        </Link>
      </form>
    </div>
  );
}




import { useEffect, useState } from 'react';
import api from '../services/api';

export default function Captcha({
  captchaId,
  setCaptchaId,
  captchaAnswer,
  setCaptchaAnswer,
  refreshKey,
  disabled = false,
}) {
  const [image, setImage] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadCaptcha() {
    setLoading(true);
    setError('');
    setCaptchaId('');
    setCaptchaAnswer('');
    setImage('');

    try {
      const response = await api.get('/captcha');
      const data = response.data.data;

      setCaptchaId(data.captchaId);
      setImage(data.image);
    } catch {
      setError('No se pudo cargar el CAPTCHA.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCaptcha();
  }, [refreshKey]);

  return (
    <div className="mb-6">
      <label htmlFor="captchaAnswer" className="block mb-2">
        Código de seguridad
      </label>

      <div className="flex flex-wrap items-center gap-3 mb-3">
        {loading ? (
          <p>Cargando CAPTCHA...</p>
        ) : image ? (
          <img
            src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(image)}`}
            alt="Imagen del código de seguridad CAPTCHA"
            className="h-auto max-w-full border rounded"
          />
        ) : null}

        <button
          type="button"
          onClick={loadCaptcha}
          disabled={loading || disabled}
          className="w-full sm:w-auto border rounded px-3 py-2 hover:bg-gray-100 disabled:opacity-50"
        >
          Nuevo código
        </button>
      </div>

      {error && (
        <p className="text-red-600 text-sm mb-2" role="alert">
          {error}
        </p>
      )}

      <input
        id="captchaAnswer"
        type="text"
        value={captchaAnswer}
        onChange={(e) => setCaptchaAnswer(e.target.value)}
        placeholder="Código de la imagen"
        autoComplete="off"
        maxLength={5}
        disabled={loading || !captchaId || disabled}
        className="w-full border rounded p-3"
        required
      />
    </div>
  );
}

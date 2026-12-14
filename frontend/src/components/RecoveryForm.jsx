import { useRef, useState } from 'react';
import { Link } from 'react-router';
import Captcha from './Captcha';

export default function RecoveryForm({
  title, description, initialEmail = '', children, validate, submit,
  action, pending, fallback, link, linkText,
}) {
  const [email, setEmail] = useState(initialEmail);
  const [captchaId, setCaptchaId] = useState('');
  const [captchaAnswer, setCaptchaAnswer] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (inFlight.current) return;

    const address = email.trim().toLowerCase();
    if (!event.currentTarget.elements.email.validity.valid ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) || address.length > 254) {
      setError('Ingresa un correo electrónico válido.');
      return;
    }
    const problem = validate?.();
    if (problem || !captchaId || !captchaAnswer.trim()) {
      setError(problem || 'Ingresa el código de seguridad.');
      return;
    }

    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      await submit(address, captchaId, captchaAnswer.trim());
    } catch (err) {
      setError(err.response?.data?.message || fallback);
      setCaptchaId('');
      setRefreshKey(key => key + 1);
    } finally {
      setCaptchaAnswer('');
      setBusy(false);
      inFlight.current = false;
    }
  }

  return (
    <section className="flex flex-1 flex-col items-center justify-center bg-black px-4 py-10 sm:py-14">
      <p className="mb-6 text-center text-xl sm:text-3xl font-bold tracking-widest text-white">
        LIBRERÍA PANGEA
      </p>
      <form noValidate onSubmit={handleSubmit} aria-busy={busy}
        className="min-w-0 wrap-anywhere w-full max-w-md rounded-2xl bg-white p-5 text-black shadow-lg sm:p-8">
        <h1 className="text-center text-2xl">{title}</h1>
        <div className="mt-3 mb-6 space-y-2 text-center leading-relaxed text-gray-700">
          {description}
        </div>
        <fieldset disabled={busy} className="min-w-0 space-y-5 [&_label]:font-medium [&_input:not([type=checkbox])]:w-full [&_input]:rounded-lg [&_input]:border [&_input]:border-gray-500 [&_input]:p-3">
          <div>
            <label htmlFor="email" className="mb-2 block">Correo electrónico</label>
            <input id="email" name="email" type="email" autoComplete="email" required
              value={email} onChange={event => setEmail(event.target.value)} />
          </div>
          {children}
          <Captcha captchaId={captchaId} setCaptchaId={setCaptchaId}
            captchaAnswer={captchaAnswer} setCaptchaAnswer={setCaptchaAnswer}
            refreshKey={refreshKey} disabled={busy} />
        </fieldset>
        {error && <p role="alert" className="mb-4 text-red-800">{error}</p>}
        <button type="submit" disabled={busy || !captchaId}
          className="w-full rounded-lg bg-pangea-red p-3 text-lg text-white enabled:hover:bg-red-800 disabled:cursor-not-allowed">
          {busy ? pending : action}
        </button>
        <Link to={link} className="mt-5 block text-center font-medium text-pangea-red underline underline-offset-4">
          {linkText}
        </Link>
      </form>
    </section>
  );
}

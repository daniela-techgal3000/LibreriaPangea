import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import express from 'express';
import { once } from 'node:events';
import { sendPasswordResetEmail } from '../src/services/emailService.js';

test('production listener, health and browser origins', async t => {
  const origin = 'https://store.example';
  Object.assign(process.env, { NODE_ENV: 'production', FRONTEND_URL: origin, PORT: '10000' });
  const db = new URL('../src/db.js', import.meta.url).href;
  const hooks = registerHooks({
    load(url, context, next) {
      if (url === db || url.endsWith('/dotenv/config.js')) {
        return { shortCircuit: true, format: 'module', source: 'export default {}' };
      }
      return next(url, context);
    },
  });
  t.after(() => hooks.deregister());
  const listen = express.application.listen;
  let server;
  t.mock.method(express.application, 'listen', function (port, host) {
    assert.equal(port, '10000');
    assert.equal(host, '0.0.0.0');
    assert.equal(this.get('trust proxy'), 1);
    server = listen.call(this, 0, '127.0.0.1');
  });
  await import('../src/server.js');
  t.after(() => server.close());
  if (!server.listening) await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port + '/healthz';
  for (const value of [origin, origin + '.evil.example']) {
    const res = await fetch(url, { headers: { Origin: value } });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('access-control-allow-origin'), value === origin ? origin : null);
  }
});

test('Brevo sends the code via HTTPS and propagates delivery errors', async t => {
  process.env.BREVO_API_KEY = 'test-only';
  process.env.BREVO_SENDER_EMAIL = 'sender@example.org';
  const request = t.mock.method(globalThis, 'fetch', async () => ({ ok: true }));
  await sendPasswordResetEmail('user@example.org', '001234');
  const [url, options] = request.mock.calls[0].arguments;
  assert.equal(url, 'https://api.brevo.com/v3/smtp/email');
  assert.equal(options.headers['api-key'], 'test-only');
  assert.match(JSON.parse(options.body).textContent, /001234/);
  request.mock.mockImplementation(async () => ({ ok: false }));
  await assert.rejects(sendPasswordResetEmail('user@example.org', '001234'), /rejected/);
});

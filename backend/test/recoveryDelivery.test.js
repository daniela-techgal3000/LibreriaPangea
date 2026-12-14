import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { registerHooks } from 'node:module';
import { setImmediate } from 'node:timers/promises';
import express from 'express';
import svg from 'svg-captcha';
import nodemailer from 'nodemailer';
import { generateCaptcha } from '../src/services/captchaService.js';

test('production forgot-password dispatches through the configured provider and logs safe failures',
  { timeout: 10000 }, async t => {
    Object.assign(process.env, {
      NODE_ENV: 'production', FRONTEND_URL: 'https://store.example.org',
      RESET_CODE_SECRET: 'test-only'.repeat(5),
      GMAIL_CLIENT_ID: 'mock-client', GMAIL_CLIENT_SECRET: 'mock-secret',
      GMAIL_REFRESH_TOKEN: 'mock-refresh', GMAIL_SENDER_EMAIL: 'sender@example.org',
      BREVO_API_KEY: 'mock-key', BREVO_SENDER_EMAIL: 'sender@example.org',
      SMTP_USER: 'mock-user', SMTP_PASSWORD: 'mock-password',
    });
    // Load the actual server and auth router without dotenv or a database client.
    const db = new URL('../src/db.js', import.meta.url).href;
    const hooks = registerHooks({
      load(url, context, next) {
        if (url === db || url.endsWith('/dotenv/config.js')) {
          return { shortCircuit: true, format: 'module', source: 'export default { user: {} }' };
        }
        return next(url, context);
      },
    });
    t.after(() => hooks.deregister());
    const { default: prisma } = await import(db);
    let cleared;
    prisma.user.findUnique = async () => ({ id: 1, isActive: true });
    prisma.user.updateMany = async ({ data }) => {
      if (data.resetTokenHash === null) cleared.resolve();
      return { count: 1 };
    };
    const listen = express.application.listen;
    let server;
    t.mock.method(express.application, 'listen', function () {
      server = listen.call(this, 0, '127.0.0.1');
    });
    await import('../src/server.js');
    t.after(() => server.close());
    if (!server.listening) await once(server, 'listening');

    const post = globalThis.fetch;
    const log = t.mock.method(console, 'error', () => {});
    const calls = [];
    let rejectRefresh = true;
    t.mock.method(svg, 'create', () => ({ text: 'dummy', data: '' }));
    const transport = nodemailer.createTransport;
    t.mock.method(nodemailer, 'createTransport', options => {
      if (options.streamTransport) return transport(options);
      return { sendMail: async () => { calls.push('smtp'); throw Error('private'); } };
    });
    t.mock.method(globalThis, 'fetch', async url => {
      const host = new URL(url).hostname;
      calls.push(host);
      if (host === 'oauth2.googleapis.com') {
        return rejectRefresh
          ? Response.json({ error: 'invalid_grant' }, { status: 400 })
          : Response.json({ access_token: 'mock-access' });
      }
      return Response.json({ error: { message: 'private' } }, { status: 403 });
    });

    async function attempt(expectedCalls, diagnostic) {
      cleared = Promise.withResolvers();
      const before = log.mock.callCount();
      const { captchaId } = generateCaptcha();
      const response = await post('http://127.0.0.1:' + server.address().port + '/api/auth/forgot-password', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'customer@example.org', captchaId, captchaAnswer: 'dummy' }),
      });
      assert.equal(response.status, 202);
      assert.deepEqual(await response.json(), {
        message: 'Si la cuenta está activa, recibirá un código de recuperación.',
      });
      await cleared.promise;
      await setImmediate();
      assert.deepEqual(calls.splice(0), expectedCalls);
      assert.equal(log.mock.callCount(), before + 1);
      assert.deepEqual(log.mock.calls.at(-1).arguments, [diagnostic]);
    }

    await attempt(['oauth2.googleapis.com'], 'GMAIL_REFRESH_TOKEN_INVALID 400 invalid_grant');
    rejectRefresh = false;
    await attempt(['oauth2.googleapis.com', 'gmail.googleapis.com'], 'GMAIL_AUTHORIZATION_FAILED 403');
    process.env.GMAIL_CLIENT_SECRET = '';
    await attempt([], 'GMAIL_CONFIG_MISSING clientSecret');
    process.env.GMAIL_CLIENT_ID = process.env.GMAIL_REFRESH_TOKEN = process.env.GMAIL_SENDER_EMAIL = '';
    const generic = 'No se pudo enviar el correo de recuperación.';
    await attempt(['api.brevo.com'], generic);
    process.env.BREVO_API_KEY = process.env.BREVO_SENDER_EMAIL = '';
    await attempt(['smtp'], generic);
  });

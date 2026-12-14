import test from 'node:test';
import assert from 'node:assert/strict';
import nodemailer from 'nodemailer';
import { sendPasswordResetEmail } from '../src/services/emailService.js';
import { issueCode } from '../src/services/recoveryService.js';

const scope = 'https://www.googleapis.com/auth/gmail.send';
const send = () => sendPasswordResetEmail('customer@example.org', '001234');
const settings = {
  GMAIL_CLIENT_ID: 'mock-client',
  GMAIL_CLIENT_SECRET: 'mock-secret',
  GMAIL_REFRESH_TOKEN: 'mock-refresh',
  GMAIL_SENDER_EMAIL: 'sender@example.org',
};

test.beforeEach(() => Object.assign(process.env, settings, {
  BREVO_API_KEY: '', BREVO_SENDER_EMAIL: '', SMTP_USER: 'local@example.org', SMTP_PASSWORD: 'mock',
}));

test('Gmail refreshes with send-only scope and submits the Spanish MIME message', async t => {
  const request = t.mock.method(globalThis, 'fetch', async url =>
    url.startsWith('https://oauth2.') ? Response.json({ access_token: 'mock-access', scope }) : Response.json({}));
  await send();
  const [refresh, delivery] = request.mock.calls.map(call => call.arguments);
  assert.equal(refresh[0], 'https://oauth2.googleapis.com/token');
  assert.deepEqual(Object.fromEntries(refresh[1].body), {
    client_id: 'mock-client', client_secret: 'mock-secret', refresh_token: 'mock-refresh',
    grant_type: 'refresh_token', scope,
  });
  assert.equal(delivery[0], 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send');
  assert.equal(delivery[1].headers.Authorization, 'Bearer mock-access');
  const { raw } = JSON.parse(delivery[1].body);
  assert.match(raw, /^[A-Za-z0-9_-]+$/);
  const mime = Buffer.from(raw, 'base64url').toString();
  assert.match(mime, /From: .*<sender@example.org>/);
  assert.match(mime, /To: customer@example.org/);
  assert.match(mime, /001234/);
  // Unfold quoted-printable soft line breaks before checking the visible text.
  assert.match(mime.replace(/=\r\n/g, ''), /10 minutos/);
  assert.doesNotMatch(mime, /mock-/);
});

test('partial settings, OAuth failures, extra scopes and Gmail failures fail closed', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => { throw new Error('mock-secret'); });
  const rejected = () => assert.rejects(send(), { message: 'Gmail delivery failed' });
  process.env.GMAIL_REFRESH_TOKEN = '';
  await rejected();
  assert.equal(request.mock.callCount(), 0);
  Object.assign(process.env, settings);
  await rejected();
  request.mock.mockImplementation(async () => Response.json({ access_token: 'mock', scope: scope + ' extra' }));
  await rejected();
  assert.equal(request.mock.callCount(), 2);
  request.mock.mockImplementation(async url => url.startsWith('https://oauth2.')
    ? Response.json({ access_token: 'mock' }) : new Response('mock-secret', { status: 403 }));
  await rejected();
  assert.equal(request.mock.callCount(), 4);
});

test('empty Gmail and Brevo settings preserve local SMTP', async t => {
  for (const key of Object.keys(settings)) process.env[key] = '';
  const smtp = t.mock.method(nodemailer, 'createTransport', () => ({ sendMail: async () => {} }));
  await send();
  assert.equal(smtp.mock.calls[0].arguments[0].host, 'smtp.gmail.com');
});

test('recovery logs only safe Gmail diagnostics and clears failed codes', async t => {
  const log = t.mock.method(console, 'error', () => {});
  const request = t.mock.method(globalThis, 'fetch', async () => { throw Error('mock-secret'); });
  const users = {
    findUnique: async () => ({ id: 1, isActive: true }),
    updateMany: t.mock.fn(async () => ({ count: 1 })),
  };
  async function check(expected) {
    const before = log.mock.callCount();
    await issueCode({ users, sendEmail: sendPasswordResetEmail }, 'customer@example.org', 'dummy');
    assert.equal(log.mock.callCount(), before + 1);
    assert.deepEqual(log.mock.calls.at(-1).arguments, [expected]);
    assert.deepEqual(users.updateMany.mock.calls.at(-1).arguments[0].data, { resetTokenHash: null });
  }
  process.env.GMAIL_CLIENT_SECRET = ' ';
  await check('GMAIL_CONFIG_MISSING clientSecret');
  assert.equal(request.mock.callCount(), 0);
  Object.assign(process.env, settings);
  await check('GMAIL_OAUTH_FAILED request_failed');
  for (const [error, expected] of [
    ['invalid_grant', 'GMAIL_REFRESH_TOKEN_INVALID 400 invalid_grant'],
    ['invalid_client', 'GMAIL_OAUTH_FAILED 400 invalid_client'],
    ['mock-secret', 'GMAIL_OAUTH_FAILED 400'],
  ]) {
    request.mock.mockImplementation(async () => Response.json({ error, error_description: 'mock-secret' }, { status: 400 }));
    await check(expected);
  }
  for (const [status, reason, expected] of [
    [401, 'authError', 'GMAIL_AUTHORIZATION_FAILED 401 authError'],
    [403, 'insufficientPermissions', 'GMAIL_AUTHORIZATION_FAILED 403 insufficientPermissions'],
    [403, 'rateLimitExceeded', 'GMAIL_DELIVERY_FAILED 403 rateLimitExceeded'],
    [500, 'customer@example.org', 'GMAIL_DELIVERY_FAILED 500'],
  ]) {
    request.mock.mockImplementation(async url => url.startsWith('https://oauth2.')
      ? Response.json({ access_token: 'mock-access', scope })
      : Response.json({ error: { message: 'mock-secret', errors: [{ reason }] } }, { status }));
    await check(expected);
  }
});

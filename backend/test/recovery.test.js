import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHmac } from 'node:crypto';
import { once } from 'node:events';
import express from 'express';
import bcrypt from 'bcryptjs';
import svg from 'svg-captcha';
import swagger from 'swagger-jsdoc';
import { generateCaptcha } from '../src/services/captchaService.js';
import { createRecoveryRouter } from '../src/routes/recoveryRoutes.js';
import { issueCode, resetPassword } from '../src/services/recoveryService.js';

const email = 'cliente@example.invalid';
const password = 'Synthetic!Password42';
const secret = randomBytes(32).toString('hex');

function fixture() {
  const row = {
    id: 3, email, isActive: true, resetTokenHash: null, resetTokenExpires: null,
    resetAttempts: 0, failedAttempts: 3, lockedUntil: new Date(Date.now() + 60000),
  };
  const mailbox = [];
  // Snapshot reads and evaluate conditional writes atomically on the latest row.
  function matches(where) {
    return Object.entries(where).every(([key, value]) => {
      if (key === 'OR') return value.some(matches);
      if (value?.lt !== undefined) return row[key] < value.lt;
      if (value?.lte) return row[key] != null && row[key] <= value.lte;
      if (value?.gt) return row[key] > value.gt;
      return row[key] === value;
    });
  }
  const deps = {
    getSecret: () => secret,
    sendEmail: async (to, code) => mailbox.push({ to, code }),
    users: {
      async findUnique({ where, select }) {
        if (!matches(where)) return null;
        return Object.fromEntries(Object.keys(select).map(k => [k, row[k]]));
      },
      async updateMany({ where, data }) {
        if (!matches(where)) return { count: 0 };
        for (const [k, v] of Object.entries(data)) {
          row[k] = v?.increment ? row[k] + v.increment : v;
        }
        return { count: 1 };
      },
    },
  };
  return { row, mailbox, deps, issue: () => issueCode(deps, email, secret),
    reset: code => resetPassword(deps, email, code, password, secret) };
}

const wrong = code => code === '000000' ? '111111' : '000000';

test('issuance, per-account cooldown, six digits and user-bound HMAC', async () => {
  const { issue, row, mailbox, reset } = fixture();
  row.resetAttempts = 4;
  const start = Date.now();
  await Promise.all([issue(), issue(), issue()]);
  assert.equal(mailbox.length, 1);
  const { code } = mailbox[0];
  assert.ok(/^\d{6}$/.test(code));
  assert.equal(row.resetAttempts, 0);
  assert.ok(+row.resetTokenExpires >= start + 600000 && +row.resetTokenExpires <= Date.now() + 600000);
  const [nonce, hash] = row.resetTokenHash.split(':');
  assert.ok(hash === createHmac('sha256', secret).update(`reset:3:${nonce}:${code}`).digest('hex'));
  row.id++;
  assert.equal(await reset(code), false);
});

test('expiration and replacement', async () => {
  const { issue, row, mailbox, reset } = fixture();
  await issue();
  row.resetTokenExpires = new Date(Date.now() - 1);
  assert.equal(await reset(mailbox[0].code), false);
  await issue();
  assert.equal(mailbox.length, 2);
});

test('parallel incorrect attempts stop at five and invalidate the code', async () => {
  const { issue, row, mailbox, reset } = fixture();
  await issue();
  const code = mailbox[0].code;
  const results = await Promise.all(Array.from({ length: 12 }, () => reset(wrong(code))));
  assert.ok(results.every(value => value === false));
  assert.equal(row.resetAttempts, 5);
  assert.equal(await reset(code), false);
  assert.equal(row.failedAttempts, 3);
});

test('parallel valid requests have exactly one winner', async () => {
  const { issue, mailbox, reset } = fixture();
  await issue();
  const code = mailbox[0].code;
  assert.equal((await Promise.all([reset(code), reset(code)])).filter(Boolean).length, 1);
  assert.equal(await reset(code), false);
});

test('fifth failed attempt during bcrypt prevents a stale write', async () => {
  const { issue, mailbox, reset, row } = fixture();
  await issue();
  row.resetAttempts = 4;
  const code = mailbox[0].code;
  const pending = reset(code);
  await reset(wrong(code));
  assert.equal(await pending, false);
  assert.equal(row.resetAttempts, 5);
});

test('isolated HTTP recovery flow', async t => {
  const { deps, row, mailbox } = fixture();
  const app = express();
  app.use(express.json());
  app.use('/api/auth', createRecoveryRouter(deps));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const create = svg.create;
  let captchaAnswer;
  t.mock.method(svg, 'create', options => {
    const result = create(options);
    captchaAnswer = result.text;
    return result;
  });
  let forgotCount = 0, resetCount = 0;
  async function post(path, fields, expected, captcha = true) {
    if (path === 'forgot') forgotCount++;
    else resetCount++;
    const challenge = captcha ? { captchaId: generateCaptcha().captchaId, captchaAnswer } : {};
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/auth/${path}-password`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, ...challenge, ...fields }),
    });
    assert.equal(response.status, expected);
    const body = await response.json();
    await new Promise(resolve => setImmediate(resolve));
    return body;
  }
  await t.test('invalid email, missing and incorrect CAPTCHA', async () => {
    await post('forgot', { email: 'bad' }, 400);
    await post('reset', { email: 'group:cliente@example.invalid' }, 400);
    await post('reset', { email: 'cliente@bad..invalid' }, 400);
    for (const fields of [{}, { captchaAnswer: 'incorrect' }]) {
      const result = await post('reset', fields, 400, !!fields.captchaAnswer);
      assert.match(result.message, /CAPTCHA/);
    }
    assert.equal(mailbox.length, 0);
  });
  await t.test('unknown, inactive and active accounts receive identical responses', async () => {
    const response = await post('forgot', { email: 'missing@example.invalid' }, 202);
    row.isActive = false;
    assert.deepEqual(await post('forgot', {}, 202), response);
    assert.equal(mailbox.length, 0);
    row.isActive = true;
    assert.deepEqual(await post('forgot', { email: ' CLIENTE@example.invalid ' }, 202), response);
    assert.equal(mailbox.length, 1);
    assert.equal(mailbox[0].to, email);
    assert.deepEqual(Object.keys(response), ['message']);
    assert.ok(!/\d{6}/.test(response.message));
  });
  await t.test('password policy, invalid credentials, bcrypt reset, lockout and reuse', async () => {
    const { code } = mailbox[0];
    for (const newPassword of ['aaaaaaaaaaaa', 'Short1!', 'Á'.repeat(37)]) {
      await post('reset', { code, newPassword }, 400);
    }
    assert.equal(row.resetAttempts, 0);
    const fields = { code, newPassword: password };
    const invalid = await post('reset', { ...fields, code: wrong(code) }, 400);
    assert.equal(row.resetAttempts, 1);
    assert.deepEqual(await post('reset', { ...fields, email: 'missing@example.invalid' }, 400), invalid);
    await post('reset', fields, 200);
    assert.equal(bcrypt.getRounds(row.passwordHash), 12);
    assert.ok(await bcrypt.compare(password, row.passwordHash));
    assert.equal(row.failedAttempts, 0);
    assert.equal(row.lockedUntil, null);
    assert.equal(row.resetAttempts, 0);
    assert.equal(row.resetTokenHash, null);
    assert.equal(row.resetTokenExpires, null);
    assert.deepEqual(await post('reset', fields, 400), invalid);
  });
  await t.test('SMTP failure is sanitized and invalidates the issued code', async sub => {
    const log = sub.mock.method(console, 'error', () => {});
    deps.sendEmail = async () => { throw Error('synthetic failure'); };
    const result = await post('forgot', {}, 202);
    assert.equal(row.resetTokenHash, null);
    assert.ok(row.resetTokenExpires);
    assert.equal(log.mock.callCount(), 1);
    assert.ok(log.mock.calls[0].arguments.join(' ') === 'No se pudo enviar el correo de recuperación.');
    assert.ok(!result.message.includes('failure'));
  });
  await t.test('missing secret fails closed', async () => {
    deps.getSecret = () => undefined;
    await post('reset', {}, 503);
    deps.getSecret = () => secret;
  });
  await t.test('independent IP limits before CAPTCHA', async () => {
    assert.equal(forgotCount, 5);
    await post('forgot', {}, 429, false);
    while (resetCount < 15) await post('reset', {}, 400, false);
    await post('reset', {}, 429, false);
  });
});

test('Swagger parses with both recovery schemas', () => {
  const spec = swagger({ failOnErrors: true, definition: { openapi: '3.0.3',
    info: { title: 'Test', version: '1' } }, apis: ['./src/routes/*.js'] });
  for (const path of ['forgot', 'reset']) {
    const op = spec.paths['/api/auth/' + path + '-password'].post;
    const schema = op.requestBody.content['application/json'].schema;
    const fields = ['email', 'captchaId', 'captchaAnswer'];
    if (path === 'reset') fields.push('code', 'newPassword');
    for (const key of fields) assert.ok(schema.required.includes(key) && schema.properties[key]);
    for (const status of [400, 429, 503, path === 'reset' ? 200 : 202]) assert.ok(op.responses[status]);
  }
});

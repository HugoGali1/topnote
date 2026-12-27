/* Enlaces de verificación y de restablecimiento. */
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { after, before, test } from 'node:test';
import { connectDb, startApp, uniqueEmail } from './lib/app.mjs';

let app;
let db;
before(async () => { app = await startApp(); db = await connectDb(); });
after(async () => { await db?.end(); await app?.stop(); });

/** Adelanta la caducidad de los códigos vivos de una cuenta. */
const age = (userId, interval) => db.query(
  'UPDATE auth_tokens SET expires_at = expires_at - $2::interval WHERE user_id = $1 AND used_at IS NULL',
  [userId, interval],
);
const verify = (token) => app.browser().post('/auth/verify-email', { token });
const reset = (token, password = 'clave-nueva-1') => app.browser().post('/auth/reset-password', { token, password });
const forgot = (email) => app.browser().post('/auth/forgot-password', { email });

async function newAccount() {
  const browser = app.browser();
  const account = await browser.signup();
  return { browser, ...account, token: await app.code(account.email, 'verify_token') };
}

test('RF-55: sin correo configurado, los enlaces salen por el registro y no se envía nada', async () => {
  let connections = 0;
  const trap = createServer((s) => { connections += 1; s.destroy(); });
  await new Promise((ok) => trap.listen(0, '127.0.0.1', ok));
  // Hay un SMTP al alcance, pero no MAIL_DRIVER.
  const plain = await startApp({ SMTP_HOST: '127.0.0.1', SMTP_PORT: String(trap.address().port) });
  try {
    const account = await plain.browser().signup();
    await plain.code(account.email, 'verify_token');
    await plain.browser().post('/auth/forgot-password', { email: account.email });
    await plain.code(account.email, 'reset_token');
    assert.match(plain.links(account.email, 'reset_token')[0], /^http:\/\/localhost:8000\/topnote\/\?reset_token=/);
    assert.match(plain.links(account.email, 'verify_token')[0], /^http:\/\/localhost:8000\/topnote\/\?verify_token=/);
    assert.match(plain.logs(), /los emails NO se envían/);
    assert.equal(connections, 0);
  } finally {
    await plain.stop();
    trap.close();
  }
});

test('RF-34: el enlace vigente confirma el email, una sola vez', async () => {
  const account = await newAccount();
  const res = await verify(account.token);
  assert.equal(res.status, 200);
  assert.equal(res.body.emailVerified, true);
  assert.equal((await account.browser.get('/auth/me')).body.emailVerified, true);
  assert.equal((await verify(account.token)).status, 400);
});

test('RF-35: reenviar la verificación invalida el enlace anterior', async () => {
  const account = await newAccount();
  const res = await app.browser().post('/auth/resend-verification', { email: account.email });
  assert.equal(res.status, 204);
  const next = await app.code(account.email, 'verify_token', 2);
  assert.notEqual(next, account.token);
  assert.equal((await verify(account.token)).status, 400);
  assert.equal((await verify(next)).status, 200);
});

test('RF-44: pedir el restablecimiento responde igual exista o no el email', async () => {
  const account = await newAccount();
  const known = await forgot(account.email);
  const missing = uniqueEmail('nadie');
  const unknown = await forgot(missing);
  assert.equal(known.status, 204);
  assert.deepEqual({ status: unknown.status, body: unknown.body }, { status: known.status, body: known.body });
  await app.code(account.email, 'reset_token');
  assert.deepEqual(app.links(missing, 'reset_token'), []);
});

test('RF-45: la contraseña nueva cierra todas las sesiones', async () => {
  const account = await newAccount();
  const second = app.browser();
  await second.login(account.email);
  await forgot(account.email);
  const res = await reset(await app.code(account.email, 'reset_token'));
  assert.equal(res.status, 204);

  for (const browser of [account.browser, second]) {
    assert.equal((await browser.clone().get('/auth/me')).status, 401);
    assert.equal((await browser.clone().post('/auth/refresh')).status, 401);
  }
  assert.equal((await app.browser().login(account.email)).status, 401);
  assert.equal((await app.browser().login(account.email, 'clave-nueva-1')).status, 200);
});

test('RF-46: se rechaza el enlace de verificación usado, sustituido o caducado a las 24 h', async () => {
  const late = await newAccount();
  await age(late.id, '24 hours 1 minute');
  const res = await verify(late.token);
  assert.equal(res.status, 400);
  assert.match(res.body.message, /no válido o caducado/);

  const inTime = await newAccount();
  await age(inTime.id, '23 hours 59 minutes');
  assert.equal((await verify(inTime.token)).status, 200);
});

test('RF-46: se rechaza el enlace de restablecimiento usado, sustituido o caducado a la hora', async () => {
  const account = await newAccount();
  await forgot(account.email);
  const first = await app.code(account.email, 'reset_token');
  await forgot(account.email);
  const second = await app.code(account.email, 'reset_token', 2);
  const replaced = await reset(first);
  assert.equal(replaced.status, 400);
  assert.match(replaced.body.message, /no válido, usado o caducado/);

  await age(account.id, '59 minutes');
  assert.equal((await reset(second)).status, 204);
  assert.equal((await reset(second, 'otra-mas-1')).status, 400);

  await forgot(account.email);
  const third = await app.code(account.email, 'reset_token', 3);
  await age(account.id, '1 hour 1 minute');
  assert.equal((await reset(third)).status, 400);
  // Un código de un tipo no sirve para el otro.
  assert.equal((await reset(account.token)).status, 400);
});

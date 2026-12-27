/* Alta, acceso, bloqueo, cookies y lo que queda guardado. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { connectDb, PASSWORD, startApp, uniqueEmail } from './lib/app.mjs';

let app;
let db;
before(async () => { app = await startApp(); db = await connectDb(); });
after(async () => { await db?.end(); await app?.stop(); });

test('RF-32: el registro crea la cuenta con la sesión iniciada y el email sin confirmar', async () => {
  const browser = app.browser();
  const email = uniqueEmail('alta');
  const res = await browser.post('/auth/signup', { name: ' Ana ', email: email.toUpperCase(), password: PASSWORD });
  assert.equal(res.status, 201);
  assert.equal(res.body.user.email, email);
  assert.equal(res.body.user.name, 'Ana');
  assert.equal(res.body.user.emailVerified, false);
  assert.equal(res.body.accessToken, undefined);

  const me = await browser.get('/auth/me');
  assert.equal(me.status, 200);
  assert.equal(me.body.id, res.body.user.id);
});

test('las cookies de sesión son httpOnly y todas llevan SameSite', async () => {
  const browser = app.browser();
  await browser.signup();
  const flags = (name) => browser.jar.get(name).attributes.map((a) => a.toLowerCase());
  for (const name of ['tn_at', 'tn_rt', 'tn_csrf']) assert.ok(flags(name).includes('samesite=lax'), name);
  assert.ok(flags('tn_at').includes('httponly'));
  assert.ok(flags('tn_rt').includes('httponly'));
  assert.ok(!flags('tn_csrf').includes('httponly'), 'la aplicación tiene que poder leer tn_csrf');
  assert.equal(browser.jar.get('tn_rt').path, '/api/auth');
});

test('RF-33: un email con cuenta no se puede volver a registrar', async () => {
  const account = await app.browser().signup();
  const again = app.browser();
  const res = await again.post('/auth/signup', {
    name: 'Otra', email: account.email.toUpperCase(), password: 'otra-clave',
  });
  assert.equal(res.status, 409);
  assert.match(res.body.message, /Ya existe una cuenta/);
  assert.equal(again.cookie('tn_at'), undefined);
  const rows = await db.query('SELECT 1 FROM users WHERE email = $1', [account.email]);
  assert.equal(rows.rowCount, 1);
});

test('RF-37: el fallo de acceso es igual exista o no el email', async () => {
  const account = await app.browser().signup();
  const wrong = await app.browser().login(account.email, 'no-es-la-clave');
  const unknown = await app.browser().login(uniqueEmail('nadie'), 'no-es-la-clave');
  assert.equal(wrong.status, 401);
  assert.deepEqual({ status: unknown.status, body: unknown.body }, { status: wrong.status, body: wrong.body });
});

test('RF-38: cinco fallos bloquean el email, también desde otra IP y con la clave buena', async () => {
  const account = await app.browser().signup();
  for (let i = 0; i < 5; i++) {
    assert.equal((await app.browser().login(account.email, 'mal-mal-mal')).status, 401, `fallo ${i + 1}`);
  }
  const locked = await app.browser().login(account.email);
  assert.equal(locked.status, 403);
  assert.match(locked.body.message, /Demasiados intentos/);
  // El bloqueo es de ese email, no de los demás.
  const other = await app.browser().signup();
  assert.equal((await app.browser().login(other.email)).status, 200);
});

test('las contraseñas, los códigos y las credenciales no se guardan en claro', async () => {
  const browser = app.browser();
  const password = 'frase-unica-que-no-debe-aparecer';
  const account = await browser.signup({ password });
  const verify = await app.code(account.email, 'verify_token');
  await app.browser().post('/auth/forgot-password', { email: account.email });
  const reset = await app.code(account.email, 'reset_token');

  const user = await db.query('SELECT password_hash FROM users WHERE id = $1', [account.id]);
  assert.match(user.rows[0].password_hash, /^\$2b\$12\$/);

  const tables = await db.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'");
  for (const { table_name: table } of tables.rows) {
    const dump = JSON.stringify((await db.query(`SELECT t::text FROM "${table}" t`)).rows);
    for (const secret of [password, verify, reset, browser.cookie('tn_rt'), browser.cookie('tn_at')]) {
      assert.ok(secret.length > 10);
      assert.ok(!dump.includes(secret), `un secreto en claro en ${table}`);
    }
  }
});

test('RF-31: el .env.example arranca sobre una base vacía y usa el puerto que busca la aplicación', async () => {
  const example = Object.fromEntries(readFileSync(new URL('../.env.example', import.meta.url), 'utf8')
    .split('\n').filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
  const source = readFileSync(new URL('../../src/app.jsx', import.meta.url), 'utf8');
  assert.equal(example.PORT, source.match(/http:\/\/localhost:(\d+)\/api/)[1]);
  // La aplicación vive en /topnote: en la raíz no está y el enlace no llegaría.
  assert.equal(new URL(example.APP_URL).pathname, '/topnote');
  assert.match(example.DATABASE_URL, /@127\.0\.0\.1:54329\/topnote_dev$/);

  const { DATABASE_URL, PORT, ...rest } = example;
  const sample = await startApp(rest);
  try {
    await sample.browser().signup();
  } finally {
    await sample.stop();
  }
});

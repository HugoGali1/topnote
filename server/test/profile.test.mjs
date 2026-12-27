/* Cambios de perfil y borrado de la cuenta. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { connectDb, PASSWORD, startApp, uniqueEmail } from './lib/app.mjs';

let app;
let db;
before(async () => { app = await startApp(); db = await connectDb(); });
after(async () => { await db?.end(); await app?.stop(); });

test('RF-48: nombre y género se guardan', async () => {
  const browser = app.browser();
  await browser.signup();
  assert.equal((await browser.patch('/auth/me', { name: 'Nombre Nuevo', gender: 'femenino' })).status, 200);
  const me = (await browser.get('/auth/me')).body;
  assert.equal(me.name, 'Nombre Nuevo');
  assert.equal(me.gender, 'femenino');
  await browser.patch('/auth/me', { gender: null });
  assert.equal((await browser.get('/auth/me')).body.gender, null);
});

test('RF-48: el email nuevo se guarda, queda sin confirmar y recibe su enlace', async () => {
  const browser = app.browser();
  const account = await browser.signup();
  await app.browser().post('/auth/verify-email', { token: await app.code(account.email, 'verify_token') });
  const email = uniqueEmail('nuevo');
  const res = await browser.patch('/auth/me', { email, currentPassword: PASSWORD });
  assert.equal(res.status, 200);
  assert.equal(res.body.email, email);
  assert.equal(res.body.emailVerified, false);
  await app.code(email, 'verify_token');
  assert.equal((await app.browser().login(email)).status, 200);
  assert.equal((await app.browser().login(account.email)).status, 401);
});

test('RF-48: la contraseña nueva se guarda, sin echar a quien la cambia', async () => {
  const browser = app.browser();
  const account = await browser.signup();
  const other = app.browser();
  await other.login(account.email);

  const res = await browser.patch('/auth/me', { currentPassword: PASSWORD, newPassword: 'clave-nueva-2' });
  assert.equal(res.status, 200);
  assert.equal((await browser.get('/auth/me')).status, 200);
  assert.equal((await browser.post('/auth/refresh')).status, 200);
  assert.equal((await other.get('/auth/me')).status, 401);
  assert.equal((await other.post('/auth/refresh')).status, 401);
  assert.equal((await app.browser().login(account.email)).status, 401);
  assert.equal((await app.browser().login(account.email, 'clave-nueva-2')).status, 200);
});

test('RF-49: sin la contraseña actual correcta no cambian el email ni la contraseña', async () => {
  const browser = app.browser();
  const account = await browser.signup();
  const taken = await app.browser().signup();
  const email = uniqueEmail('nuevo');

  for (const [patch, status] of [
    [{ email }, 400],
    [{ email, currentPassword: 'no-es' }, 401],
    [{ newPassword: 'clave-nueva-3' }, 400],
    [{ newPassword: 'clave-nueva-3', currentPassword: 'no-es' }, 401],
    [{ email: taken.email, currentPassword: PASSWORD }, 409],
  ]) {
    assert.equal((await browser.patch('/auth/me', patch)).status, status, JSON.stringify(patch));
  }
  assert.equal((await browser.get('/auth/me')).body.email, account.email);
  assert.equal((await app.browser().login(account.email)).status, 200);
});

/** Filas de un usuario en cada tabla que tenga user_id, además de users. */
async function rowsOf(userId) {
  const tables = await db.query(
    "SELECT table_name FROM information_schema.columns WHERE table_schema = 'public' AND column_name = 'user_id'",
  );
  const counts = { users: (await db.query('SELECT 1 FROM users WHERE id = $1', [userId])).rowCount };
  for (const { table_name: table } of tables.rows) {
    counts[table] = (await db.query(`SELECT 1 FROM "${table}" WHERE user_id = $1`, [userId])).rowCount;
  }
  return counts;
}

test('RF-50: borrar la cuenta no deja ninguna fila suya, y solo suya', async () => {
  const browser = app.browser();
  const account = await browser.signup();
  const neighbour = app.browser();
  const other = await neighbour.signup();
  for (const b of [browser, neighbour]) {
    await b.post('/favorites', { perfumeId: 'uno' });
    await b.post('/history', { query: 'algo' });
  }
  await app.browser().post('/auth/forgot-password', { email: account.email });
  await app.code(account.email, 'reset_token');

  const before_ = await rowsOf(account.id);
  assert.deepEqual(Object.keys(before_).sort(), ['auth_tokens', 'favorites', 'history', 'refresh_tokens', 'users']);
  assert.ok(Object.values(before_).every((n) => n > 0), JSON.stringify(before_));
  const neighbourRows = await rowsOf(other.id);

  assert.equal((await browser.delete('/auth/account', { password: 'no-es' })).status, 401);
  assert.deepEqual(await rowsOf(account.id), before_);

  const access = browser.clone();
  assert.equal((await browser.delete('/auth/account', { password: PASSWORD })).status, 204);
  assert.ok(Object.values(await rowsOf(account.id)).every((n) => n === 0));
  assert.deepEqual(await rowsOf(other.id), neighbourRows);
  assert.equal((await access.get('/auth/me')).status, 401);
});

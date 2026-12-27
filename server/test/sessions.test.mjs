/* Renovación, reutilización, CSRF y cierre de sesiones. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { startApp } from './lib/app.mjs';

let app;
before(async () => { app = await startApp(); });
after(() => app?.stop());

test('RF-39: con el acceso caducado, la sesión se renueva sin contraseña', async () => {
  const short = await startApp({ ACCESS_TOKEN_TTL: '2s' });
  try {
    const browser = short.browser();
    const account = await browser.signup();
    const [access, refresh] = [browser.cookie('tn_at'), browser.cookie('tn_rt')];
    assert.equal((await browser.get('/auth/me')).status, 200);
    await sleep(3000);
    assert.equal((await browser.get('/auth/me')).status, 401);

    const res = await browser.post('/auth/refresh');
    assert.equal(res.status, 200);
    assert.equal(res.body.user.id, account.id);
    assert.notEqual(browser.cookie('tn_at'), access);
    assert.notEqual(browser.cookie('tn_rt'), refresh);
    assert.equal((await browser.get('/auth/me')).status, 200);
  } finally {
    await short.stop();
  }
});

test('RF-40: reutilizar una credencial de renovación ya usada revoca la sesión', async () => {
  const browser = app.browser();
  const account = await browser.signup();
  const other = app.browser();
  assert.equal((await other.login(account.email)).status, 200);

  const thief = browser.clone();
  assert.equal((await browser.post('/auth/refresh')).status, 200);
  const reused = await thief.post('/auth/refresh');
  assert.equal(reused.status, 401);
  assert.match(reused.body.message, /Sesión invalidada/);
  assert.equal(thief.cookie('tn_rt'), undefined);
  // La credencial nueva de la misma sesión tampoco vale ya.
  assert.equal((await browser.post('/auth/refresh')).status, 401);
  // La sesión de otro navegador sigue.
  assert.equal((await other.post('/auth/refresh')).status, 200);
});

test('RF-41: sin la protección CSRF no se cambia nada', async () => {
  const browser = app.browser();
  const account = await browser.signup();
  await browser.post('/favorites', { perfumeId: 'uno' });
  await browser.post('/history', { query: 'algo fresco' });

  const writes = [
    ['POST', '/favorites', { perfumeId: 'dos' }],
    ['POST', '/favorites/bulk', { perfumeIds: ['dos'] }],
    ['DELETE', '/favorites/uno'],
    ['POST', '/history', { query: 'otra' }],
    ['POST', '/history/bulk', { entries: [{ query: 'otra' }] }],
    ['DELETE', '/history'],
    ['PATCH', '/auth/me', { name: 'Cambiado' }],
    ['DELETE', '/auth/account', { password: account.password }],
    ['POST', '/auth/refresh'],
    ['POST', '/auth/logout'],
    ['POST', '/auth/logout-all'],
  ];
  for (const csrf of [false, 'valor-inventado']) {
    for (const [method, path, body] of writes) {
      const res = await browser.request(method, path, body, { csrf });
      assert.equal(res.status, 403, `${method} ${path} (${csrf})`);
    }
  }

  assert.equal((await browser.get('/auth/me')).body.name, account.name);
  assert.deepEqual((await browser.get('/favorites')).body.ids, ['uno']);
  assert.deepEqual((await browser.get('/history')).body.entries.map((e) => e.query), ['algo fresco']);
  assert.equal((await browser.post('/auth/refresh')).status, 200);
});

test('RF-42: cerrar sesión revoca la de ese navegador y no las demás', async () => {
  const browser = app.browser();
  const account = await browser.signup();
  const other = app.browser();
  await other.login(account.email);
  const stolen = browser.clone();

  assert.equal((await browser.post('/auth/logout')).status, 204);
  assert.deepEqual([...browser.jar.keys()], []);
  assert.equal((await browser.get('/auth/me')).status, 401);
  assert.equal((await stolen.post('/auth/refresh')).status, 401);
  assert.equal((await other.get('/auth/me')).status, 200);
  assert.equal((await other.post('/auth/refresh')).status, 200);
});

test('RF-43: cerrar todas las sesiones deja sin acceso a todos los navegadores', async () => {
  const first = app.browser();
  const account = await first.signup();
  const second = app.browser();
  await second.login(account.email);
  assert.equal((await second.get('/auth/sessions')).body.length, 2);

  assert.equal((await first.clone().post('/auth/logout-all')).status, 204);
  for (const browser of [first, second]) {
    assert.equal((await browser.clone().get('/auth/me')).status, 401);
    assert.equal((await browser.clone().post('/auth/refresh')).status, 401);
  }
});

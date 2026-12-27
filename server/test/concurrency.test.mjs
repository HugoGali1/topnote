/*
 * Peticiones simultáneas. El orden se fuerza reteniendo un bloqueo en la base
 * hasta que las peticiones están esperando: ninguna prueba depende de quién
 * llegue antes.
 */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { connectDb, PASSWORD, startApp, uniqueEmail } from './lib/app.mjs';
import { gates } from './lib/gate.mjs';

let app;
let db;
let gate;
before(async () => {
  app = await startApp();
  db = await connectDb();
  gate = gates(db);
});
after(async () => { await db?.end(); await app?.stop(); });

const rows = async (sql, params) => (await db.query(sql, params)).rows;
const liveSessions = async (userId) => (await rows(
  'SELECT count(*)::int AS n FROM refresh_tokens WHERE user_id = $1 AND revoked_at IS NULL', [userId],
))[0].n;
const statuses = (responses) => responses.map((r) => r.status).sort();

async function newAccount() {
  const browser = app.browser();
  const account = await browser.signup();
  return { browser, ...account };
}

/** Ese navegador ya no puede leer ni renovar. */
async function assertOut(browser) {
  assert.equal((await browser.get('/auth/me')).status, 401, 'el acceso sigue valiendo');
  assert.equal((await browser.post('/auth/refresh')).status, 401, 'la sesión se puede renovar');
}

for (const tabs of [2, 4]) {
  test(`RF-60/RF-40: ${tabs} renovaciones a la vez dejan una sola sesión, y abierta`, async () => {
    const account = await newAccount();
    const copies = Array.from({ length: tabs }, () => account.browser.clone());
    const responses = await gate.rowLock(
      'SELECT 1 FROM refresh_tokens WHERE user_id = $1 FOR UPDATE', [account.id],
      () => copies.map((b) => b.post('/auth/refresh')), tabs,
    );
    assert.deepEqual(statuses(responses), [200, ...Array(tabs - 1).fill(409)]);
    assert.equal(await liveSessions(account.id), 1);

    const winner = copies[responses.findIndex((r) => r.status === 200)];
    // La que llega tarde no borra las cookies que acaba de dejar la otra.
    for (const r of responses.filter((x) => x.status === 409)) assert.deepEqual(r.setCookie, []);
    assert.equal((await winner.post('/auth/refresh')).status, 200);
    assert.equal(await liveSessions(account.id), 1);
  });
}

test('RF-40: después de una renovación simultánea, reutilizar la credencial vieja revoca', async () => {
  const account = await newAccount();
  const thief = account.browser.clone();
  const tab = account.browser.clone();
  await gate.rowLock(
    'SELECT 1 FROM refresh_tokens WHERE user_id = $1 FOR UPDATE', [account.id],
    () => [account.browser.post('/auth/refresh'), tab.post('/auth/refresh')], 2,
  );
  assert.equal((await thief.post('/auth/refresh')).status, 401);
  assert.equal(await liveSessions(account.id), 0);
});

const closers = {
  'cerrar todas': (account) => account.browser.clone().post('/auth/logout-all'),
  'cerrar esta sesión': (account) => account.browser.clone().post('/auth/logout'),
  'restablecer la contraseña': async (account) => {
    await app.browser().post('/auth/forgot-password', { email: account.email });
    const token = await app.code(account.email, 'reset_token');
    return () => app.browser().post('/auth/reset-password', { token, password: 'clave-nueva-1' });
  },
};

for (const [name, close] of Object.entries(closers)) {
  test(`RF-43/RF-45: una renovación a la vez que «${name}» no sobrevive`, async () => {
    const account = await newAccount();
    const prepared = name === 'restablecer la contraseña' ? await close(account) : () => close(account);
    const renewing = account.browser.clone();
    const [renewed, closed] = await gate.overlap(
      'refresh_tokens', 'INSERT', account.id,
      () => renewing.post('/auth/refresh'), prepared,
    );
    assert.equal(renewed.status, 200);
    assert.equal(closed.status, 204);
    assert.equal(await liveSessions(account.id), 0);
    if (name === 'cerrar esta sesión') {
      // Cerrar una sola no revoca su acceso ya emitido; basta que no se renueve.
      assert.equal((await renewing.post('/auth/refresh')).status, 401);
    } else {
      await assertOut(renewing);
    }
  });
}

test('RF-45: una renovación a la vez que el cambio de contraseña no sobrevive', async () => {
  const account = await newAccount();
  const other = app.browser();
  assert.equal((await other.login(account.email)).status, 200);
  const renewing = other.clone();
  const [renewed, changed] = await gate.overlap(
    'refresh_tokens', 'INSERT', account.id,
    () => renewing.post('/auth/refresh'),
    () => account.browser.patch('/auth/me', { newPassword: 'clave-nueva-1', currentPassword: PASSWORD }),
  );
  assert.equal(renewed.status, 200);
  assert.equal(changed.status, 200);
  assert.equal(await liveSessions(account.id), 1); // la que cambió la contraseña
  await assertOut(renewing);
});

test('RF-45: un inicio de sesión con la contraseña antigua no sobrevive al cambio', async () => {
  const account = await newAccount();
  const [response] = await gate.rowLock(
    'SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [account.id],
    () => [app.browser().login(account.email)], 1,
    () => db.query("UPDATE users SET password_hash = 'otra', token_version = token_version + 1 WHERE id = $1", [account.id]),
  );
  assert.equal(response.status, 401);
  assert.equal(await liveSessions(account.id), 1); // la del registro; ninguna nueva
});

test('RF-33: dos registros a la vez con el mismo email dan un alta y un aviso', async () => {
  const email = uniqueEmail();
  const body = { name: 'Persona de Prueba', email, password: PASSWORD };
  const responses = await gate.hold(
    'users', 'INSERT', ['email', email],
    () => [app.browser().post('/auth/signup', body), app.browser().post('/auth/signup', body)], 2,
  );
  assert.deepEqual(statuses(responses), [201, 409]);
  assert.match(responses.find((r) => r.status === 409).body.message, /Ya existe una cuenta/);
});

test('RF-33: dos cambios a la vez al mismo email dan uno y un aviso', async () => {
  const [a, b] = [await newAccount(), await newAccount()];
  const email = uniqueEmail();
  const responses = await gate.hold(
    'users', 'UPDATE', ['email', email],
    () => [a, b].map((x) => x.browser.patch('/auth/me', { email, currentPassword: PASSWORD })), 2,
  );
  assert.deepEqual(statuses(responses), [200, 409]);
});

test('RF-51: el mismo favorito dos veces a la vez se guarda una', async () => {
  for (const [path, body] of [['/favorites', { perfumeId: 'uno' }], ['/favorites/bulk', { perfumeIds: ['uno'] }]]) {
    const account = await newAccount();
    const responses = await gate.hold(
      'favorites', 'INSERT', ['user_id', account.id],
      () => [account.browser.post(path, body), account.browser.post(path, body)], 2,
    );
    assert.deepEqual(statuses(responses), [201, 201], path);
    assert.deepEqual((await account.browser.get('/favorites')).body.ids, ['uno']);
  }
});

test('RF-53: la misma consulta dos veces a la vez no se duplica', async () => {
  const account = await newAccount();
  const add = () => account.browser.post('/history', { query: 'algo fresco' });
  const responses = await gate.hold('history', 'INSERT', ['user_id', account.id], () => [add(), add()], 2);
  assert.deepEqual(statuses(responses), [201, 201]);
  assert.deepEqual((await account.browser.get('/history')).body.entries.map((e) => e.query), ['algo fresco']);
});

for (const [path, param, body, ok] of [
  ['/auth/verify-email', 'verify_token', {}, 200],
  ['/auth/reset-password', 'reset_token', { password: 'clave-nueva-1' }, 204],
]) {
  test(`RF-46: el código de ${path} usado cuatro veces a la vez sirve una`, async () => {
    const account = await newAccount();
    if (param === 'reset_token') await app.browser().post('/auth/forgot-password', { email: account.email });
    const token = await app.code(account.email, param);
    const responses = await gate.rowLock(
      'SELECT 1 FROM auth_tokens WHERE user_id = $1 FOR UPDATE', [account.id],
      () => Array.from({ length: 4 }, () => app.browser().post(path, { token, ...body })), 4,
    );
    assert.deepEqual(statuses(responses), [ok, 400, 400, 400]);
  });
}

test('RF-46: dos reenvíos a la vez dejan un solo enlace vivo', async () => {
  const account = await newAccount();
  const ask = () => app.browser().post('/auth/forgot-password', { email: account.email });
  await gate.overlap('auth_tokens', 'INSERT', account.id, ask, ask);
  const [{ n }] = await rows(
    "SELECT count(*)::int AS n FROM auth_tokens WHERE user_id = $1 AND purpose = 'reset_password' AND used_at IS NULL",
    [account.id],
  );
  assert.equal(n, 1);
});

test('RF-38: de 20 contraseñas malas a la vez solo se comprueban cinco', async () => {
  const account = await newAccount();
  const responses = await Promise.all(
    Array.from({ length: 20 }, () => app.browser().login(account.email, 'clave-mala-1')),
  );
  assert.deepEqual(statuses(responses), [...Array(5).fill(401), ...Array(15).fill(403)]);
  assert.equal((await app.browser().login(account.email)).status, 403);
});

test('RF-58/RF-59: una copia dirigida a otra cuenta se rechaza sin guardar nada', async () => {
  const [mine, other] = [await newAccount(), await newAccount()];
  const bulk = [['/favorites/bulk', { perfumeIds: ['uno'] }], ['/history/bulk', { entries: [{ query: 'algo' }] }]];
  for (const [path, body] of bulk) {
    assert.equal((await mine.browser.post(path, { ...body, accountId: other.id })).status, 409, path);
    assert.equal((await mine.browser.post(path, { ...body, accountId: mine.id })).status, 201, path);
  }
  assert.deepEqual((await other.browser.get('/favorites')).body.ids, []);
  assert.deepEqual((await other.browser.get('/history')).body.entries, []);
});

test('RF-53/RF-59: una escritura dirigida a otra cuenta se rechaza sin tocar nada', async () => {
  const [mine, other] = [await newAccount(), await newAccount()];
  assert.equal((await mine.browser.post('/favorites', { perfumeId: 'mio' })).status, 201);
  const wrong = [
    () => mine.browser.post('/favorites', { perfumeId: 'ajeno', accountId: other.id }),
    () => mine.browser.delete(`/favorites/mio?accountId=${other.id}`),
    () => mine.browser.post('/history', { query: 'ajena', accountId: other.id }),
  ];
  for (const send of wrong) assert.equal((await send()).status, 409);
  assert.deepEqual((await mine.browser.get('/favorites')).body.ids, ['mio']);
  assert.deepEqual((await mine.browser.get('/history')).body.entries, []);
  assert.equal((await mine.browser.post('/history', { query: 'mia', accountId: mine.id })).status, 201);
  assert.equal((await mine.browser.delete(`/favorites/mio?accountId=${mine.id}`)).status, 204);
});

test('RF-53: añadir al historial mientras se vacía no da error', async () => {
  const account = await newAccount();
  for (let round = 0; round < 40; round++) {
    const responses = await Promise.all(Array.from({ length: 6 }, (_, i) => (i % 2
      ? account.browser.delete('/history')
      : account.browser.post('/history', { query: 'la misma' }))));
    assert.deepEqual(statuses(responses), [201, 201, 201, 204, 204, 204]);
  }
});

test('RF-51: dos copias de favoritos en distinto orden no se interbloquean', async () => {
  const account = await newAccount();
  const ids = ['a', 'm', 'z'];
  const send = (perfumeIds) => account.browser.post('/favorites/bulk', { perfumeIds });
  const responses = await gate.rowLock(
    "INSERT INTO favorites (user_id, perfume_id) VALUES ($1, 'm')", [account.id],
    () => [send(ids), send([...ids].reverse())], 2,
  );
  assert.deepEqual(statuses(responses), [201, 201]);
  assert.deepEqual((await account.browser.get('/favorites')).body.ids.sort(), ids);
});

const writes = {
  '/favorites': { perfumeId: 'uno' },
  '/favorites/bulk': { perfumeIds: ['uno'] },
  '/history': { query: 'algo' },
  '/history/bulk': { entries: [{ query: 'algo' }] },
};
const leftovers = (userId) => rows(
  `SELECT (SELECT count(*) FROM favorites WHERE user_id = $1)::int
        + (SELECT count(*) FROM history WHERE user_id = $1)::int AS n`, [userId],
).then((r) => r[0].n);

for (const [path, body] of Object.entries(writes)) {
  const table = path.split('/')[1];
  test(`RF-50: ${path} a la vez que el borrado de la cuenta no deja nada`, async () => {
    const account = await newAccount();
    const [written, deleted] = await gate.overlap(
      table, 'INSERT', account.id,
      () => account.browser.post(path, body),
      () => account.browser.clone().delete('/auth/account', { password: PASSWORD }),
    );
    assert.deepEqual([written.status, deleted.status], [201, 204]);
    assert.equal(await leftovers(account.id), 0);
  });

  test(`RF-50: ${path} que llega cuando la cuenta se está borrando no escribe`, async () => {
    const account = await newAccount();
    const [written] = await gate.rowLock(
      'SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [account.id],
      () => [account.browser.post(path, body)], 1,
      () => db.query('DELETE FROM users WHERE id = $1', [account.id]),
    );
    assert.equal(written.status, 401);
    assert.equal(await leftovers(account.id), 0);
  });
}

test('RF-38: un acierto borra los fallos anteriores', async () => {
  const account = await newAccount();
  const attempt = async (password) => (await app.browser().login(account.email, password)).status;
  for (let round = 0; round < 2; round++) {
    for (let i = 0; i < 4; i++) assert.equal(await attempt('clave-mala-1'), 401);
    assert.equal(await attempt(PASSWORD), 200);
  }
});

test('RF-45: un cambio de perfil con la sesión revocada a mitad no se guarda', async () => {
  const account = await newAccount();
  const [response] = await gate.rowLock(
    'SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [account.id],
    () => [account.browser.patch('/auth/me', { name: 'Otro Nombre' })], 1,
    () => db.query('UPDATE users SET token_version = token_version + 1 WHERE id = $1', [account.id]),
  );
  assert.equal(response.status, 401);
  const [{ name }] = await rows('SELECT name FROM users WHERE id = $1', [account.id]);
  assert.equal(name, 'Persona de Prueba');
});

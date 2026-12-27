/* Favoritos e historial: guardado, sin duplicados y separados por cuenta. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startApp } from './lib/app.mjs';

let app;
before(async () => { app = await startApp(); });
after(() => app?.stop());

const queries = async (browser) => (await browser.get('/history')).body.entries.map((e) => e.query);
const favorites = async (browser) => (await browser.get('/favorites')).body.ids;

test('RF-53: la búsqueda entra en el historial sin duplicar la misma consulta', async () => {
  const browser = app.browser();
  await browser.signup();
  for (const query of ['algo fresco', 'para la oficina', 'algo fresco']) {
    assert.equal((await browser.post('/history', { query })).status, 201);
  }
  assert.deepEqual(await queries(browser), ['algo fresco', 'para la oficina']);
  await browser.post('/history/bulk', { entries: [{ query: 'para la oficina' }] });
  assert.deepEqual(await queries(browser), ['para la oficina', 'algo fresco']);
});

test('un favorito se guarda una vez y se ve desde otro navegador de la cuenta', async () => {
  const browser = app.browser();
  const account = await browser.signup();
  await browser.post('/favorites', { perfumeId: 'uno' });
  await browser.post('/favorites', { perfumeId: 'uno' });
  const second = app.browser();
  await second.login(account.email);
  assert.deepEqual(await favorites(second), ['uno']);
  assert.equal((await second.delete('/favorites/uno')).status, 204);
  assert.deepEqual(await favorites(browser), []);
});

test('un usuario no puede leer ni cambiar los favoritos o el historial de otro', async () => {
  const ana = app.browser();
  const anaAccount = await ana.signup();
  await ana.post('/favorites', { perfumeId: 'de-ana' });
  await ana.post('/history', { query: 'la de ana' });

  const eva = app.browser();
  await eva.signup();
  assert.deepEqual(await favorites(eva), []);
  assert.deepEqual(await queries(eva), []);

  // Colar el identificador de otra cuenta en el cuerpo se rechaza.
  for (const [path, body] of [
    ['/favorites', { perfumeId: 'x', userId: anaAccount.id }],
    ['/history', { query: 'x', userId: anaAccount.id }],
  ]) {
    assert.equal((await eva.post(path, body)).status, 400, path);
  }
  await eva.delete('/favorites/de-ana');
  await eva.delete('/history');
  await eva.post('/history', { query: 'la de ana' });
  assert.deepEqual(await favorites(ana), ['de-ana']);
  assert.deepEqual(await queries(ana), ['la de ana']);

  const anonymous = app.browser();
  for (const path of ['/favorites', '/history', '/auth/me', '/auth/sessions']) {
    assert.equal((await anonymous.get(path)).status, 401, path);
  }
});

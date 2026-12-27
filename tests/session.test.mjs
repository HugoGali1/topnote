// Lógica de cuentas del modo completo. Se ejecutan los dos bloques marcados de
// src/app.jsx tal como están, con un almacenamiento y un servidor de mentira.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const source = readFileSync(new URL('../src/app.jsx', import.meta.url), 'utf8');
const block = (name) => source.match(new RegExp(`/\\* >>> ${name}:[^\\n]*\\n([\\s\\S]*?)/\\* <<< ${name} \\*/`))[1];

const STORAGE_KEYS = { FAVORITES: 'topnote.favorites.v1', HISTORY: 'topnote.history.v1' };

/** `full()` deja el almacenamiento sin sitio para nada que no quepa en lo ya ocupado. */
function storage(initial = {}) {
  const map = new Map(Object.entries(initial).map(([k, v]) => [k, JSON.stringify(v)]));
  const size = () => [...map].reduce((n, [k, v]) => n + k.length + v.length, 0);
  let limit = Infinity;
  return {
    full: () => { limit = size(); },
    free: () => { limit = Infinity; },
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      const before = map.has(k) ? k.length + map.get(k).length : 0;
      if (size() - before + k.length + String(v).length > limit) throw new Error('QuotaExceededError');
      map.set(k, String(v));
    },
    removeItem: (k) => map.delete(k),
    read: (k) => (map.has(k) ? JSON.parse(map.get(k)) : null),
    keys: () => [...map.keys()].sort(),
  };
}

/** Las cookies del navegador; duran más que una recarga. */
function cookieJar() {
  const map = new Map();
  return {
    document: {
      set cookie(line) {
        const [pair] = line.split(';');
        const [name, value] = [pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1)];
        if (/max-age=0/.test(line)) map.delete(name); else map.set(name, value);
      },
    },
    readCookie: (name) => (map.has(name) ? decodeURIComponent(map.get(name)) : null),
    has: (name) => map.has(name),
  };
}

const EXPORTS = ['localOwner', 'ownsLocal', 'currentOwner', 'canStoreLists', 'localList', 'pendingOf',
  'dropPendingFavorite', 'forgetPending', 'claimGuest', 'dropClaim', 'endLocalSession',
  'beginLocalSession', 'mergeAccount', 'loadAccount'];
const jars = new WeakMap();

/** Cada llamada es una carga de la página: comparte almacenamiento y cookies. */
function local(localStorage) {
  if (!jars.has(localStorage)) jars.set(localStorage, cookieJar());
  const jar = jars.get(localStorage);
  const app = new Function('localStorage', 'STORAGE_KEYS', 'document', 'readCookie',
    `${block('cuenta-local')}\n  return { ${EXPORTS.join(', ')} };`)(
    localStorage, STORAGE_KEYS, jar.document, jar.readCookie);
  return { ...app, jar };
}

/** Servidor de una cuenta; `down` hace fallar las llamadas nombradas. */
function account({ favorites = [], history = [] } = {}) {
  const server = { favorites: [...favorites], history: [...history], down: new Set(), bulks: [] };
  const call = (name, work) => async (...args) => {
    if (server.down.has(name)) throw new Error(name);
    return work(...args);
  };
  server.api = {
    favoritesList: call('favoritesList', () => [...server.favorites]),
    historyList: call('historyList', () => server.history.slice(0, 10)),
    favoritesBulk: call('favoritesBulk', (ids, accountId) => {
      server.bulks.push({ accountId, size: ids.length });
      for (const id of ids) if (!server.favorites.includes(id)) server.favorites.push(id);
    }),
    historyBulk: call('historyBulk', (entries, accountId) => {
      server.bulks.push({ accountId, size: entries.length });
      for (const e of entries) {
        server.history = [{ ...e, timestamp: Date.now() }, ...server.history.filter((h) => h.query !== e.query)];
      }
    }),
  };
  return server;
}

const guest = () => storage({
  [STORAGE_KEYS.FAVORITES]: ['uno', 'dos'],
  [STORAGE_KEYS.HISTORY]: [{ query: 'nueva', timestamp: 2 }, { query: 'vieja', timestamp: 1 }],
});

test('RF-59: a un invitado que nunca entró no se le borra nada', () => {
  const store = guest();
  local(store).endLocalSession();
  assert.deepEqual(store.read(STORAGE_KEYS.FAVORITES), ['uno', 'dos']);
  assert.equal(store.read(STORAGE_KEYS.HISTORY).length, 2);
});

test('RF-54/RF-59: registrarse copia lo de invitado y al salir no queda nada', async () => {
  const store = guest();
  const app = local(store);
  const server = account();
  app.beginLocalSession('ana', 'signup');
  const view = await app.loadAccount('ana', server.api);
  assert.equal(view.copied, true);
  assert.deepEqual(server.favorites, ['uno', 'dos']);
  assert.deepEqual(server.history.map((h) => h.query), ['nueva', 'vieja']);
  assert.ok(server.bulks.every((b) => b.accountId === 'ana'));

  app.endLocalSession();
  assert.deepEqual(store.keys(), []);
});

test('RF-58: si la copia falla, se conserva, se ve y se copia después sin duplicar', async () => {
  const store = guest();
  const app = local(store);
  const server = account();
  server.down = new Set(['favoritesBulk', 'historyBulk']);
  app.beginLocalSession('ana', 'signup');
  const view = await app.loadAccount('ana', server.api); // el servidor devuelve listas vacías
  assert.equal(view.copied, false);
  assert.deepEqual(view.favorites, ['uno', 'dos']);
  assert.deepEqual(view.history.map((h) => h.query), ['nueva', 'vieja']);
  assert.deepEqual(store.read(STORAGE_KEYS.FAVORITES), ['uno', 'dos']);
  assert.deepEqual(app.pendingOf('ana').favorites, ['uno', 'dos']);

  server.down = new Set(['historyBulk']); // solo a medias
  assert.equal((await app.loadAccount('ana', server.api)).copied, false);
  assert.deepEqual(app.pendingOf('ana').favorites, []);
  assert.equal(app.pendingOf('ana').history.length, 2);

  server.down = new Set();
  const done = await app.loadAccount('ana', server.api);
  assert.equal(done.copied, true);
  assert.deepEqual(server.favorites, ['uno', 'dos']);
  assert.deepEqual(server.history.map((h) => h.query), ['nueva', 'vieja']);
  assert.equal(store.getItem('topnote.pending.v1'), null);
});

test('RF-58/RF-59: lo pendiente no lo ve ni lo recibe otra persona', async () => {
  const store = guest();
  const app = local(store);
  const ana = account();
  ana.down = new Set(['favoritesBulk', 'historyBulk']);
  app.beginLocalSession('ana', 'signup');
  await app.loadAccount('ana', ana.api);
  app.endLocalSession();
  assert.equal(store.read(STORAGE_KEYS.FAVORITES), null);
  assert.equal(store.read(STORAGE_KEYS.HISTORY), null);

  const eva = account();
  app.beginLocalSession('eva', 'signup');
  const view = await app.loadAccount('eva', eva.api);
  assert.deepEqual([view.favorites, view.history, eva.favorites, eva.bulks], [[], [], [], []]);
  app.endLocalSession();

  ana.down = new Set();
  app.beginLocalSession('ana', 'login');
  await app.loadAccount('ana', ana.api);
  assert.deepEqual(ana.favorites, ['uno', 'dos']);
});

test('RF-59: una cuenta nueva no hereda la copia de otra que no llegó a cerrarse', async () => {
  const store = guest();
  const app = local(store);
  app.beginLocalSession('ana', 'login');
  await app.loadAccount('ana', account({ favorites: ['de-ana'] }).api);
  const eva = account();
  app.beginLocalSession('eva', 'signup');
  const view = await app.loadAccount('eva', eva.api);
  assert.deepEqual([view.favorites, eva.favorites], [[], []]);
});

test('RF-72: al entrar en una cuenta que existe lo de invitado se descarta', async () => {
  const store = guest();
  const app = local(store);
  const server = account({ favorites: ['suyo'], history: [{ query: 'suya', timestamp: 5 }] });
  app.beginLocalSession('ana', 'login');
  assert.deepEqual(store.keys(), ['topnote.owner.v1']);
  const view = await app.loadAccount('ana', server.api);
  assert.deepEqual(view.favorites, ['suyo']);
  assert.deepEqual(view.history.map((h) => h.query), ['suya']);
  assert.deepEqual([server.favorites, server.bulks], [['suyo'], []]);
});

test('RF-59: si la sesión termina mientras se lee la cuenta, no se escribe nada', async () => {
  const store = storage();
  const app = local(store);
  const server = account({ favorites: ['suyo'] });
  server.api.historyList = async () => { app.endLocalSession(); return []; };
  app.beginLocalSession('ana', 'login');
  assert.equal(await app.loadAccount('ana', server.api), null);
  assert.deepEqual(store.keys(), []);
});

test('RF-58: quitar un favorito pendiente no lo resucita, y se copian de 500 en 500', async () => {
  const many = Array.from({ length: 1201 }, (_, i) => `p${i}`);
  const store = storage({ [STORAGE_KEYS.FAVORITES]: many });
  const app = local(store);
  const server = account();
  app.beginLocalSession('ana', 'signup');
  app.dropPendingFavorite('ana', 'p0');
  await app.loadAccount('ana', server.api);
  assert.deepEqual(server.bulks.map((b) => b.size), [500, 500, 200]);
  assert.ok(!server.favorites.includes('p0'));
});

/* --- Renovación desde varias pestañas --- */

/** Cookies compartidas y un servidor que revoca si se presenta una credencial ya rotada. */
function browser(locks) {
  const shared = { cookie: 'r1', valid: 'r1', n: 1, revoked: false, reused: 0 };
  const localStorage = storage();
  const fetch = async () => {
    const sent = shared.cookie; // la cookie viaja al salir la petición
    await new Promise((ok) => setTimeout(ok, 20));
    if (shared.revoked || sent !== shared.valid) {
      shared.revoked = true;
      shared.reused += 1;
      return { ok: false, status: 401 };
    }
    shared.valid = shared.cookie = `r${++shared.n}`;
    return { ok: true, status: 200, json: async () => ({}) };
  };
  const tab = (overrides = {}) => {
    const calls = { lost: 0, ended: 0 };
    const load = new Function('navigator', 'localStorage', 'fetch', 'API_BASE', 'csrfToken',
      'rememberCsrf', 'forgetSession', 'endLocalSession', 'calls', `${block('renovacion')}
      onSessionLost = () => { calls.lost += 1; };
      return refreshSession;`);
    const refresh = load({ locks }, localStorage, overrides.fetch ?? fetch, '/api', () => null,
      () => {}, () => {}, () => { calls.ended += 1; }, calls);
    return { refresh, calls };
  };
  return { shared, tab, localStorage };
}

/** Lo que hace navigator.locks con un nombre: uno detrás de otro. */
function webLocks() {
  let queue = Promise.resolve();
  return {
    request: (name, work) => {
      const turn = queue.then(work);
      queue = turn.catch(() => {});
      return turn;
    },
  };
}

test('el servidor de mentira cierra la sesión si dos renuevan sin turno', async () => {
  const { shared, tab } = browser({ request: (name, work) => work() });
  await Promise.all([tab().refresh(), tab().refresh()]);
  assert.equal(shared.revoked, true);
});

for (const [name, locks] of [['con Web Locks', webLocks()], ['sin Web Locks', undefined]]) {
  test(`RF-60: tres pestañas renuevan a la vez y la sesión sigue, ${name}`, async () => {
    const { shared, tab, localStorage } = browser(locks);
    const results = await Promise.all([tab().refresh(), tab().refresh(), tab().refresh()]);
    assert.deepEqual(results, [true, true, true]);
    assert.deepEqual([shared.revoked, shared.reused, shared.n], [false, 0, 4]);
    assert.deepEqual(localStorage.keys(), []); // no queda el turno apuntado
  });
}

test('RF-60: un 409 no es una sesión perdida; un 401 sí, y un 500 tampoco', async () => {
  for (const [status, result, lost] of [[409, true, 0], [401, false, 1], [500, false, 0]]) {
    const { tab } = browser(webLocks());
    const one = tab({ fetch: async () => ({ ok: false, status }) });
    assert.equal(await one.refresh(), result, String(status));
    assert.deepEqual(one.calls, { lost, ended: lost }, String(status));
  }
});

/* --- Almacenamiento lleno o bloqueado --- */

const blocked = () => {
  const fail = () => { throw new Error('SecurityError'); };
  return { getItem: fail, setItem: fail, removeItem: fail };
};

test('RF-58: con el almacenamiento lleno no se borra lo de invitado sin haberlo copiado', async () => {
  const store = guest();
  store.full();
  const server = account();
  server.down = new Set(['favoritesBulk', 'historyBulk']);
  const app = local(store);
  app.beginLocalSession('ana', 'signup', 'ana@example.com');
  assert.equal(app.ownsLocal('ana'), true);
  const view = await app.loadAccount('ana', server.api);
  assert.deepEqual(view.favorites, ['uno', 'dos']);
  assert.deepEqual(store.read(STORAGE_KEYS.FAVORITES), ['uno', 'dos']);
  assert.equal(store.read(STORAGE_KEYS.HISTORY).length, 2);
  app.endLocalSession();
  assert.deepEqual([app.localList(STORAGE_KEYS.FAVORITES), app.canStoreLists()], [[], false]);

  /* Otra cuenta, incluso tras recargar, ni los recibe ni los pisa. */
  const eva = account({ favorites: ['de-eva'] });
  for (const mode of ['signup', 'resume', 'login']) {
    const other = local(store);
    other.claimGuest('eva@example.com');
    other.beginLocalSession('eva', mode, 'eva@example.com');
    assert.deepEqual((await other.loadAccount('eva', eva.api)).favorites, ['de-eva'], mode);
    other.endLocalSession();
  }
  assert.deepEqual([eva.favorites, eva.bulks], [['de-eva'], []]);
  assert.deepEqual(store.read(STORAGE_KEYS.FAVORITES), ['uno', 'dos']);

  server.down = new Set(['historyBulk']);
  const again = local(store);
  again.beginLocalSession('ana', 'login', 'ana@example.com');
  await again.loadAccount('ana', server.api);
  assert.deepEqual(server.favorites, ['uno', 'dos']);
  assert.equal(store.read(STORAGE_KEYS.FAVORITES), null); // confirmado: fuera
  assert.equal(store.read(STORAGE_KEYS.HISTORY).length, 2);

  server.down = new Set();
  assert.equal((await again.loadAccount('ana', server.api)).copied, true);
  assert.deepEqual(server.history.map((h) => h.query), ['nueva', 'vieja']);
  assert.equal(store.read(STORAGE_KEYS.HISTORY), null);
  assert.equal(again.jar.has('topnote_claim'), false);
  assert.equal(again.ownsLocal('ana'), true);
});

test('RF-58: quitar un favorito reservado tampoco lo resucita', async () => {
  const store = guest();
  store.full();
  const app = local(store);
  app.beginLocalSession('ana', 'signup', 'ana@example.com');
  app.dropPendingFavorite('ana', 'uno');
  const server = account();
  const reloaded = local(store);
  reloaded.beginLocalSession('ana', 'resume', 'ana@example.com');
  await reloaded.loadAccount('ana', server.api);
  assert.deepEqual(server.favorites, ['dos']);
});

for (const [name, make] of [['bloqueado', blocked], ['lleno', () => { const s = storage(); s.full(); return s; }]]) {
  test(`RF-52/RF-53: con el almacenamiento ${name} la cuenta funciona desde memoria`, async () => {
    const store = make();
    const app = local(store);
    const server = account({ favorites: ['suyo'], history: [{ query: 'suya', timestamp: 5 }] });
    app.beginLocalSession('ana', 'login', 'ana@example.com');
    assert.equal(app.ownsLocal('ana'), true);
    assert.equal(app.currentOwner(), 'ana');
    const view = await app.loadAccount('ana', server.api);
    assert.deepEqual([view.favorites, view.history.map((h) => h.query)], [['suyo'], ['suya']]);

    const calls = await clickFavorite(app, { id: 'nuevo', user: { id: 'ana' }, favorites: view.favorites });
    assert.deepEqual(calls, { sent: [['add', 'nuevo', 'ana']], shown: [['suyo', 'nuevo']], saved: [] });
    app.endLocalSession();
    assert.equal(app.ownsLocal('ana'), false);
  });
}

/* --- Registro recargado a medias --- */

test('RF-54: una recarga tras el registro no pierde lo de invitado ni lo da a otra cuenta', async () => {
  const store = guest();
  local(store).claimGuest(' Ana@Example.com ');
  const server = account();
  const reloaded = local(store);
  reloaded.beginLocalSession('ana', 'resume', 'ana@example.com');
  await reloaded.loadAccount('ana', server.api);
  assert.deepEqual(server.favorites, ['uno', 'dos']);
  assert.equal(reloaded.jar.has('topnote_claim'), false);

  for (const [mode, email] of [['resume', 'eva@example.com'], ['login', 'ana@example.com']]) {
    const other = guest();
    local(other).claimGuest('ana@example.com');
    const app = local(other);
    app.beginLocalSession('otra', mode, email);
    assert.deepEqual(app.pendingOf('otra').favorites, [], mode);
    assert.equal(other.read(STORAGE_KEYS.FAVORITES), null, mode);
  }

  const failed = guest();
  const app = local(failed);
  app.claimGuest('ana@example.com');
  app.dropClaim();
  app.beginLocalSession('ana', 'resume', 'ana@example.com');
  assert.deepEqual(app.pendingOf('ana').favorites, []);
});

/* --- Envíos, búsqueda, favorito y cierre --- */

/** Ejecuta un bloque de src/app.jsx con esas dependencias y devuelve `result`. */
const run = (name, deps, result) => new Function(...Object.keys(deps),
  `${block(name)}\n  return ${result};`)(...Object.values(deps));

test('RF-59: cada escritura dice a qué cuenta va', async () => {
  const sent = [];
  const api = async (path, { method, body } = {}) => { sent.push([method, path, body?.accountId]); return {}; };
  const sends = run('envios', { api }, `{ apiFavoritesAdd, apiFavoritesRemove, apiFavoritesBulk,
    apiHistoryAdd, apiHistoryBulk }`);
  await sends.apiFavoritesAdd('p', 'ana');
  await sends.apiFavoritesRemove('p', 'ana');
  await sends.apiFavoritesBulk(['p'], 'ana');
  await sends.apiHistoryAdd('q', null, 'ana');
  await sends.apiHistoryBulk([], 'ana');
  assert.deepEqual(sent, [
    ['POST', '/favorites', 'ana'], ['DELETE', '/favorites/p?accountId=ana', undefined],
    ['POST', '/favorites/bulk', 'ana'], ['POST', '/history', 'ana'], ['POST', '/history/bulk', 'ana'],
  ]);
});

test('RF-53/RF-59: una búsqueda de Eva que acaba con Leo dentro no toca su historial', async () => {
  for (const change of [true, false]) {
    const store = storage();
    const app = local(store);
    app.beginLocalSession('eva', 'login');
    const sent = [];
    const shown = [];
    const runQuery = run('busqueda', {
      __ACCOUNTS__: true,
      filters: {}, history: [], user: { id: 'eva' }, CATALOG: [], window: { scrollTo() {} },
      setQuery() {}, setFilters() {}, setLastQuery() {}, setLastFilters() {}, setLoading() {},
      setError() {}, setResults() {}, setView() {}, setHistory: (h) => shown.push(h),
      getRecommendations: async () => {
        if (change) app.beginLocalSession('leo', 'login');
        return [];
      },
      apiHistoryAdd: async (query, filters, accountId) => sent.push(accountId),
      apiHistoryList: async () => [{ query: 'de eva', timestamp: 1 }],
      ownsLocal: app.ownsLocal, currentOwner: app.currentOwner, canStoreLists: app.canStoreLists,
      mergeAccount: app.mergeAccount, saveStorage: async () => {}, STORAGE_KEYS,
    }, 'runQuery');
    await runQuery('algo', { familia: null });
    assert.deepEqual(sent, change ? [] : ['eva']);
    assert.equal(shown.length, change ? 0 : 1);
  }
});

async function clickFavorite(app, { id, user, favorites }) {
  const calls = { sent: [], shown: [], saved: [] };
  const toggle = run('favorito', {
    __ACCOUNTS__: true, user, favorites, STORAGE_KEYS,
    setFavorites: (f) => calls.shown.push(f),
    saveStorage: async (key, f) => calls.saved.push(f),
    apiFavoritesAdd: async (p, accountId) => calls.sent.push(['add', p, accountId]),
    apiFavoritesRemove: async (p, accountId) => calls.sent.push(['remove', p, accountId]),
    ownsLocal: app.ownsLocal, canStoreLists: app.canStoreLists,
    dropPendingFavorite: app.dropPendingFavorite,
  }, 'toggleFavorite');
  await toggle(id);
  return calls;
}

test('RF-59: el corazón de una pestaña que ya no es de esa cuenta no envía nada', async () => {
  const app = local(storage());
  app.beginLocalSession('leo', 'login');
  const calls = await clickFavorite(app, { id: 'p', user: { id: 'eva' }, favorites: [] });
  assert.deepEqual(calls.sent, []);
});

const exit = (failure) => {
  const calls = [];
  const api = async () => { if (failure !== undefined) throw Object.assign(new Error('x'), { status: failure }); };
  const fns = run('salida', { api, forgetSession: () => calls.push('olvidada') },
    '{ logoutAccount, logoutEverywhere }');
  return { calls, ...fns };
};

test('RF-42/RF-57: si no se puede cerrar la sesión, no se da por cerrada', async () => {
  for (const status of [0, 500]) {
    for (const name of ['logoutAccount', 'logoutEverywhere']) {
      const one = exit(status);
      await assert.rejects(one[name](), `${name} ${status}`);
      assert.deepEqual(one.calls, []);
    }
  }
  const expired = exit(401);
  await expired.logoutAccount();
  assert.deepEqual(expired.calls, ['olvidada']);
});

test('RF-42/RF-59: «Cerrar sesión» limpia la cuenta, o avisa y sigue conectado', async () => {
  for (const fails of [false, true]) {
    const calls = [];
    const onLogout = run('cierre', {
      __ACCOUNTS__: true,
      logoutAccount: async () => { if (fails) throw new Error('sin red'); },
      clearAccount: () => calls.push('limpia'),
      setProfileOpen: () => {},
      setNotice: (n) => calls.push(n.kind),
    }, 'onLogout');
    await onLogout();
    assert.deepEqual(calls, fails ? ['err'] : ['limpia']);
  }
});

/* --- Turno sin Web Locks --- */

/** La renovación con un reloj de mentira: cada espera lo adelanta. */
function lockless(localStorage) {
  let now = 1_000_000;
  const refresh = run('renovacion', {
    navigator: {}, localStorage, API_BASE: '/api', csrfToken: () => null, rememberCsrf() {},
    forgetSession() {}, endLocalSession() {},
    Date: { now: () => now },
    setTimeout: (ok, ms) => { now += ms; setImmediate(ok); },
    fetch: async () => ({ ok: true, status: 200, json: async () => ({}) }),
  }, 'refreshSession');
  return { refresh, waited: () => now - 1_000_000 };
}

for (const mark of ['{}', '5', '"x"', 'null', 'roto', '{"me":"otra","until":9e15}']) {
  test(`RF-60: una marca de turno ${mark} no cuelga la renovación`, async () => {
    const store = storage();
    store.setItem('topnote-refresh.lock', mark);
    const one = lockless(store);
    assert.equal(await one.refresh(), true);
    assert.ok(one.waited() < 1000, String(one.waited()));
  });
}

test('RF-60: la espera del turno tiene un máximo', { timeout: 5000 }, async () => {
  let one;
  one = lockless({ // otra pestaña que renueva su turno sin parar
    getItem: () => JSON.stringify({ me: 'otra', until: 1_000_000 + one.waited() + 5000 }),
    setItem() {},
    removeItem() {},
  });
  assert.equal(await one.refresh(), true);
  assert.ok(one.waited() >= 15000 && one.waited() < 16000, String(one.waited()));
});

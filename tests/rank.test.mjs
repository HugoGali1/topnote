// Función de recomendaciones (api/recommendations/rank.js) con el modelo simulado:
// ninguna prueba sale a la red ni usa una clave real.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, mock, test } from 'node:test';

const require = createRequire(import.meta.url);
const MODULE = require.resolve('../api/recommendations/rank.js');
const FAKE_KEY = 'clave-inventada-para-pruebas';
const LONG_ID = `pf_${'x'.repeat(83)}`; // 86 caracteres, como el más largo del catálogo

const realFetch = globalThis.fetch;
const realKey = process.env.GEMINI_API_KEY;
let handler;
let calls; // llamadas al modelo simulado
let unexpected; // fetch sin simular
let upstream; // simulación de la prueba en curso
let logs;
let responses;

beforeEach(() => {
  // Instancia nueva: el módulo guarda en memoria los contadores del límite.
  delete require.cache[MODULE];
  handler = require(MODULE);
  process.env.GEMINI_API_KEY = FAKE_KEY;
  calls = [];
  unexpected = [];
  upstream = null;
  logs = [];
  responses = [];
  globalThis.fetch = async (url, init) => {
    if (!upstream) {
      unexpected.push(String(url));
      throw new Error('fetch sin simular');
    }
    calls.push({ url: String(url), init });
    return upstream(url, init);
  };
  for (const name of ['error', 'warn', 'log', 'info']) {
    mock.method(console, name, (...args) => logs.push(args));
  }
});

afterEach(() => {
  mock.restoreAll();
  globalThis.fetch = realFetch;
  if (realKey === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = realKey;
  // El manejador captura los errores de fetch, así que se comprueba aquí.
  assert.deepEqual(unexpected, [], 'se ha intentado una llamada sin simular');
  // La clave no sale ni en las respuestas ni en los registros.
  const out = JSON.stringify(responses)
    + logs.flat().map((a) => (a instanceof Error ? a.stack : JSON.stringify(a))).join('\n');
  assert.ok(!out.includes(FAKE_KEY), 'la clave aparece en una respuesta o en un registro');
});

const candidate = (id, extra = {}) => ({ id, nombre: 'Inventado', casa: 'Casa Ficticia', ...extra });
const query = (extra = {}) => ({
  query: 'algo fresco para la oficina',
  candidates: [candidate('a'), candidate('b'), candidate(LONG_ID)],
  ...extra,
});

async function call({ method = 'POST', headers, origin = 'https://hugogaliana.com', ip = '203.0.113.1', body = query() } = {}) {
  const req = {
    method,
    headers: headers ?? { ...(origin && { origin }), 'x-forwarded-for': ip },
    body,
  };
  const res = {
    statusCode: null,
    headers: {},
    body: null,
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    status(code) { this.statusCode = code; return this; },
    json(data) { this.body = data; return this; },
  };
  await handler(req, res);
  responses.push({ headers: res.headers, body: res.body });
  return res;
}

const reply = (text) => async () => Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
const ranked = (items) => reply(JSON.stringify(items));
const item = (id, score = 80, reasoning = 'Encaja por sus notas.') => ({ id, score, reasoning });
const promptText = () => JSON.parse(calls[0].init.body).contents[0].parts[0].text;

/* ---------- RF-16 ---------- */

test('una consulta válida devuelve id, score y reasoning', async () => {
  upstream = ranked([item('a', 91), item('b', 70)]);
  const res = await call();
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { results: [item('a', 91), item('b', 70)] });
});

test('acepta el cuerpo como texto JSON', async () => {
  upstream = ranked([item('a')]);
  const res = await call({ body: JSON.stringify(query()) });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.results, [item('a')]);
});

test('descarta los ids que no estaban entre los candidatos', async () => {
  upstream = ranked([item('inventado'), item('a')]);
  const res = await call();
  assert.deepEqual(res.body.results.map((r) => r.id), ['a']);
});

test('devuelve como máximo 8 resultados', async () => {
  const ids = Array.from({ length: 12 }, (_, i) => `p${i}`);
  upstream = ranked(ids.map((id) => item(id)));
  const res = await call({ body: query({ candidates: ids.map((id) => candidate(id)) }) });
  assert.deepEqual(res.body.results.map((r) => r.id), ids.slice(0, 8));
});

test('un id de 86 caracteres no se recorta', async () => {
  assert.equal(LONG_ID.length, 86);
  upstream = ranked([item(LONG_ID)]);
  const res = await call();
  assert.ok(promptText().includes(LONG_ID));
  assert.deepEqual(res.body.results.map((r) => r.id), [LONG_ID]);
});

test('repara una respuesta truncada', async () => {
  const full = JSON.stringify([item('a'), item('b'), item(LONG_ID)]);
  upstream = reply(full.slice(0, -20));
  const res = await call();
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.results, [item('a'), item('b')]);
});

/* ---------- Clave ---------- */

test('la clave viaja solo en la cabecera hacia el modelo', async () => {
  upstream = ranked([item('a')]);
  await call();
  assert.equal(calls.length, 1);
  const [{ url, init }] = calls;
  assert.match(url, /^https:\/\/generativelanguage\.googleapis\.com\/.*gemini-2\.5-flash-lite:generateContent$/);
  assert.equal(init.headers['x-goog-api-key'], FAKE_KEY);
  assert.ok(!url.includes(FAKE_KEY));
  assert.ok(!init.body.includes(FAKE_KEY));
});

/* ---------- RF-17 ---------- */

test('límite: la sexta búsqueda en diez minutos se rechaza, por IP y por ventana', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  upstream = ranked([item('a')]);
  for (let i = 0; i < 5; i++) assert.equal((await call()).statusCode, 200);

  const sixth = await call();
  assert.equal(sixth.statusCode, 429);
  assert.deepEqual(sixth.body, { message: 'Límite de la demo: 5 búsquedas cada 10 minutos. Espera un poco.' });
  assert.equal(calls.length, 5);

  assert.equal((await call({ ip: '203.0.113.2' })).statusCode, 200);

  t.mock.timers.tick(10 * 60 * 1000 - 1);
  assert.equal((await call()).statusCode, 429);
  t.mock.timers.tick(1);
  assert.equal((await call()).statusCode, 200);
});

/* ---------- RF-18: qué IP se toma ---------- */

/* La IP no se ve desde fuera: se deduce de con quién comparte el límite. */
const from = (ipHeaders) => call({ headers: { origin: 'https://hugogaliana.com', ...ipHeaders } });
async function exhaust(ipHeaders) {
  upstream = ranked([item('a')]);
  for (let i = 0; i < 5; i++) assert.equal((await from(ipHeaders)).statusCode, 200);
}

test('con varias IP en x-forwarded-for se toma la primera', async () => {
  await exhaust({ 'x-forwarded-for': ' 203.0.113.1 , 198.51.100.9' });
  assert.equal((await from({ 'x-forwarded-for': '203.0.113.1, 198.51.100.77' })).statusCode, 429);
  assert.equal((await from({ 'x-forwarded-for': '198.51.100.9' })).statusCode, 200);
});

test('x-forwarded-for manda sobre x-real-ip', async () => {
  await exhaust({ 'x-forwarded-for': '203.0.113.1', 'x-real-ip': '198.51.100.9' });
  assert.equal((await from({ 'x-real-ip': '203.0.113.1' })).statusCode, 429);
  assert.equal((await from({ 'x-real-ip': '198.51.100.9' })).statusCode, 200);
});

for (const [name, xff] of [['falta', {}], ['está vacío', { 'x-forwarded-for': '' }]]) {
  test(`si x-forwarded-for ${name}, se toma x-real-ip`, async () => {
    await exhaust({ ...xff, 'x-real-ip': '198.51.100.9' });
    assert.equal((await from({ 'x-real-ip': '198.51.100.9' })).statusCode, 429);
    assert.equal((await from({ 'x-real-ip': '198.51.100.10' })).statusCode, 200);
  });
}

/* ---------- RF-19 ---------- */

for (const origin of ['https://ejemplo.invalid', 'https://hugogaliana.com.ejemplo.invalid', 'null', null]) {
  test(`rechaza el origen ${origin ?? 'ausente'} sin llamar al modelo`, async () => {
    const res = await call({ origin });
    assert.equal(res.statusCode, 403);
    assert.deepEqual(res.body, { message: 'Origen no permitido.' });
    assert.equal(calls.length, 0);
  });
}

for (const origin of [
  'https://hugogaliana.com',
  'https://www.hugogaliana.com',
  'http://localhost:3000',
  'http://127.0.0.1:8000',
  'https://topnote-inventado.vercel.app',
]) {
  test(`acepta el origen ${origin}`, async () => {
    upstream = ranked([item('a')]);
    assert.equal((await call({ origin })).statusCode, 200);
  });
}

/* ---------- RF-20, parte del servidor ---------- */

test('sin clave: 503 sin llamar al modelo', async () => {
  delete process.env.GEMINI_API_KEY;
  const res = await call();
  assert.equal(res.statusCode, 503);
  assert.deepEqual(res.body, { message: 'El perfumista no está configurado ahora mismo.' });
  assert.equal(calls.length, 0);
});

test('fallo de red: 504', async () => {
  upstream = async () => { throw new TypeError('fetch failed'); };
  const res = await call();
  assert.equal(res.statusCode, 504);
  assert.deepEqual(res.body, { message: 'No se ha podido contactar con el modelo.' });
});

test('tiempo agotado: 504 a los 55 segundos', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  upstream = (url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason));
  });
  const pending = call();
  t.mock.timers.tick(54_999);
  assert.equal(calls[0].init.signal.aborted, false);
  t.mock.timers.tick(1);
  const res = await pending;
  assert.equal(res.statusCode, 504);
  assert.deepEqual(res.body, { message: 'El perfumista ha tardado demasiado. Prueba otra vez.' });
});

for (const [from, to, message] of [
  [429, 429, 'Cuota del modelo agotada. Inténtalo en unos minutos.'],
  [500, 503, 'El modelo está saturado. Espera 1-2 minutos.'],
  [503, 503, 'El modelo está saturado. Espera 1-2 minutos.'],
  [400, 502, 'El perfumista no ha podido responder.'],
  [403, 502, 'El perfumista no ha podido responder.'],
]) {
  test(`error ${from} del modelo: ${to}`, async () => {
    upstream = async () => new Response('detalle del error', { status: from });
    const res = await call();
    assert.equal(res.statusCode, to);
    assert.deepEqual(res.body, { message });
  });
}

for (const [name, simulated, message] of [
  ['sin texto', reply(''), 'El modelo ha devuelto una respuesta vacía.'],
  ['sin candidatos', async () => Response.json({}), 'El modelo ha devuelto una respuesta vacía.'],
  ['que no es JSON', async () => new Response('<html>'), 'El modelo ha devuelto una respuesta vacía.'],
  ['con texto no legible', reply('no sé qué recomendar'), 'Respuesta del modelo no parseable.'],
]) {
  test(`respuesta del modelo ${name}: 502`, async () => {
    upstream = simulated;
    const res = await call();
    assert.equal(res.statusCode, 502);
    assert.deepEqual(res.body, { message });
  });
}

/* ---------- Contrato de entrada ---------- */

test('otro método: 405 con Allow', async () => {
  const res = await call({ method: 'GET' });
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.allow, 'POST');
  assert.equal(calls.length, 0);
});

for (const [name, body, message] of [
  ['sin cuerpo', undefined, 'Falta la consulta.'],
  ['sin consulta', { candidates: [candidate('a')] }, 'Falta la consulta.'],
  ['con la consulta en blanco', query({ query: '   ' }), 'Falta la consulta.'],
  ['con más de 400 caracteres', query({ query: 'a'.repeat(401) }), 'Describe lo que buscas en menos de 400 caracteres.'],
  ['sin candidatos', { query: 'algo' }, 'No hay candidatos para rankear.'],
  ['con la lista de candidatos vacía', query({ candidates: [] }), 'No hay candidatos para rankear.'],
  ['con JSON inválido', '{no', 'JSON inválido.'],
]) {
  test(`petición ${name}: 400`, async () => {
    // El valor por defecto de call() taparía un cuerpo undefined.
    const res = await call({ body: body === undefined ? null : body });
    assert.equal(res.statusCode, 400);
    assert.deepEqual(res.body, { message });
    assert.equal(calls.length, 0);
  });
}

test('al modelo llegan 120 candidatos como mucho', async () => {
  const many = Array.from({ length: 130 }, (_, i) => candidate(`p${i}`));
  upstream = ranked([item('p129'), item('p119')]);
  const res = await call({ body: query({ candidates: many }) });
  const sent = JSON.parse(promptText().split('CANDIDATOS PRE-FILTRADOS (120):\n')[1]);
  assert.equal(sent.length, 120);
  assert.equal(sent.at(-1).id, 'p119');
  assert.deepEqual(res.body.results.map((r) => r.id), ['p119']);
});

test('los campos se recortan antes de mandarlos al modelo', async () => {
  const long = 'z'.repeat(1000);
  const list = Array.from({ length: 30 }, () => long);
  upstream = ranked([item('a')]);
  await call({
    body: query({
      query: 'q'.repeat(400),
      filters: { relleno: long },
      candidates: [candidate(long, {
        nombre: long, casa: long, familia: long, genero: long, temporada: long,
        acordes: list, similares_a: list, notas: { salida: list, otra: list },
        ano: '2001', sobrante: 'no-debe-llegar',
      })],
    }),
  });
  const prompt = promptText();
  const [sent] = JSON.parse(prompt.split('CANDIDATOS PRE-FILTRADOS (1):\n')[1]);
  const cut = (n) => 'z'.repeat(n);
  assert.deepEqual(sent, {
    id: cut(120),
    nombre: cut(80),
    casa: cut(80),
    'año': 2001,
    notas: { salida: Array(12).fill(cut(40)) },
    familia: cut(40),
    acordes: Array(12).fill(cut(40)),
    temporada: cut(40),
    genero: cut(20),
    similares_a: Array(6).fill(cut(40)),
  });
  const filters = prompt.split('contexto):\n')[1].split('\n')[0];
  assert.equal(filters.length, 500);
});

test('todas las respuestas llevan Cache-Control no-store', async () => {
  upstream = ranked([item('a')]);
  for (const options of [{}, { method: 'GET' }, { origin: null }, { body: '{no' }]) {
    assert.equal((await call(options)).headers['cache-control'], 'no-store');
  }
});

/**
 * La demo publicada: rótulos, carga inicial y límites de peso de la spec 006
 * (trasladadas desde la web) y que lo publicado corresponda a su fuente.
 *
 * Lo visual, lo táctil y la accesibilidad no se prueban aquí: se comprueban en
 * el navegador.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildInTemp } from './lib/build.mjs';

const PUBLIC = fileURLToPath(new URL('../public/topnote/', import.meta.url));
const read = (f) => readFileSync(join(PUBLIC, f));
const html = read('index.html');
const js = read('app.js');

/* Límites de peso de la spec 006 (medidos el 22/12/2026 y con margen). */
const LIMITS = {
  appJs: { raw: 153346, gzip: 38007 },
  indexHtml: { raw: 8504 },
};

/* Script externos de /topnote. La versión de app.js sale de su contenido. */
const SCRIPTS = [
  'https://unpkg.com/react@18/umd/react.production.min.js',
  'https://unpkg.com/react-dom@18/umd/react-dom.production.min.js',
  'https://unpkg.com/three@0.147.0/build/three.min.js',
  'https://cdn.jsdelivr.net/npm/framer-motion@11.11.17/dist/framer-motion.js',
  `/topnote/app.js?v=${createHash('sha256').update(js).digest('hex').slice(0, 8)}`,
  '/_vercel/insights/script.js',
  '/_vercel/speed-insights/script.js',
];

/* Devuelve los archivos de `dir` que no coinciden con lo publicado. */
function mismatches(dir, published = read) {
  return ['index.html', 'app.js', 'assets/logo.png']
    .filter((f) => !readFileSync(join(dir, f)).equals(published(f)));
}

const fresh = await buildInTemp('public');

test('lo publicado es exactamente lo que sale de la fuente (npm run build)', () => {
  assert.deepEqual(mismatches(fresh.dir), []);
});

test('la comprobación anterior detecta un desajuste', () => {
  const touched = (f) => (f === 'app.js' ? Buffer.concat([js, Buffer.from(' ')]) : read(f));
  assert.deepEqual(mismatches(fresh.dir, touched), ['app.js']);
});

test('sin la pastilla, la onda ni la frase retirada', () => {
  for (const [name, buf] of [['index.html', html], ['app.js', js]]) {
    const text = buf.toString('utf8');
    for (const banned of ['tn-pill', 'tn-ping', 'fragancias indexadas']) {
      assert.ok(!text.includes(banned), `${name} aún contiene «${banned}»`);
    }
  }
});

test('el texto bajo el titular del catálogo sigue ahí', () => {
  assert.ok(js.toString('utf8').includes('Filtra por familia, género o estación; busca por nombre o casa.'));
});

/* Devuelve los excesos de peso; vacía si todo cabe. */
function overLimits(jsBuf, htmlBuf) {
  const out = [];
  if (jsBuf.length > LIMITS.appJs.raw) out.push(`app.js ${jsBuf.length} B > ${LIMITS.appJs.raw}`);
  const gz = gzipSync(jsBuf).length;
  if (gz > LIMITS.appJs.gzip) out.push(`app.js gzip ${gz} B > ${LIMITS.appJs.gzip}`);
  if (htmlBuf.length > LIMITS.indexHtml.raw) out.push(`index.html ${htmlBuf.length} B > ${LIMITS.indexHtml.raw}`);
  return out;
}

test('peso: app.js e index.html dentro de los límites de la spec', () => {
  assert.deepEqual(overLimits(js, html), []);
});

test('peso: la autocomprobación detecta un excedente', () => {
  const big = Buffer.from(Array.from({ length: LIMITS.appJs.raw + 1 }, (_, i) => i % 251));
  assert.equal(overLimits(js, Buffer.alloc(LIMITS.indexHtml.raw + 1)).length, 1);
  assert.ok(overLimits(big, html).length >= 1);
});

test('recursos: los script de /topnote son los de siempre', () => {
  const srcs = [...html.toString('utf8').matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)]
    .map((m) => m[1]);
  assert.deepEqual(srcs, SCRIPTS);
});

test('el tamaño del catálogo fijado en el código es el del archivo', () => {
  const m = js.toString('utf8').match(/CATALOG_BYTES\s*=\s*(\d+)/);
  assert.ok(m, 'app.js no fija CATALOG_BYTES');
  assert.equal(Number(m[1]), statSync(join(PUBLIC, 'data', 'catalog.json')).size);
});

test('sin la animación antigua de la carga ni el texto viejo', () => {
  for (const [name, buf] of [['index.html', html], ['app.js', js]]) {
    const text = buf.toString('utf8');
    for (const banned of ['__bootping', '__bootbreathe', 'cargando catálogo']) {
      assert.ok(!text.includes(banned), `${name} aún contiene «${banned}»`);
    }
  }
});

test('la carga es una barra de progreso con nombre, en HTML y en app.js', () => {
  assert.ok(html.toString('utf8').includes('role="progressbar" aria-label="Cargando el catálogo"'));
  assert.ok(js.toString('utf8').includes('Cargando el catálogo'));
});

test('carga de la búsqueda con las cuatro frases y sin la animación antigua', () => {
  const text = js.toString('utf8');
  for (const phrase of [
    'Destilando matices…',
    'Cruzando notas olfativas…',
    'Consultando al perfumista…',
    'Refinando coincidencias…',
    'Buscando fragancias',
  ]) {
    assert.ok(text.includes(phrase), `app.js no contiene «${phrase}»`);
  }
  for (const banned of ['sprayPath', 'animateMotion', 'tn-spray-textfade']) {
    assert.ok(!text.includes(banned), `app.js aún contiene «${banned}»`);
  }
  for (const oldId of ['capSteel', 'bodyGlass', 'liquidGrad', 'bodyClip', 'bottleShadow']) {
    assert.ok(!text.includes(oldId), `app.js aún usa el id global «${oldId}»`);
  }
});

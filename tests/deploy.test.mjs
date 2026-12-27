// Configuración del despliegue (vercel.json y .vercelignore): qué se publica,
// con qué cabeceras, y que nada pida a los buscadores ignorar la web buena.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const config = JSON.parse(read('vercel.json'));

/* Archivos del repo que se subirían: .vercelignore usa la sintaxis de .gitignore,
   así que la coincidencia la resuelve el propio Git. */
const git = (...args) => execFileSync('git', ['ls-files', '-z', ...args], { cwd: root, encoding: 'utf8', maxBuffer: 2 ** 27 })
  .split('\0').filter(Boolean);
const ignored = new Set(git('-c', '-o', '-i', '--exclude-from=.vercelignore'));
const uploaded = git('-c', '-o', '--exclude-standard').filter((f) => !ignored.has(f)).sort();

/* Cabeceras que vercel.json añade a una ruta. */
function headersFor(path) {
  const out = {};
  for (const rule of config.headers) {
    if (new RegExp(`^${rule.source}$`).test(path)) {
      for (const { key, value } of rule.headers) out[key.toLowerCase()] = value;
    }
  }
  return out;
}

test('sin framework, instalación ni compilación; se publica public/', () => {
  assert.equal(config.framework, null);
  assert.equal(config.installCommand, '');
  assert.equal(config.buildCommand, '');
  assert.equal(config.outputDirectory, 'public');
  assert.equal(config.cleanUrls, true);
  assert.equal(config.trailingSlash, false);
  for (const key of ['routes', 'rewrites', 'redirects', 'functions', 'services']) {
    assert.ok(!(key in config), `vercel.json declara «${key}»`);
  }
});

test('RF-10: solo se sube public/, la función de recomendaciones y vercel.json', () => {
  assert.deepEqual(uploaded, [
    'api/recommendations/rank.js',
    'public/404.html',
    'public/topnote/app.js',
    'public/topnote/assets/logo.png',
    'public/topnote/data/catalog.json',
    'public/topnote/index.html',
    'vercel.json',
  ]);
});

test('RF-21: las cabeceras de caché y seguridad son las de la web de hoy', () => {
  const security = {
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  };
  const hour = 'public, max-age=3600, stale-while-revalidate=604800';
  const day = 'public, max-age=86400, stale-while-revalidate=604800';
  // El HTML no lleva Cache-Control propio: queda el de Vercel (revalidar siempre).
  assert.deepEqual(headersFor('/topnote'), security);
  assert.deepEqual(headersFor('/api/recommendations/rank'), security);
  for (const path of ['/topnote/app.js', '/topnote/assets/logo.png']) {
    assert.deepEqual(headersFor(path), { ...security, 'cache-control': hour }, path);
  }
  assert.deepEqual(headersFor('/topnote/data/catalog.json'), { ...security, 'cache-control': day });
});

test('RF-28: ni la configuración ni la página piden no ser indexadas', () => {
  assert.doesNotMatch(read('vercel.json'), /x-robots-tag|noindex/i);
  assert.doesNotMatch(read('public/topnote/index.html'), /noindex|name="robots"/i);
});

test('RF-26 y RF-29: canónica e imagen para compartir apuntan a hugogaliana.com', () => {
  const html = read('public/topnote/index.html');
  assert.match(html, /<link rel="canonical" href="https:\/\/hugogaliana\.com\/topnote">/);
  assert.match(html, /<meta property="og:url" content="https:\/\/hugogaliana\.com\/topnote">/);
  assert.match(html, /<meta property="og:image" content="https:\/\/hugogaliana\.com\/assets\/shot-topnote\.jpg">/);
});

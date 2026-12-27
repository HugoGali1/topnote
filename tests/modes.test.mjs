// Los dos modos salen de la misma fuente: el público sin nada de cuentas y el
// completo con ellas, sobre el catálogo completo.
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

import { buildInTemp } from './lib/build.mjs';

const [pub, full] = await Promise.all([buildInTemp('public'), buildInTemp('full')]);

const ROUTES = [
  '/auth/signup', '/auth/login', '/auth/logout', '/auth/logout-all', '/auth/refresh', '/auth/csrf',
  '/auth/me', '/auth/account', '/auth/verify-email', '/auth/resend-verification',
  '/auth/forgot-password', '/auth/reset-password', '/favorites', '/history',
];
const TEXTS = [
  'Crear cuenta', 'Iniciar sesión', 'Cerrar sesión', 'Editar perfil', 'Eliminar cuenta',
  'ontraseña', 'sin confirmar', 'Reenviar enlace', 'sesiones',
];

test('el público no contiene rutas ni textos de cuentas', () => {
  for (const banned of [...ROUTES, '/auth/', ...TEXTS, 'tn_csrf', 'X-CSRF-Token', 'tn-verify-bar', 'tn-notice']) {
    assert.ok(!pub.js.includes(banned), `el app.js público contiene «${banned}»`);
  }
  assert.ok(pub.js.includes('/recommendations/rank'));
  assert.ok(!pub.js.includes('localhost:3001'));
});

test('el completo sí trae las cuentas, contra el backend local', () => {
  for (const expected of [...ROUTES, ...TEXTS, 'tn_csrf', 'X-CSRF-Token', 'http://localhost:3001/api']) {
    assert.ok(full.js.includes(expected), `al app.js completo le falta «${expected}»`);
  }
  assert.ok(!full.html.includes('/_vercel/'));
});

test('ningún modo guarda el token en el navegador', () => {
  for (const [mode, { js }] of [['público', pub], ['completo', full]]) {
    assert.ok(!/Authorization|Bearer/.test(js), `el ${mode} manda el token en una cabecera`);
    // La clave antigua solo puede aparecer para borrarla.
    const uses = js.split('topnote.jwt.v1').length - 1;
    const removals = js.split('localStorage.removeItem("topnote.jwt.v1")').length - 1;
    assert.equal(uses, removals, `el ${mode} usa la clave del token antiguo`);
    assert.ok(!/STORAGE_KEYS\.JWT|JWT:/.test(js));
  }
});

test('el completo usa el catálogo de 44.652 perfumes', () => {
  const path = join(full.dir, 'data', 'catalog.json');
  assert.equal(JSON.parse(readFileSync(path, 'utf8')).perfumes.length, 44652);
  assert.equal(Number(full.js.match(/CATALOG_BYTES\s*=\s*(\d+)/)[1]), statSync(path).size);
});

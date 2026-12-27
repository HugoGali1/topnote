// RF-74: ninguna variable de CSS sin definir, en los dos modos.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildInTemp } from './lib/build.mjs';

const builds = await Promise.all(['public', 'full'].map(async (mode) => [mode, await buildInTemp(mode)]));

for (const [mode, { js, html }] of builds) {
  test(`el modo ${mode === 'public' ? 'público' : 'completo'} no usa variables de CSS sin definir`, () => {
    const all = js + html;
    const defined = new Set([...all.matchAll(/(--[a-zA-Z][\w-]*)["']?\s*:/g)].map((m) => m[1]));
    // Solo las que no llevan valor de reserva.
    const used = [...all.matchAll(/var\(\s*(--[\w-]+)\s*\)/g)].map((m) => m[1]);
    assert.ok(used.length > 100);
    assert.deepEqual([...new Set(used.filter((name) => !defined.has(name)))], []);
  });
}

test('RF-73: las ventanas de cuentas que no caben se desplazan', () => {
  const [, full] = builds.find(([mode]) => mode === 'full');
  assert.match(full.js, /\.tn-auth-bg\s*\{[^}]*overflow-y:\s*auto/);
});

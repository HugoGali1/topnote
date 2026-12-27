// RF-4 y RF-5: ni los archivos retirados ni declaraciones sin uso en la fuente.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { transformSync } from '@babel/core';

const root = new URL('../', import.meta.url);

test('RF-4: no quedan los archivos retirados ni un index.html en la raíz', () => {
  for (const file of ['App.jsx', 'Top Note.html', 'demo.html', 'index.html']) {
    assert.ok(!existsSync(fileURLToPath(new URL(file, root))), `ha vuelto ${file}`);
  }
});

/* Declaraciones de primer nivel a las que nadie se refiere desde fuera de ellas
   mismas: ni directamente ni a través de otra declaración que sí se use. */
function unusedDeclarations(source) {
  let unused = [];
  transformSync(source, {
    babelrc: false,
    configFile: false,
    code: false,
    parserOpts: { plugins: ['jsx'] },
    plugins: [() => ({
      visitor: {
        Program(program) {
          const bindings = Object.entries(program.scope.bindings);
          const inside = (ref, binding) => ref.find((p) => p === binding.path) !== null;
          const used = new Set();
          /* Raíces: lo que se usa desde código suelto, fuera de toda declaración. */
          const queue = bindings.filter(([, b]) => b.referencePaths.some(
            (ref) => !bindings.some(([, other]) => inside(ref, other)),
          ));
          queue.forEach(([name]) => used.add(name));
          while (queue.length) {
            const [, owner] = queue.pop();
            for (const [name, b] of bindings) {
              if (!used.has(name) && b.referencePaths.some((ref) => inside(ref, owner))) {
                used.add(name);
                queue.push([name, b]);
              }
            }
          }
          unused = bindings.map(([name]) => name).filter((name) => !used.has(name));
        },
      },
    })],
  });
  return unused;
}

test('RF-5: src/app.jsx no declara nada de primer nivel que no se use', () => {
  const source = readFileSync(new URL('src/app.jsx', root), 'utf8');
  assert.deepEqual(unusedDeclarations(source), []);
});

test('la comprobación anterior detecta declaraciones sin uso, aunque se usen entre sí', () => {
  const sample = `
    const { used, spare } = lib;
    const OPTIONS = [1];
    function Orphan() { return <Child x={OPTIONS} />; }
    function Child() { return null; }
    function loop() { return loop(); }
    function App() { return used; }
    render(<App />);
  `;
  assert.deepEqual(unusedDeclarations(sample).sort(), ['Child', 'OPTIONS', 'Orphan', 'loop', 'spare']);
});

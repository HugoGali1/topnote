// Vigila el catálogo público: bytes exactos, tamaño, reproducibilidad y que el
// catálogo completo no acabe dentro de public/.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const publicDir = join(root, 'public');
const productPath = join(publicDir, 'topnote', 'data', 'catalog.json');
const scriptPath = join(root, 'scripts', 'build_public_catalog.py');

// SHA-256 del catálogo publicado. Solo cambia si cambia a propósito lo que se publica.
const EXPECTED_SHA256 = '4d14ed52649c533a02f49c17118f045c22f29363bab40e57434e964e2201e186';

function runPython(args) {
  const options = { stdio: 'pipe' };
  try {
    execFileSync('python3', args, options);
  } catch (error) {
    // En Windows el intérprete suele llamarse solo «python».
    if (process.platform !== 'win32') throw error;
    execFileSync('python', args, options);
  }
}

test('el catálogo público es byte a byte el esperado', () => {
  const hash = createHash('sha256').update(readFileSync(productPath)).digest('hex');
  assert.equal(hash, EXPECTED_SHA256);
});

test('tiene 5.000 perfumes con ids únicos', () => {
  const catalog = JSON.parse(readFileSync(productPath, 'utf8'));
  assert.equal(catalog.count, 5000);
  assert.equal(catalog.perfumes.length, 5000);
  assert.equal(new Set(catalog.perfumes.map((perfume) => perfume.id)).size, 5000);
});

test('regenerarlo da el mismo archivo', () => {
  const dir = mkdtempSync(join(tmpdir(), 'topnote-catalog-'));
  try {
    const output = join(dir, 'catalog.json');
    runPython([scriptPath, '--output', output]);
    assert.ok(readFileSync(output).equals(readFileSync(productPath)), 'difiere del producto');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('en public/ solo está el catálogo recortado', () => {
  const jsonFiles = readdirSync(publicDir, { recursive: true })
    .map((name) => join(publicDir, name))
    .filter((path) => /\.json$/i.test(path) && statSync(path).isFile());

  const catalogs = jsonFiles
    .filter((path) => Array.isArray(JSON.parse(readFileSync(path, 'utf8')).perfumes))
    .map((path) => relative(publicDir, path).split(sep).join('/'));

  // Una copia del completo en .json, con cualquier nombre, aparecería aquí.
  assert.deepEqual(catalogs, ['topnote/data/catalog.json']);
});

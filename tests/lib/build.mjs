// Cada prueba compila en su propia carpeta temporal: nunca escribe en public/ ni en build/.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after } from 'node:test';

import { build } from '../../scripts/build_app.mjs';

export async function buildInTemp(mode) {
  const dir = mkdtempSync(join(tmpdir(), `topnote-${mode}-`));
  after(() => rmSync(dir, { recursive: true, force: true }));
  return { dir, ...(await build(mode, dir)) };
}

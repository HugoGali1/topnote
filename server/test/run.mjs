/**
 * Pruebas de integración del servidor.
 *
 *   npm test                          todas
 *   npm test -- test/auth.test.mjs    solo esos archivos
 *
 * Compila, crea un clúster de Postgres temporal (o usa TEST_DATABASE_URL, que
 * tiene que ser local y llamarse topnote_test*), aplica las migraciones, pasa
 * las pruebas y destruye el clúster, también si fallan o se interrumpen.
 * DATABASE_URL y server/.env no se leen nunca.
 */
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ensureDatabase, findPgBin, initCluster, isolateFromTerminalSignals, isRunning, startCluster, stopCluster,
} from '../scripts/postgres.mjs';
import { baseEnv } from './lib/env.mjs';
import { assertLocalTestDatabase } from './lib/guard.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const files = process.argv.slice(2).map((f) => resolve(f));
if (!files.length) {
  files.push(...readdirSync(join(root, 'test')).filter((f) => f.endsWith('.test.mjs')).map((f) => join(root, 'test', f)));
}

let child = null;
let interrupted = false;
let cluster = null; // { bin, dir, data }

/*
 * Cada paso va en su propio grupo de procesos, para pararlo entero. initdb y
 * pg_ctl también, para que ni un segundo Ctrl+C corte la limpieza.
 */
isolateFromTerminalSignals();
function killGroup() {
  try {
    if (child) process.kill(process.platform === 'win32' ? child.pid : -child.pid, 'SIGKILL');
  } catch { /* ya no queda nadie */ }
}

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => { interrupted = true; killGroup(); });
}

function step(args, options = {}) {
  if (interrupted) return Promise.reject(new Error('Interrumpido.'));
  return new Promise((ok, fail) => {
    child = spawn(process.execPath, args, {
      stdio: 'inherit', detached: process.platform !== 'win32', ...options,
    });
    child.on('error', fail);
    child.on('exit', (code) => { killGroup(); child = null; ok(code ?? 1); });
  });
}

const freePort = () => new Promise((ok) => {
  const s = createServer().listen(0, '127.0.0.1', () => {
    const { port } = s.address();
    s.close(() => ok(port));
  });
});

async function prepareDatabase() {
  if (process.env.TEST_DATABASE_URL) return assertLocalTestDatabase(process.env.TEST_DATABASE_URL);

  const bin = findPgBin();
  if (!bin) throw new Error('No hay initdb ni pg_ctl (PG_BIN). Indica una base local en TEST_DATABASE_URL.');
  const dir = mkdtempSync(join(tmpdir(), 'topnote-pg-'));
  cluster = { bin, dir, data: join(dir, 'data') };
  const password = randomBytes(18).toString('hex');
  const port = await freePort();
  const url = assertLocalTestDatabase(`postgresql://topnote:${password}@127.0.0.1:${port}/topnote_test`);
  await initCluster(bin, cluster.data, { user: 'topnote', password });
  await startCluster(bin, cluster.data, port, ['timezone=UTC', 'fsync=off']);
  await ensureDatabase(url);
  return url;
}

let status = 1;
let runDir = null; // carpeta vacía de esta ejecución; dentro, las de cada aplicación
try {
  if (process.env.TEST_DATABASE_URL) assertLocalTestDatabase(process.env.TEST_DATABASE_URL);
  if (await step([join(root, 'node_modules/@nestjs/cli/bin/nest.js'), 'build'], { cwd: root })) {
    throw new Error('nest build ha fallado.');
  }
  const url = await prepareDatabase();
  runDir = mkdtempSync(join(tmpdir(), 'topnote-run-'));
  const migrate = `const ds = require(${JSON.stringify(join(root, 'dist/data-source.js'))}).default;
    ds.initialize().then(() => ds.runMigrations()).then(() => ds.destroy())
      .catch((e) => { console.error(e); process.exit(1); });`;
  // data-source.js busca las dependencias desde su carpeta y el .env desde cwd.
  if (await step(['-e', migrate], { cwd: runDir, env: { ...baseEnv(), DATABASE_URL: url } })) {
    throw new Error('Las migraciones han fallado.');
  }
  status = await step(['--test', ...files], { cwd: root, env: { ...baseEnv(), TOPNOTE_TEST_DB: url, TOPNOTE_TEST_TMP: runDir } });
} catch (err) {
  console.error(err.message);
} finally {
  if (runDir) rmSync(runDir, { recursive: true, force: true });
  if (cluster) {
    if (await isRunning(cluster.bin, cluster.data)) await stopCluster(cluster.bin, cluster.data, 'immediate');
    rmSync(cluster.dir, { recursive: true, force: true });
  }
}
process.exit(interrupted ? 130 : status);

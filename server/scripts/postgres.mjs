/**
 * Clústeres de Postgres propios, para las pruebas y para el uso en local.
 * Nunca toca un servicio ni una base que ya existan: crea su carpeta de datos
 * con initdb y solo escucha en 127.0.0.1.
 */
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { delimiter, join } from 'node:path';

const exe = (name) => (process.platform === 'win32' ? `${name}.exe` : name);

/** Carpeta con initdb y pg_ctl: PG_BIN, el PATH o las rutas habituales. */
export function findPgBin() {
  const dirs = [
    process.env.PG_BIN,
    ...(process.env.PATH ?? '').split(delimiter),
    '/opt/homebrew/bin',
    '/usr/local/bin',
    '/opt/homebrew/opt/postgresql@17/bin',
    '/usr/local/opt/postgresql@17/bin',
    '/usr/lib/postgresql/17/bin',
    'C:\\Program Files\\PostgreSQL\\17\\bin',
  ];
  return dirs.find((d) => d && existsSync(join(d, exe('initdb'))) && existsSync(join(d, exe('pg_ctl')))) ?? null;
}

let detached = false;

/** Saca initdb y pg_ctl del grupo de la terminal: un Ctrl+C no los corta a medias. */
export function isolateFromTerminalSignals() {
  detached = process.platform !== 'win32';
}

function run(bin, name, args) {
  return new Promise((ok, fail) => {
    const env = { ...process.env, LC_ALL: 'C' };
    const child = spawn(join(bin, exe(name)), args, { env, detached, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('error', (err) => fail(new Error(`${name} ha fallado: ${err.message}`)));
    // El servidor que arranca pg_ctl hereda las tuberías: hay que soltarlas.
    if (name === 'pg_ctl') {
      child.on('exit', () => { child.stdout.destroy(); child.stderr.destroy(); });
    }
    child.on('close', (code, signal) =>
      (code === 0 ? ok(stdout) : fail(new Error(`${name} ha fallado: ${stderr || signal || `código ${code}`}`))));
  });
}

/** Sin `password`, cualquier conexión desde este equipo entra sin ella. */
export async function initCluster(bin, dataDir, { user, password }) {
  const args = ['-D', dataDir, '-U', user, '--encoding=UTF8', '--locale=C'];
  const pwfile = `${dataDir}.pw`;
  if (password) {
    writeFileSync(pwfile, password, { mode: 0o600 });
    args.push('--auth=scram-sha-256', `--pwfile=${pwfile}`);
  } else {
    args.push('--auth=trust');
  }
  try {
    await run(bin, 'initdb', args);
  } finally {
    rmSync(pwfile, { force: true });
  }
}

export function startCluster(bin, dataDir, port, extra = []) {
  const settings = ['listen_addresses=127.0.0.1', `port=${port}`, 'unix_socket_directories=', ...extra];
  return run(bin, 'pg_ctl', [
    '-D', dataDir, '-l', join(dataDir, 'postgres.log'), '-w',
    '-o', settings.map((s) => `-c ${s}`).join(' '), 'start',
  ]);
}

export function stopCluster(bin, dataDir, mode = 'fast') {
  return run(bin, 'pg_ctl', ['-D', dataDir, '-m', mode, '-w', 'stop']);
}

export async function isRunning(bin, dataDir) {
  try {
    await run(bin, 'pg_ctl', ['-D', dataDir, 'status']);
    return true;
  } catch {
    return false;
  }
}

/** Puerto en el que escucha de verdad un clúster arrancado. */
export function runningPort(dataDir) {
  return Number(readFileSync(join(dataDir, 'postmaster.pid'), 'utf8').split('\n')[3]);
}

const realPath = (p) => {
  try {
    return realpathSync(p);
  } catch {
    return p;
  }
};

/**
 * Crea la base si no existe. `url` apunta a la base que se quiere. Con
 * `dataDir`, antes comprueba que quien contesta es el clúster de esa carpeta.
 */
export async function ensureDatabase(url, dataDir) {
  const { Client } = createRequire(import.meta.url)('pg');
  const admin = new URL(url);
  const name = admin.pathname.slice(1);
  admin.pathname = '/postgres';
  const client = new Client({ connectionString: admin.href, connectionTimeoutMillis: 10_000 });
  await client.connect();
  try {
    if (dataDir) {
      const { rows } = await client.query('SHOW data_directory');
      if (realPath(rows[0].data_directory) !== realPath(dataDir)) {
        throw new Error(`el servidor de ese puerto usa otra carpeta de datos (${rows[0].data_directory}).`);
      }
    }
    const found = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    if (!found.rowCount) await client.query(`CREATE DATABASE "${name}"`);
  } finally {
    await client.end();
  }
}

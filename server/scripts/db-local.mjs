/**
 * Base de datos local para usar el modo completo sin Supabase.
 *
 *   npm run db:local        crea (la primera vez) y arranca
 *   npm run db:local:stop   la para
 *
 * Los datos quedan en server/.pgdata, fuera de git. Para empezar de cero, para
 * la base y borra esa carpeta. Con la base arrancada, el puerto es el suyo,
 * diga lo que diga TOPNOTE_DB_PORT.
 */
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ensureDatabase, findPgBin, initCluster, isRunning, runningPort, startCluster, stopCluster,
} from './postgres.mjs';

const dataDir = fileURLToPath(new URL('../.pgdata', import.meta.url));
const wanted = Number(process.env.TOPNOTE_DB_PORT ?? 54329);

const assertPortFree = (port) => new Promise((ok, fail) => {
  const server = createServer()
    .once('error', (err) => fail(new Error(err.code === 'EADDRINUSE'
      ? `El puerto ${port} está ocupado por otro programa. Elige otro con TOPNOTE_DB_PORT.`
      : `No puedo usar el puerto ${port}: ${err.message}`)))
    .listen(port, '127.0.0.1', () => server.close(ok));
});

async function main() {
  const bin = findPgBin();
  if (!bin) throw new Error('No encuentro initdb ni pg_ctl. Instala PostgreSQL o indica su carpeta en PG_BIN.');

  if (process.argv[2] === 'stop') {
    if (existsSync(dataDir) && await isRunning(bin, dataDir)) {
      await stopCluster(bin, dataDir);
      console.log('Base de datos local parada.');
    } else {
      console.log('La base de datos local no estaba arrancada.');
    }
    return;
  }

  if (!existsSync(join(dataDir, 'PG_VERSION'))) await initCluster(bin, dataDir, { user: 'topnote' });
  let port = wanted;
  if (await isRunning(bin, dataDir)) {
    port = runningPort(dataDir);
    if (process.env.TOPNOTE_DB_PORT && port !== wanted) {
      console.warn(`La base local ya está arrancada en el puerto ${port}; para cambiarlo, párala antes.`);
    }
  } else {
    await assertPortFree(port);
    await startCluster(bin, dataDir, port);
  }

  const url = `postgresql://topnote@127.0.0.1:${port}/topnote_dev`;
  try {
    await ensureDatabase(url, dataDir);
  } catch (err) {
    throw new Error(`No puedo confirmar que en 127.0.0.1:${port} esté la base local; no he creado nada: ${err.message}`);
  }
  console.log(`Base de datos local en marcha.\nDATABASE_URL=${url}`);
}

try {
  await main();
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
}

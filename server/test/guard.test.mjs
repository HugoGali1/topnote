/* RF-56: las pruebas se niegan a tocar una base que no sea local y de pruebas. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { startApp } from './lib/app.mjs';
import { assertLocalTestDatabase } from './lib/guard.mjs';

const REMOTE = 'postgresql://u:secreto@db.example.com:6543/topnote_test';

test('admite bases locales con nombre de pruebas', () => {
  for (const url of [
    'postgresql://u:p@127.0.0.1:5999/topnote_test',
    'postgres://u@localhost/topnote_test_dos',
    'postgresql://u@[::1]:5999/topnote_test',
    'postgresql:///topnote_test?host=/tmp/carpeta',
  ]) {
    assert.equal(assertLocalTestDatabase(url), url);
  }
});

test('se niega con cualquier otra', () => {
  for (const url of [
    REMOTE,
    'postgresql://u@192.168.1.10/topnote_test',
    'postgresql://u@localhost.example.com/topnote_test',
    'postgresql://u@127.0.0.1.example.com/topnote_test',
    'postgresql://127.0.0.1@db.example.com/topnote_test',
    'postgresql://u@127.0.0.1/topnote_test?host=db.example.com',
    'postgresql://u@127.0.0.1/topnote_test?hostaddr=203.0.113.9',
    'postgresql://u@localhost/topnote_test?dbname=postgres',
    'postgresql:///topnote_test?host=db.example.com',
    'postgresql:///topnote_test?host=/tmp/x&host=db.example.com',
    'postgresql://u@localhost,db.example.com/topnote_test',
    'postgresql://u@localhost:5432,db.example.com:5432/topnote_test',
    'postgresql:///topnote_test',
    'postgresql://u@127.0.0.1/postgres',
    'postgresql://u@127.0.0.1/topnote_dev',
    'postgresql://u@127.0.0.1/topnote_testigo',
    'postgresql://u@127.0.0.1',
    'mysql://u@127.0.0.1/topnote_test',
    'socket:/tmp?db=topnote_test',
    '',
    undefined,
  ]) {
    assert.throws(() => assertLocalTestDatabase(url), /se niegan/, String(url));
  }
});

test('el mensaje no repite la dirección ni su contraseña', () => {
  assert.throws(() => assertLocalTestDatabase(REMOTE), (e) => !/secreto|example/.test(e.message));
});

test('la aplicación de pruebas no llega a arrancar contra una base remota', async () => {
  await assert.rejects(startApp({ DATABASE_URL: REMOTE }), /se niegan/);
});

test('npm test se niega antes de compilar o conectar', () => {
  const run = spawnSync(process.execPath, [fileURLToPath(new URL('run.mjs', import.meta.url))], {
    env: { PATH: process.env.PATH, TEST_DATABASE_URL: REMOTE },
    encoding: 'utf8',
    timeout: 20_000,
  });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /se niegan/);
  assert.doesNotMatch(run.stdout + run.stderr, /secreto/);
});

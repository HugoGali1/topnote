/* La restricción del historial sobre una base que ya tenía consultas repetidas. */
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { connectDb, databaseUrl } from './lib/app.mjs';
import { assertLocalTestDatabase } from './lib/guard.mjs';

const require = createRequire(import.meta.url);
const { Client } = require('pg');
const { DataSource } = require('typeorm');

test('RF-53: la migración limpia las repetidas, se aplica y se revierte', async () => {
  const admin = await connectDb();
  const name = `topnote_test_mig_${randomBytes(4).toString('hex')}`;
  await admin.query(`CREATE DATABASE ${name}`);
  const url = new URL(databaseUrl());
  url.pathname = `/${name}`;
  const options = { type: 'postgres', url: assertLocalTestDatabase(url.href), migrationsTableName: 'migrations' };
  const all = ['1787520000000-BaselineSchema', '1787520001000-AuthHardening', '1787520002000-HistoryUniqueQuery']
    .map((file) => require(`../dist/migrations/${file}.js`))
    .flatMap((module) => Object.values(module));
  const before = new DataSource({ ...options, migrations: all.slice(0, 2) });
  const source = new DataSource({ ...options, migrations: all });
  const db = new Client({ connectionString: url.href });
  try {
    await before.initialize();
    await before.runMigrations();
    await db.connect();
    const [a, b] = [randomUUID(), randomUUID()];
    const add = (user, query, at) => db.query(
      'INSERT INTO history (user_id, query, created_at) VALUES ($1, $2, $3)', [user, query, at],
    );
    await add(a, 'fresco', '2026-01-01');
    await add(a, 'fresco', '2026-03-01');
    await add(a, 'fresco', '2026-03-01');
    await add(a, 'dulce', '2026-02-01');
    await add(b, 'fresco', '2026-01-01');

    await source.initialize();
    await source.runMigrations();
    const rows = async () => (await db.query(
      "SELECT user_id, query, to_char(created_at, 'YYYY-MM-DD') AS day FROM history ORDER BY day, user_id, query",
    )).rows.map((r) => [r.user_id === a ? 'a' : 'b', r.query, r.day]);
    const expected = [['b', 'fresco', '2026-01-01'], ['a', 'dulce', '2026-02-01'], ['a', 'fresco', '2026-03-01']];
    assert.deepEqual(await rows(), expected);
    await assert.rejects(add(a, 'dulce', '2026-04-01'), { code: '23505' });

    await source.undoLastMigration();
    await add(a, 'dulce', '2026-04-01');
    await source.runMigrations();
    assert.equal((await rows()).length, 3);
  } finally {
    await db.end().catch(() => {});
    for (const s of [before, source]) if (s.isInitialized) await s.destroy();
    await admin.query(`DROP DATABASE ${name}`);
    await admin.end();
  }
});

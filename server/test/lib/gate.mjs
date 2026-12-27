/**
 * Puertas para forzar el orden de peticiones simultáneas. La conexión de la
 * prueba retiene un bloqueo; cuando las peticiones están esperando detrás de
 * él, lo suelta.
 */
import { randomInt } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';

/** Cuántas conexiones esperan, directa o indirectamente, a la de la prueba. */
const WAITING = `
  WITH RECURSIVE waiting(pid) AS (
    SELECT pid FROM pg_stat_activity WHERE pg_backend_pid() = ANY(pg_blocking_pids(pid))
    UNION
    SELECT a.pid FROM pg_stat_activity a JOIN waiting w ON w.pid = ANY(pg_blocking_pids(a.pid))
  )
  SELECT count(*)::int AS n FROM waiting`;

export function gates(db) {
  const waiting = async () => {
    await db.query('SELECT pg_stat_clear_snapshot()');
    return (await db.query(WAITING)).rows[0].n;
  };

  /** Hasta que esperen `count`, o `until()` sea cierto. */
  async function queued(count, until = () => false) {
    for (let i = 0; i < 250; i++) {
      if (until() || await waiting() >= count) return;
      await sleep(20);
    }
    throw new Error(`No han llegado a esperar ${count} conexiones.`);
  }

  /** Retiene las filas de `sql` mientras se encolan las peticiones de `start`. */
  async function rowLock(sql, params, start, count, beforeRelease) {
    await db.query('BEGIN');
    let pending;
    try {
      await db.query(sql, params);
      pending = Promise.all(start());
      await queued(count);
      await beforeRelease?.();
    } finally {
      await db.query('COMMIT');
    }
    return pending;
  }

  /** Para con un disparador las escrituras en `table` de la fila `[columna, valor]`. */
  async function arm(table, operation, [column, value]) {
    const key = randomInt(1, 2 ** 31 - 1);
    const name = `gate_${key}`;
    await db.query(`CREATE FUNCTION ${name}() RETURNS trigger LANGUAGE plpgsql AS
      $$ BEGIN PERFORM pg_advisory_xact_lock(${key}); RETURN NEW; END $$`);
    await db.query(`CREATE TRIGGER ${name} BEFORE ${operation} ON ${table} FOR EACH ROW
      WHEN (NEW.${column} = ${db.escapeLiteral(value)}) EXECUTE FUNCTION ${name}()`);
    await db.query('SELECT pg_advisory_lock($1)', [key]);
    let held = true;
    const release = async () => {
      if (held) await db.query('SELECT pg_advisory_unlock($1)', [key]);
      held = false;
    };
    const drop = async () => {
      await release();
      await db.query(`DROP TRIGGER ${name} ON ${table}`);
      await db.query(`DROP FUNCTION ${name}()`);
    };
    return { release, drop };
  }

  async function hold(table, operation, row, start, count) {
    const door = await arm(table, operation, row);
    try {
      const pending = Promise.all(start());
      await queued(count);
      await door.release();
      return await pending;
    } finally {
      await door.drop();
    }
  }

  /**
   * `first` se queda a mitad de escribir; `second` corre entonces, hasta acabar
   * o hasta quedarse esperando a la primera.
   */
  async function overlap(table, operation, userId, first, second) {
    const door = await arm(table, operation, ['user_id', userId]);
    try {
      const one = first();
      await queued(1);
      let done = false;
      const two = second().finally(() => { done = true; });
      await queued(2, () => done);
      await door.release();
      return await Promise.all([one, two]);
    } finally {
      await door.drop();
    }
  }

  return { rowLock, hold, overlap };
}

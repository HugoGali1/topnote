import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Una fila de historial por usuario y consulta. Antes de crear la restricción
 * se borran las repetidas que ya hubiera, dejando la más reciente.
 */
export class HistoryUniqueQuery1787520002000 implements MigrationInterface {
  name = 'HistoryUniqueQuery1787520002000';

  public async up(q: QueryRunner): Promise<void> {
    // Que no entre otra repetida entre el borrado y la restricción.
    await q.query(`LOCK TABLE "history" IN SHARE ROW EXCLUSIVE MODE`);
    await q.query(`
      DELETE FROM "history" WHERE "id" IN (
        SELECT "id" FROM (
          SELECT "id", row_number() OVER (
            PARTITION BY "user_id", "query" ORDER BY "created_at" DESC, "id" DESC
          ) AS "position"
          FROM "history"
        ) AS "ranked"
        WHERE "position" > 1
      )
    `);
    await q.query(`
      ALTER TABLE "history"
        ADD CONSTRAINT "UQ_history_user_query" UNIQUE ("user_id", "query")
    `);
  }

  /** Quita la restricción; las repetidas borradas no vuelven. */
  public async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "history" DROP CONSTRAINT IF EXISTS "UQ_history_user_query"`);
  }
}

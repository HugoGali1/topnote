import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Favorite } from './favorite.entity';
import { withLiveUser } from '../common/with-live-user';

@Injectable()
export class FavoritesService {
  constructor(
    @InjectRepository(Favorite) private readonly repo: Repository<Favorite>,
  ) {}

  async listIds(userId: string): Promise<string[]> {
    const rows = await this.repo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      select: { perfumeId: true },
    });
    return rows.map((r) => r.perfumeId);
  }

  async add(userId: string, perfumeId: string): Promise<void> {
    await this.insertMissing(userId, [perfumeId]);
  }

  async remove(userId: string, perfumeId: string): Promise<void> {
    await this.repo.delete({ userId, perfumeId });
  }

  /**
   * Inserta en masa. Es idempotente, también con dos llamadas a la vez.
   * Devuelve cuántos eran nuevos.
   */
  async bulkAdd(userId: string, perfumeIds: string[]): Promise<number> {
    const unique = Array.from(new Set(perfumeIds.filter(Boolean)));
    if (!unique.length) return 0;
    return this.insertMissing(userId, unique);
  }

  /**
   * Lo que ya existe lo descarta la restricción única (usuario, perfume). Los
   * ids van ordenados: cada inserción espera a las filas sin confirmar de otra
   * y, en distinto orden, dos copias se interbloquearían.
   */
  private insertMissing(userId: string, perfumeIds: string[]): Promise<number> {
    const sorted = [...perfumeIds].sort();
    return withLiveUser(this.repo.manager, userId, async (em) => {
      const result = await em.createQueryBuilder()
        .insert()
        .into(Favorite)
        .values(sorted.map((perfumeId) => ({ userId, perfumeId })))
        .orIgnore()
        .returning('id')
        .updateEntity(false)
        .execute();
      return (result.raw as unknown[]).length;
    });
  }
}

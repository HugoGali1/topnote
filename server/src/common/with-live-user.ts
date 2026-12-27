import { UnauthorizedException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { User } from '../users/user.entity';

/**
 * Escribe datos de una cuenta sin cruzarse con su borrado: la fila del usuario
 * queda bloqueada en modo compartido hasta confirmar, así que el borrado ocurre
 * antes (y aquí ya no hay usuario) o después (y se lleva lo escrito).
 */
export function withLiveUser<T>(
  manager: EntityManager, userId: string, work: (em: EntityManager) => Promise<T>,
): Promise<T> {
  return manager.transaction(async (em) => {
    const user = await em.findOne(User, {
      where: { id: userId }, lock: { mode: 'pessimistic_read' },
    });
    if (!user) throw new UnauthorizedException();
    return work(em);
  });
}

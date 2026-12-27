import { ConflictException } from '@nestjs/common';

/**
 * Para `.catch()`: comprobar antes de escribir no basta con dos a la vez; la
 * que pierde choca con la restricción única y recibe el aviso de siempre.
 */
export const conflictOnDuplicate = (message: string) => (err: unknown): never => {
  if ((err as { code?: string }).code === '23505') throw new ConflictException(message);
  throw err;
};

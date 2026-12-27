import { ConflictException } from '@nestjs/common';

/** La sesión vive en cookies compartidas: otra pestaña puede haberla cambiado. */
export function assertSameAccount(userId: string, expected: string | undefined): void {
  if (expected && expected !== userId) {
    throw new ConflictException('La sesión es de otra cuenta.');
  }
}

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, LessThan, Repository } from 'typeorm';
import { randomBytes, createHash, randomUUID } from 'crypto';
import { RefreshToken } from './refresh-token.entity';
import { AuthToken, AuthTokenPurpose } from './auth-token.entity';
import { User } from '../users/user.entity';
import { parseDuration } from '../common/duration';

export interface TokenContext {
  userAgent?: string | null;
  ip?: string | null;
}

export interface IssuedRefreshToken {
  token: string;      // valor en claro — solo viaja a la cookie, nunca se guarda
  expiresAt: Date;
  familyId: string;
}

/** Se lanza cuando alguien presenta un refresh token ya rotado (robo probable). */
export class RefreshTokenReuseError extends Error {}
/** Token inexistente, caducado o revocado individualmente. */
export class RefreshTokenInvalidError extends Error {}
/** Otra petición simultánea lo ha rotado mientras esta esperaba su turno. */
export class RefreshTokenConcurrentError extends Error {}

const sha256 = (raw: string) => createHash('sha256').update(raw).digest('hex');

@Injectable()
export class TokensService {
  private readonly log = new Logger('TokensService');
  private readonly refreshTtlMs: number;

  constructor(
    @InjectRepository(RefreshToken) private readonly refresh: Repository<RefreshToken>,
    @InjectRepository(AuthToken) private readonly authTokens: Repository<AuthToken>,
    config: ConfigService,
  ) {
    this.refreshTtlMs = parseDuration(
      config.get<string>('REFRESH_TOKEN_TTL'), 30 * 86_400_000,   // 30 días
    );
  }

  /* ---------------- turno por usuario ---------------- */

  /**
   * Transacción con la fila del usuario bloqueada. Todo lo que abre, rota o
   * cierra sesiones pasa por aquí, así que no se cruzan: una renovación ocurre
   * entera antes de «cerrar todas» (que la revoca) o entera después (y ya la
   * encuentra revocada). Orden de bloqueo: primero el usuario, luego el resto.
   */
  withUserLock<T>(
    userId: string, work: (em: EntityManager, user: User | null) => Promise<T>,
  ): Promise<T> {
    return this.refresh.manager.transaction(async (em) => {
      const user = await em.findOne(User, {
        where: { id: userId }, lock: { mode: 'pessimistic_write' },
      });
      return work(em, user);
    });
  }

  /* ---------------- refresh tokens ---------------- */

  /** Crea un refresh token nuevo. Sin `familyId` arranca una familia (= login nuevo). */
  async issueRefresh(
    userId: string, ctx: TokenContext = {}, familyId?: string,
    em: EntityManager = this.refresh.manager,
  ): Promise<IssuedRefreshToken> {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + this.refreshTtlMs);
    const family = familyId ?? randomUUID();
    await em.save(em.create(RefreshToken, {
      userId,
      tokenHash: sha256(token),
      familyId: family,
      expiresAt,
      userAgent: (ctx.userAgent ?? null)?.slice(0, 255) ?? null,
      ip: (ctx.ip ?? null)?.slice(0, 64) ?? null,
    }));
    return { token, expiresAt, familyId: family };
  }

  /**
   * Rota un refresh token: revoca el presentado y emite uno nuevo en la misma
   * familia. Devuelve el usuario tal como estaba con el turno cogido, para que
   * el access token no herede una generación posterior a un «cerrar todas».
   *
   * Un token ya revocado al llegar la petición es una reutilización — señal de
   * robo — y tumbamos la familia entera. Si al llegar estaba vivo y otra
   * petición lo ha rotado mientras esta esperaba, son dos a la vez: no se
   * emite nada y la familia sigue. No hay margen de tiempo.
   */
  async rotate(
    rawToken: string, ctx: TokenContext = {},
  ): Promise<{ user: User; issued: IssuedRefreshToken }> {
    const tokenHash = sha256(rawToken);
    const seen = await this.refresh.findOne({ where: { tokenHash } });
    if (!seen) throw new RefreshTokenInvalidError('Refresh token desconocido.');

    const outcome = await this.withUserLock(seen.userId, async (em, user) => {
      const current = await em.findOne(RefreshToken, {
        where: { tokenHash }, lock: { mode: 'pessimistic_write' },
      });
      if (!current || !user) return new RefreshTokenInvalidError('Refresh token desconocido.');

      if (current.revokedAt) {
        if (!seen.revokedAt) {
          return current.replacedByHash
            ? new RefreshTokenConcurrentError('Sesión ya renovada por otra petición.')
            : new RefreshTokenInvalidError('Sesión cerrada.');
        }
        this.log.warn(
          `Reutilización de refresh token detectada (usuario ${current.userId}). ` +
          `Se revoca la familia ${current.familyId} entera.`,
        );
        // Se devuelve el error en vez de lanzarlo: lanzarlo desharía la revocación.
        await this.revokeFamily(current.familyId, em);
        return new RefreshTokenReuseError('Refresh token ya utilizado.');
      }
      if (current.expiresAt.getTime() <= Date.now()) {
        return new RefreshTokenInvalidError('Refresh token caducado.');
      }

      const issued = await this.issueRefresh(current.userId, ctx, current.familyId, em);
      current.revokedAt = new Date();
      current.replacedByHash = sha256(issued.token);
      await em.save(current);
      return { user, issued };
    });

    if (outcome instanceof Error) throw outcome;
    return outcome;
  }

  /** Cierra la sesión de ese navegador: toda la familia, por si rotaba a la vez. */
  async revokeByToken(rawToken: string): Promise<void> {
    const row = await this.refresh.findOne({ where: { tokenHash: sha256(rawToken) } });
    if (!row) return;
    await this.withUserLock(row.userId, (em) => this.revokeFamily(row.familyId, em));
  }

  async revokeFamily(familyId: string, em: EntityManager = this.refresh.manager): Promise<void> {
    await em.createQueryBuilder()
      .update(RefreshToken)
      .set({ revokedAt: new Date() })
      .where('family_id = :familyId AND revoked_at IS NULL', { familyId })
      .execute();
  }

  /** Llamar siempre con el turno del usuario cogido (`withUserLock`). */
  async revokeAllForUser(userId: string, em: EntityManager): Promise<void> {
    await em.createQueryBuilder()
      .update(RefreshToken)
      .set({ revokedAt: new Date() })
      .where('user_id = :userId AND revoked_at IS NULL', { userId })
      .execute();
  }

  /** Sesiones vivas del usuario, para la pantalla "dispositivos conectados". */
  async listActiveSessions(userId: string): Promise<RefreshToken[]> {
    return this.refresh.createQueryBuilder('t')
      .where('t.user_id = :userId', { userId })
      .andWhere('t.revoked_at IS NULL')
      .andWhere('t.expires_at > now()')
      .orderBy('t.created_at', 'DESC')
      .getMany();
  }

  /* ---------------- tokens de un solo uso (email) ---------------- */

  /** Devuelve el token en claro; en BD queda solo el hash. */
  async createAuthToken(
    userId: string, purpose: AuthTokenPurpose, ttlMs: number,
  ): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    await this.withUserLock(userId, async (em) => {
      // Un solo token vivo por propósito: pedir otro reset invalida el anterior.
      await em.createQueryBuilder()
        .update(AuthToken)
        .set({ usedAt: new Date() })
        .where('user_id = :userId AND purpose = :purpose AND used_at IS NULL',
          { userId, purpose })
        .execute();
      await em.save(em.create(AuthToken, {
        userId,
        purpose,
        tokenHash: sha256(token),
        expiresAt: new Date(Date.now() + ttlMs),
      }));
    });
    return token;
  }

  /**
   * Valida y marca como usado en una sola sentencia: si llegan varias a la vez,
   * solo una encuentra la fila sin usar. Devuelve el userId, o null si no sirve.
   */
  async consumeAuthToken(
    rawToken: string, purpose: AuthTokenPurpose,
  ): Promise<string | null> {
    const now = new Date();
    const result = await this.authTokens.createQueryBuilder()
      .update(AuthToken)
      .set({ usedAt: now })
      .where('token_hash = :hash AND purpose = :purpose AND used_at IS NULL AND expires_at > :now',
        { hash: sha256(rawToken), purpose, now })
      .returning('user_id')
      .execute();
    return (result.raw as { user_id: string }[])[0]?.user_id ?? null;
  }

  /** Limpieza de filas muertas; la llama el cron de AuthService. */
  async purgeExpired(): Promise<void> {
    const cutoff = new Date(Date.now() - 7 * 86_400_000);
    await this.refresh.delete({ expiresAt: LessThan(cutoff) });
    await this.authTokens.delete({ expiresAt: LessThan(cutoff) });
  }
}

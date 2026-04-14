import { TRPCError } from '@trpc/server';
import jwt from 'jsonwebtoken';
import { env } from '../../../config/env';
import { withTransaction } from '../../../shared/db';
import { sha256 as hashToken } from '../../../shared/security/encryption';
import { comparePassword, hashPassword } from '../../../shared/security/hashing';
import { publicProcedure, router } from '../../../shared/trpc/trpc';
import { LoginUseCase } from '../domain/LoginUseCase';
import { RegisterUseCase } from '../domain/RegisterUseCase';
import { PostgresUserRepository } from './PostgresUserRepository';
import { loginSchema, registerSchema } from './auth.schema';

const ACCESS_TOKEN_COOKIE = 'access_token';
const REFRESH_TOKEN_COOKIE = 'refresh_token';

const COOKIE_OPTIONS_BASE = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
};

function signAccessToken(userId: string): string {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return jwt.sign({ sub: userId }, env.JWT_ACCESS_SECRET, { expiresIn: env.JWT_ACCESS_EXPIRES_IN } as any);
}

function signRefreshToken(userId: string): string {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return jwt.sign({ sub: userId }, env.JWT_REFRESH_SECRET, { expiresIn: env.JWT_REFRESH_EXPIRES_IN } as any);
}

function parseRefreshExpiry(): Date {
  // Convierte "7d" → Date en 7 días desde ahora
  const match = env.JWT_REFRESH_EXPIRES_IN.match(/^(\d+)([smhd])$/);
  if (!match) return new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const [, num, unit] = match;
  const ms = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[unit as 's'|'m'|'h'|'d']!;
  return new Date(Date.now() + parseInt(num) * ms);
}

const userRepo = new PostgresUserRepository();
const hasher = { hash: hashPassword, compare: comparePassword };

export const authRouter = router({
  /**
   * POST /api/trpc/auth.register
   * Crea una cuenta nueva. Devuelve el perfil (sin datos sensibles).
   */
  register: publicProcedure
    .input(registerSchema)
    .mutation(async ({ input }) => {
      const useCase = new RegisterUseCase(userRepo, hasher);
      const user = await useCase.execute(input);
      return {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        emailVerified: user.emailVerified,
      };
    }),

  /**
   * POST /api/trpc/auth.login
   * Autentica y devuelve cookies httpOnly con access + refresh token.
   */
  login: publicProcedure
    .input(loginSchema)
    .mutation(async ({ input, ctx }) => {
      const useCase = new LoginUseCase(userRepo, hasher);
      const user = await useCase.execute(input);

      const accessToken = signAccessToken(user.id);
      const refreshToken = signRefreshToken(user.id);
      const tokenHash = hashToken(refreshToken);
      const expiresAt = parseRefreshExpiry();

      await withTransaction(async (client) => {
        await userRepo.saveRefreshToken(client, user.id, tokenHash, expiresAt);
      });

      ctx.res.cookie(ACCESS_TOKEN_COOKIE, accessToken, {
        ...COOKIE_OPTIONS_BASE,
        maxAge: 15 * 60 * 1000,          // 15 minutos
      });
      ctx.res.cookie(REFRESH_TOKEN_COOKIE, refreshToken, {
        ...COOKIE_OPTIONS_BASE,
        maxAge: 7 * 24 * 60 * 60 * 1000, // 7 días
        path: '/api/trpc/auth',           // solo enviada a endpoints de auth
      });

      return {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
      };
    }),

  /**
   * POST /api/trpc/auth.refreshToken
   * Rota el refresh token (token rotation): revoca el actual y emite uno nuevo.
   */
  refreshToken: publicProcedure.mutation(async ({ ctx }) => {
    const oldRefreshToken = ctx.req.cookies?.[REFRESH_TOKEN_COOKIE] as string | undefined;
    if (!oldRefreshToken) {
      throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Refresh token ausente' });
    }

    const tokenHash = hashToken(oldRefreshToken);
    const stored = await userRepo.findRefreshToken(tokenHash);

    if (!stored || stored.expiresAt < new Date()) {
      throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Refresh token inválido o expirado' });
    }

    await userRepo.revokeRefreshToken(tokenHash);

    const newAccessToken = signAccessToken(stored.userId);
    const newRefreshToken = signRefreshToken(stored.userId);
    const newTokenHash = hashToken(newRefreshToken);
    const expiresAt = parseRefreshExpiry();

    await withTransaction(async (client) => {
      await userRepo.saveRefreshToken(client, stored.userId, newTokenHash, expiresAt);
    });

    ctx.res.cookie(ACCESS_TOKEN_COOKIE, newAccessToken, {
      ...COOKIE_OPTIONS_BASE,
      maxAge: 15 * 60 * 1000,
    });
    ctx.res.cookie(REFRESH_TOKEN_COOKIE, newRefreshToken, {
      ...COOKIE_OPTIONS_BASE,
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: '/api/trpc/auth',
    });

    return { ok: true };
  }),

  /**
   * POST /api/trpc/auth.logout
   * Revoca el refresh token y borra ambas cookies.
   */
  logout: publicProcedure.mutation(async ({ ctx }) => {
    const refreshToken = ctx.req.cookies?.[REFRESH_TOKEN_COOKIE] as string | undefined;
    if (refreshToken) {
      const tokenHash = hashToken(refreshToken);
      await userRepo.revokeRefreshToken(tokenHash).catch(() => {
        // No lanzar error si el token ya no existe
      });
    }

    ctx.res.clearCookie(ACCESS_TOKEN_COOKIE, COOKIE_OPTIONS_BASE);
    ctx.res.clearCookie(REFRESH_TOKEN_COOKIE, { ...COOKIE_OPTIONS_BASE, path: '/api/trpc/auth' });

    return { ok: true };
  }),

  /**
   * GET /api/trpc/auth.me
   * Devuelve el perfil del usuario autenticado.
   */
  me: publicProcedure.query(async ({ ctx }) => {
    if (!ctx.userId) {
      return null;
    }
    const user = await userRepo.findById(ctx.userId);
    if (!user) return null;
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      emailVerified: user.emailVerified,
      isPlatformAdmin: user.isPlatformAdmin,
    };
  }),
});

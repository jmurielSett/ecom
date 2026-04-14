import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env';

interface AccessTokenPayload {
  sub: string;   // userId
  iat: number;
  exp: number;
}

/**
 * Lee el access token de la cookie httpOnly `access_token`.
 * Si el token existe y es válido, adjunta `req.userId`.
 * Si no existe o es inválido, `req.userId` queda como `null`
 * — las rutas protegidas son las que exigen que no sea null.
 */
export function authMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  const token = req.cookies?.access_token as string | undefined;

  if (!token) {
    (req as Request & { userId: string | null }).userId = null;
    return next();
  }

  try {
    const payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
    (req as Request & { userId: string | null }).userId = payload.sub;
  } catch {
    (req as Request & { userId: string | null }).userId = null;
  }

  next();
}

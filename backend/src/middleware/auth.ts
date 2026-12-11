import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { UserRole } from '../services/authService.js';

export interface AuthTokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  iat?: number | undefined;
  exp?: number | undefined;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthTokenPayload;
    }
  }
}

const JWT_SECRET = process.env.JWT_SECRET || 'test-secret-key';

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;

  if (!authHeader || typeof authHeader !== 'string') {
    res.status(401).json({ error: 'Missing Authorization header' });
    return;
  }

  const parts = authHeader.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0] !== 'Bearer' || !parts[1]) {
    res.status(401).json({ error: 'Malformed Authorization header' });
    return;
  }

  const token = parts[1];

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as jwt.JwtPayload;

    if (
      typeof decoded.sub !== 'string' ||
      typeof decoded.email !== 'string' ||
      (decoded.role !== 'USER' && decoded.role !== 'ADMIN')
    ) {
      res.status(401).json({ error: 'Invalid token payload' });
      return;
    }

    const payload: AuthTokenPayload = {
      sub: decoded.sub,
      email: decoded.email,
      role: decoded.role,
    };

    if (typeof decoded.iat === 'number') {
      payload.iat = decoded.iat;
    }

    if (typeof decoded.exp === 'number') {
      payload.exp = decoded.exp;
    }

    req.user = payload;

    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

export const authenticate = requireAuth;

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({ error: 'Forbidden: insufficient permissions' });
      return;
    }

    next();
  };
}

export const requireAdmin = requireRole('ADMIN');
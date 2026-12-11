// src/utils/jwt.ts
import jwt,{type SignOptions} from 'jsonwebtoken';

export type UserRole = 'USER' | 'ADMIN';

export interface AuthTokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  iat?: number | undefined;
  exp?: number | undefined;
}

const JWT_SECRET = process.env.JWT_SECRET || 'test-secret-key';

function resolveJwtExpiresIn(): SignOptions['expiresIn'] {
  const raw = process.env.JWT_EXPIRES_IN?.trim();
  if (!raw) {
    return '1h';
  }
  const numeric = Number(raw);
  if (!Number.isNaN(numeric) && Number.isFinite(numeric)) {
    return numeric;
  }
  return raw as SignOptions['expiresIn'];
}

export function signToken(payload: { sub: string; email: string; role: UserRole }): string {
const expiresIn = resolveJwtExpiresIn();
  const signOptions: SignOptions = expiresIn !== undefined ? { expiresIn } : {};
  return jwt.sign(payload, JWT_SECRET, signOptions);
}

export function verifyToken(token: string): AuthTokenPayload | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as jwt.JwtPayload;

    if (
      typeof decoded.sub !== 'string' ||
      typeof decoded.email !== 'string' ||
      (decoded.role !== 'USER' && decoded.role !== 'ADMIN')
    ) {
      return null;
    }

    return {
      sub: decoded.sub,
      email: decoded.email,
      role: decoded.role,
      iat: decoded.iat,
      exp: decoded.exp,
    };
  } catch {
    return null;
  }
}
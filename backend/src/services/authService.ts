import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';

export type UserRole = 'USER' | 'ADMIN';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export class AuthError extends Error {
  public readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.name = 'AuthError';
  }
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

// Shared in-memory store for the green-step kata implementation
export const usersStore = new Map<string, UserRecord>();

let userCounter = 1;

export function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function isValidEmail(email: string): boolean {
  const normalized = email.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized);
}

export async function registerUser(input: {
  name: unknown;
  email: unknown;
  password: unknown;
}): Promise<{ user: PublicUser }> {
  if (!isNonEmptyString(input.name) || !isNonEmptyString(input.email) || typeof input.password !== 'string') {
    throw new AuthError(400, 'Name, email, and password are required');
  }

  const trimmedName = input.name.trim();
  const normalizedEmail = normalizeEmail(input.email);

  if (!isValidEmail(normalizedEmail)) {
    throw new AuthError(400, 'Invalid email format');
  }

  if (input.password.length < 8) {
    throw new AuthError(400, 'Password must be at least 8 characters long');
  }

  if (usersStore.has(normalizedEmail)) {
    throw new AuthError(409, 'An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(input.password, 10);
  const id = `usr_${userCounter++}`;

  // Force default USER role even if role: "ADMIN" was supplied in request body
  const newUser: UserRecord = {
    id,
    name: trimmedName,
    email: normalizedEmail,
    passwordHash,
    role: 'USER',
  };

  usersStore.set(normalizedEmail, newUser);

  return { user: toPublicUser(newUser) };
}

export async function loginUser(input: {
  email: unknown;
  password: unknown;
}): Promise<{ token: string; user: PublicUser }> {
  if (!isNonEmptyString(input.email) || typeof input.password !== 'string' || input.password.length === 0) {
    throw new AuthError(400, 'Email and password are required');
  }

  const normalizedEmail = normalizeEmail(input.email);
  const existingUser = usersStore.get(normalizedEmail);

  if (!existingUser) {
    throw new AuthError(401, 'Invalid email or password');
  }

  const isPasswordValid = await bcrypt.compare(input.password, existingUser.passwordHash);
  if (!isPasswordValid) {
    throw new AuthError(401, 'Invalid email or password');
  }

  const expiresIn = resolveJwtExpiresIn();
  const signOptions: SignOptions = expiresIn !== undefined ? { expiresIn } : {};

  const token = jwt.sign(
    {
      sub: existingUser.id,
      email: existingUser.email,
      role: existingUser.role,
    },
    JWT_SECRET,
    signOptions
  );

  return {
    token,
    user: toPublicUser(existingUser),
  };
}
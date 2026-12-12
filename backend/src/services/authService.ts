import { hasDatabaseUrl, pool } from '../db/pool.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { signToken, type UserRole } from '../utils/jwt.js';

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

export interface RegisterInput {
  name: unknown;
  email: unknown;
  password: unknown;
}

export interface LoginInput {
  email: unknown;
  password: unknown;
}

export class AuthError extends Error {
  public readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.name = 'AuthError';
  }
}

interface DbUserRow {
  id: string | number;
  name: string | null;
  email: string;
  password_hash: string;
  role: UserRole;
}

export const usersStore = new Map<string, UserRecord>();
let userCounter = 1;

function getPgErrorCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }
  const err = error as { code?: unknown; cause?: { code?: unknown } };
  if (typeof err.code === 'string') {
    return err.code;
  }
  if (typeof err.cause?.code === 'string') {
    return err.cause.code;
  }
  return undefined;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

function mapRowToUserRecord(row: DbUserRow): UserRecord {
  return {
    id: String(row.id),
    name: row.name ?? '',
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role,
  };
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validateAndNormalizeRegisterInput(input: RegisterInput): {
  name: string;
  email: string;
  password: string;
} {
  if (
    !isNonEmptyString(input.name) ||
    !isNonEmptyString(input.email) ||
    typeof input.password !== 'string'
  ) {
    throw new AuthError(400, 'Name, email, and password are required');
  }

  const name = input.name.trim();
  const email = normalizeEmail(input.email);

  if (!isValidEmail(email)) {
    throw new AuthError(400, 'Invalid email format');
  }

  if (input.password.length < 8) {
    throw new AuthError(400, 'Password must be at least 8 characters long');
  }

  return { name, email, password: input.password };
}

function validateAndNormalizeLoginInput(input: LoginInput): {
  email: string;
  password: string;
} {
  if (
    !isNonEmptyString(input.email) ||
    typeof input.password !== 'string' ||
    input.password.length === 0
  ) {
    throw new AuthError(400, 'Email and password are required');
  }

  return {
    email: normalizeEmail(input.email),
    password: input.password,
  };
}

export async function registerUser(input: RegisterInput): Promise<{ user: PublicUser }> {
  const { name, email, password } = validateAndNormalizeRegisterInput(input);
  const passwordHash = await hashPassword(password);
  const defaultRole: UserRole = 'USER';

  if (!hasDatabaseUrl()) {
    if (usersStore.has(email)) {
      throw new AuthError(409, 'An account with this email already exists');
    }

    const newUser: UserRecord = {
      id: `usr_${userCounter++}`,
      name,
      email,
      passwordHash,
      role: defaultRole,
    };

    usersStore.set(email, newUser);
    return { user: toPublicUser(newUser) };
  }

  try {
    const result = await pool.query<DbUserRow>(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, password_hash, role`,
      [name, email, passwordHash, defaultRole]
    );

    const row = result.rows[0];
    if (!row) {
      throw new AuthError(500, 'Failed to create user');
    }

    return { user: toPublicUser(mapRowToUserRecord(row)) };
  } catch (error) {
    if (getPgErrorCode(error) === '23505') {
      throw new AuthError(409, 'An account with this email already exists');
    }
    throw error;
  }
}

export async function loginUser(input: LoginInput): Promise<{ token: string; user: PublicUser }> {
  const { email, password } = validateAndNormalizeLoginInput(input);

  let existingUser: UserRecord | undefined;

  if (!hasDatabaseUrl()) {
    existingUser = usersStore.get(email);
  } else {
    const result = await pool.query<DbUserRow>(
      `SELECT id, name, email, password_hash, role
       FROM users
       WHERE lower(email) = lower($1)
       LIMIT 1`,
      [email]
    );
    const row = result.rows[0];
    existingUser = row ? mapRowToUserRecord(row) : undefined;
  }

  if (!existingUser) {
    throw new AuthError(401, 'Invalid email or password');
  }

  const passwordMatches = await verifyPassword(password, existingUser.passwordHash);
  if (!passwordMatches) {
    throw new AuthError(401, 'Invalid email or password');
  }

  const token = signToken({
    sub: existingUser.id,
    email: existingUser.email,
    role: existingUser.role,
  });

  return {
    token,
    user: toPublicUser(existingUser),
  };
}
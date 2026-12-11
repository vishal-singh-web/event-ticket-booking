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

export const usersStore = new Map<string, UserRecord>();

let userCounter = 1;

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

  if (usersStore.has(email)) {
    throw new AuthError(409, 'An account with this email already exists');
  }

  const passwordHash = await hashPassword(password);
  const newUser: UserRecord = {
    id: `usr_${userCounter++}`,
    name,
    email,
    passwordHash,
    role: 'USER',
  };

  usersStore.set(email, newUser);

  return { user: toPublicUser(newUser) };
}

export async function loginUser(input: LoginInput): Promise<{ token: string; user: PublicUser }> {
  const { email, password } = validateAndNormalizeLoginInput(input);
  const existingUser = usersStore.get(email);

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
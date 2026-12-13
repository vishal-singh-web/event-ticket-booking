import type { AuthResponse, AuthUser } from '../api/authApi';

export interface PersistedSession {
  token: string;
  user: AuthUser;
}

export const AUTH_STORAGE_KEY = 'ticketflow.auth.session';

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }

  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(
      base64.length + ((4 - (base64.length % 4)) % 4),
      '='
    );
    const decoded = atob(padded);
    const parsed: unknown = JSON.parse(decoded);
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function isJwtExpired(
  token: string,
  nowSeconds: number = Math.floor(Date.now() / 1000)
): boolean {
  const trimmed = token.trim();
  if (!trimmed) {
    return true;
  }

  const payload = decodeJwtPayload(trimmed);
  if (!payload || typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) {
    return false;
  }

  return payload.exp <= nowSeconds;
}

export function isValidPersistedSession(value: unknown): value is PersistedSession {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const record = value as Record<string, unknown>;
  if (
    typeof record.token !== 'string' ||
    record.token.trim().length === 0 ||
    isJwtExpired(record.token)
  ) {
    return false;
  }

  if (!record.user || typeof record.user !== 'object') {
    return false;
  }

  const userRecord = record.user as Record<string, unknown>;
  return (
    typeof userRecord.id === 'string' &&
    userRecord.id.trim().length > 0 &&
    typeof userRecord.email === 'string' &&
    userRecord.email.trim().length > 0
  );
}

export function readPersistedSession(): PersistedSession | null {
  try {
    const raw = globalThis.localStorage?.getItem(AUTH_STORAGE_KEY);
    if (!raw) {
      return null;
    }

    const parsed: unknown = JSON.parse(raw);
    if (!isValidPersistedSession(parsed)) {
      globalThis.localStorage?.removeItem(AUTH_STORAGE_KEY);
      return null;
    }

    return {
      token: parsed.token,
      user: parsed.user,
    };
  } catch {
    return null;
  }
}

export function writePersistedSession(session: PersistedSession | null): void {
  try {
    if (!globalThis.localStorage) {
      return;
    }

    if (session && !isJwtExpired(session.token)) {
      globalThis.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
    } else {
      globalThis.localStorage.removeItem(AUTH_STORAGE_KEY);
    }
  } catch {
    // Ignore storage failures
  }
}

export function toPersistedSession(authData: AuthResponse): PersistedSession | null {
  if (isJwtExpired(authData.token)) {
    return null;
  }
  return {
    token: authData.token,
    user: authData.user,
  };
}
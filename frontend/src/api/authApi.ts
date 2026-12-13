import { apiUrl } from './client';

export interface AuthResponse {
  token: string;
  user: AuthUser;
}
export type UserRole = 'USER' | 'ADMIN';

export interface AuthUser {
  id: string;
  name?:string;
  email: string;
  role?: UserRole;
}
export interface AuthCredentials {
  name?: string;
  email: string;
  password: string;
}

export class AuthApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'AuthApiError';
    this.status = status;
  }
}

async function extractSafeErrorMessage(
  response: Response,
  fallbackMessage: string
): Promise<string> {
  try {
    const data: unknown = await response.json();
    if (data && typeof data === 'object') {
      const record = data as Record<string, unknown>;
      for (const key of ['message', 'error'] as const) {
        const value = record[key];
        if (typeof value === 'string' && value.trim().length > 0) {
          return value.trim();
        }
      }
    }
  } catch {
    // Non-JSON or malformed error response; fall back to safe message
  }

  return fallbackMessage;
}

async function postAuthEndpoint(
  endpoint: '/api/auth/register' | '/api/auth/login',
  credentials: AuthCredentials,
  fallbackByStatus: Record<number, string>,
  defaultFallback: string
): Promise<AuthResponse> {
  let response: Response;

  try {
    const payload: AuthCredentials = {
      email: credentials.email.trim(),
      password: credentials.password,
      ...(credentials.name !== undefined ? { name: credentials.name.trim() } : {}),
    };

    response = await fetch(apiUrl(endpoint), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new AuthApiError(0, 'Network error while connecting. Please try again.');
  }

  if (!response.ok) {
    const fallback = fallbackByStatus[response.status] ?? defaultFallback;
    const safeMessage = await extractSafeErrorMessage(response, fallback);
    throw new AuthApiError(response.status, safeMessage);
  }

  return (await response.json()) as AuthResponse;
}

export function registerUser(credentials: AuthCredentials): Promise<AuthResponse> {
  return postAuthEndpoint(
    '/api/auth/register',
    credentials,
    {
      409: 'An account with this email already exists.',
    },
    'Unable to complete registration. Please check your details.'
  );
}

export function loginUser(credentials: AuthCredentials): Promise<AuthResponse> {
  return postAuthEndpoint(
    '/api/auth/login',
    credentials,
    {
      401: 'Invalid email or password.',
    },
    'Unable to sign in. Please check your details.'
  );
}

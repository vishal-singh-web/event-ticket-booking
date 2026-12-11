export interface AuthRequest {
  body?: Record<string, unknown>;
  headers?: Record<string, string | undefined>;
}

export interface AuthResponse {
  status: number;
  body: Record<string, unknown>;
}

export interface StoredUserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: 'USER' | 'ADMIN';
}

export interface TokenClaims {
  sub?: string;
  email?: string;
  role?: 'USER' | 'ADMIN';
  exp?: number;
}

// Placeholder endpoint handler for POST /api/auth/register (not yet implemented)
export async function handleRegister(_req: AuthRequest): Promise<AuthResponse> {
  return {
    status: 501,
    body: { error: 'Not implemented yet' },
  };
}

// Placeholder endpoint handler for POST /api/auth/login (not yet implemented)
export async function handleLogin(_req: AuthRequest): Promise<AuthResponse> {
  return {
    status: 501,
    body: { error: 'Not implemented yet' },
  };
}

// Test client helper wired to the unimplemented endpoint stubs
export function createAuthTestClient() {
  return {
    async post(path: string, payload: Record<string, unknown>): Promise<AuthResponse> {
      if (path === '/api/auth/register') {
        return handleRegister({ body: payload });
      }
      if (path === '/api/auth/login') {
        return handleLogin({ body: payload });
      }
      return {
        status: 404,
        body: { error: 'Route not found' },
      };
    },

    async debugGetStoredUserByEmail(_email: string): Promise<StoredUserRecord | undefined> {
      return undefined;
    },

    verifyToken(_token: string): TokenClaims {
      throw new Error('Token verification not implemented yet');
    },
  };
}
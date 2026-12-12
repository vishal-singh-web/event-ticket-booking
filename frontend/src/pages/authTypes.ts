export interface AuthUser {
  id: string;
  email: string;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

export interface AuthPageProps {
  onSuccess?: (authData: AuthResponse) => void;
}

export interface RegisterPageProps extends AuthPageProps {
  onSwitchToLogin?: () => void;
}

export interface LoginPageProps extends AuthPageProps {
  onSwitchToRegister?: () => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateCredentials(email: string, password: string): string[] {
  const errors: string[] = [];
  const trimmedEmail = email.trim();

  if (!trimmedEmail) {
    errors.push('Email is required.');
  } else if (!EMAIL_REGEX.test(trimmedEmail)) {
    errors.push('Please enter a valid email address.');
  }

  if (!password) {
    errors.push('Password is required.');
  }

  return errors;
}

export async function extractSafeErrorMessage(
  response: Response,
  fallbackMessage: string
): Promise<string> {
  try {
    const data: unknown = await response.json();
    if (data && typeof data === 'object') {
      const record = data as Record<string, unknown>;
      if (typeof record.message === 'string' && record.message.trim().length > 0) {
        return record.message.trim();
      }
      if (typeof record.error === 'string' && record.error.trim().length > 0) {
        return record.error.trim();
      }
    }
  } catch {
    // Ignore malformed or non-JSON error bodies
  }

  return fallbackMessage;
}
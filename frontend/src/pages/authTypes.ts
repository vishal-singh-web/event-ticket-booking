import type { AuthResponse } from '../api/authApi';

export type { AuthResponse, AuthUser, AuthCredentials } from '../api/authApi';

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
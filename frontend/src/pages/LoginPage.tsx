import { loginUser } from '../api/authApi';
import { AuthCardForm } from '../components/AuthCardForm';
import type { LoginPageProps } from './authTypes';

export function LoginPage({ onSuccess, onSwitchToRegister }: LoginPageProps) {
  return (
    <AuthCardForm
      headingId="login-heading"
      emailInputId="login-email"
      passwordInputId="login-password"
      passwordAutoComplete="current-password"
      submitLabel="Log In"
      submittingLabel="Logging In..."
      footerPrompt="Don't have an account?"
      switchLabel="Register"
      onSwitchView={onSwitchToRegister}
      submitCredentials={loginUser}
      onSuccess={onSuccess}
    />
  );
}
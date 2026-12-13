import { loginUser } from '../api/authApi';
import { AuthCardForm, type DemoCredential } from '../components/AuthCardForm';
import type { LoginPageProps } from './authTypes';

export function LoginPage({ onSuccess, onSwitchToRegister }: LoginPageProps) {
  const LOGIN_DEMO_CREDENTIALS: DemoCredential[] = [
    { role: 'admin', email: 'admin@example.com', password: 'AdminPass123!' },
    { role: 'user', email: 'user@example.com', password: 'UserPass123!' },
  ];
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
      demoCredentials={LOGIN_DEMO_CREDENTIALS}
    />
  );
}
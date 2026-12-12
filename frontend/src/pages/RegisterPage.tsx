import { registerUser } from '../api/authApi';
import { AuthCardForm } from '../components/AuthCardForm';
import type { RegisterPageProps } from './authTypes';

export function RegisterPage({ onSuccess, onSwitchToLogin }: RegisterPageProps) {
  return (
    <AuthCardForm
      headingId="register-heading"
      showNameField
      nameInputId="register-name"
      emailInputId="register-email"
      passwordInputId="register-password"
      passwordAutoComplete="new-password"
      submitLabel="Create Account"
      submittingLabel="Creating Account..."
      footerPrompt="Already have an account?"
      switchLabel="Log In"
      onSwitchView={onSwitchToLogin}
      submitCredentials={registerUser}
      onSuccess={onSuccess}
    />
  );
}
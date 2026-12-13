import { useState, type FormEvent } from 'react';
import {
  AuthApiError,
  type AuthCredentials,
  type AuthResponse,
} from '../api/authApi';
import { validateCredentials } from '../pages/authTypes';

export interface DemoCredential {
  role: string;
  email: string;
  password: string;
}

interface AuthCardFormProps {
  headingId: string;
  showNameField?: boolean;
  nameInputId?: string;
  emailInputId: string;
  passwordInputId: string;
  passwordAutoComplete: 'new-password' | 'current-password';
  submitLabel: string;
  submittingLabel: string;
  footerPrompt: string;
  switchLabel: string;
  onSwitchView?: () => void;
  submitCredentials: (credentials: AuthCredentials) => Promise<AuthResponse>;
  onSuccess?: (authData: AuthResponse) => void;
  demoCredentials?: DemoCredential[];
}

const INPUT_CLASSES =
  'block w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 shadow-xs transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500';

export function AuthCardForm({
  headingId,
  showNameField = false,
  nameInputId = 'auth-name',
  emailInputId,
  passwordInputId,
  passwordAutoComplete,
  submitLabel,
  submittingLabel,
  footerPrompt,
  switchLabel,
  onSwitchView,
  submitCredentials,
  onSuccess,
  demoCredentials,
}: AuthCardFormProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMessages, setErrorMessages] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function handleFillDemo(credential: DemoCredential) {
    if (isSubmitting) {
      return;
    }
    setErrorMessages([]);
    setEmail(credential.email);
    setPassword(credential.password);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const errors: string[] = [];
    if (showNameField && !name.trim()) {
      errors.push('Name is required.');
    }
    errors.push(...validateCredentials(email, password));

    if (errors.length > 0) {
      setErrorMessages(errors);
      return;
    }

    setErrorMessages([]);
    setIsSubmitting(true);

    try {
      const credentials: AuthCredentials = {
        email: email.trim(),
        password,
        ...(showNameField ? { name: name.trim() } : {}),
      };
      const authData = await submitCredentials(credentials);
      onSuccess?.(authData);
    } catch (error) {
      if (error instanceof AuthApiError) {
        setErrorMessages([error.message]);
      } else {
        setErrorMessages(['Unexpected error occurred. Please try again.']);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen w-full items-center justify-center bg-slate-50 px-4 py-12">
      <div className="grid w-full max-w-6xl grid-cols-1 place-items-center gap-6 md:grid-cols-[1fr_minmax(0,28rem)_1fr] md:items-center">
        <div className="hidden md:block" aria-hidden="true" />

        <section
          aria-labelledby={headingId}
          className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-sm"
        >
          <div className="p-6 sm:p-8">
            <img
              src="/banner.png"
              alt="TicketFlow"
              className="my-5 h-40 w-full object-contain"
            />

            {errorMessages.length > 0 && (
              <div
                role="alert"
                className="mb-5 space-y-1 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
              >
                {errorMessages.map((msg) => (
                  <p key={msg} className="font-medium">
                    {msg}
                  </p>
                ))}
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {showNameField && (
                <div>
                  <label
                    htmlFor={nameInputId}
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                  >
                    Name
                  </label>
                  <input
                    id={nameInputId}
                    name="name"
                    type="text"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    disabled={isSubmitting}
                    className={INPUT_CLASSES}
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor={emailInputId}
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Email
                </label>
                <input
                  id={emailInputId}
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={isSubmitting}
                  className={INPUT_CLASSES}
                />
              </div>

              <div>
                <label
                  htmlFor={passwordInputId}
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Password
                </label>
                <input
                  id={passwordInputId}
                  name="password"
                  type="password"
                  autoComplete={passwordAutoComplete}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isSubmitting}
                  className={INPUT_CLASSES}
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="mt-2 inline-flex w-full items-center justify-center rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting ? submittingLabel : submitLabel}
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-slate-600">
              {footerPrompt}{' '}
              <button
                type="button"
                onClick={onSwitchView}
                disabled={isSubmitting}
                className="cursor-pointer font-semibold text-indigo-600 underline-offset-4 hover:text-indigo-500 hover:underline disabled:cursor-not-allowed disabled:opacity-60"
              >
                {switchLabel}
              </button>
            </p>
          </div>
        </section>

        {demoCredentials && demoCredentials.length > 0 ? (
          <aside
            aria-label="Demo Credentials"
            className="w-full max-w-xs rounded-xl border-[3px] border-dotted border-slate-400 bg-slate-50/90 p-4 text-xs text-slate-600 md:col-start-3 md:place-self-center"
          >
            <div className="mb-3 border-b border-dotted border-slate-300 pb-2">
              <h2 className="text-xs font-semibold tracking-wide text-slate-700 uppercase">
                Demo Credentials
              </h2>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Sample accounts for testing.
              </p>
            </div>

            <div className="space-y-2.5">
              {demoCredentials.map((cred) => (
                <div
                  key={cred.email}
                  className="rounded-lg border border-dotted border-slate-300 bg-white p-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-700">
                      {cred.role}
                    </span>
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => handleFillDemo(cred)}
                      className="cursor-pointer rounded border border-slate-300 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Fill
                    </button>
                  </div>
                  <p className="mt-1.5 font-mono text-[11px] text-slate-600">
                    {cred.email}
                  </p>
                  <p className="font-mono text-[11px] text-slate-600">
                    {cred.password}
                  </p>
                </div>
              ))}
            </div>
          </aside>
        ) : (
          <div className="hidden md:block" aria-hidden="true" />
        )}
      </div>
    </main>
  );
}

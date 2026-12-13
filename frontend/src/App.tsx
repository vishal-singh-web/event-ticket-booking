import { useEffect, useState } from 'react';
import type { AuthResponse, AuthUser } from './api/authApi';
import { Navbar, type NavTab } from './components/Navbar';
import { EventsPage } from './pages/EventsPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';

type AuthView = 'login' | 'register';

interface PersistedSession {
  token: string;
  user: AuthUser;
}

const AUTH_STORAGE_KEY = 'ticketflow.auth.session';

function isValidPersistedSession(value: unknown): value is PersistedSession {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const record = value as Record<string, unknown>;
  if (typeof record.token !== 'string' || record.token.trim().length === 0) {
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

function readPersistedSession(): PersistedSession | null {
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

function writePersistedSession(session: PersistedSession | null): void {
  try {
    if (!globalThis.localStorage) {
      return;
    }

    if (session) {
      globalThis.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
    } else {
      globalThis.localStorage.removeItem(AUTH_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or restricted-context failures
  }
}

export function App() {
  const [session, setSession] = useState<PersistedSession | null>(() =>
    readPersistedSession()
  );
  const [authView, setAuthView] = useState<AuthView>('login');
  const [activeTab, setActiveTab] = useState<NavTab>('events');

  useEffect(() => {
    writePersistedSession(session);
  }, [session]);

  function handleAuthSuccess(authData: AuthResponse) {
    setSession({
      token: authData.token,
      user: authData.user,
    });
    setActiveTab('events');
  }

  function handleLogout() {
    setSession(null);
    setAuthView('login');
    setActiveTab('events');
  }

  function handleNavigate(tab: NavTab) {
    if (tab === 'admin' && session?.user.role !== 'ADMIN') {
      setActiveTab('events');
      return;
    }
    setActiveTab(tab);
  }

  if (!session) {
    if (authView === 'register') {
      return (
        <RegisterPage
          onSuccess={handleAuthSuccess}
          onSwitchToLogin={() => setAuthView('login')}
        />
      );
    }

    return (
      <LoginPage
        onSuccess={handleAuthSuccess}
        onSwitchToRegister={() => setAuthView('register')}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Navbar
        user={session.user}
        activeTab={activeTab}
        onNavigate={handleNavigate}
        onLogout={handleLogout}
      />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {activeTab === 'events' ? (
          <EventsPage token={session.token} />
        ) : (
          <section
            aria-labelledby="workspace-heading"
            className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <h1
              id="workspace-heading"
              className="text-xl font-bold tracking-tight text-slate-900"
            >
              {activeTab === 'bookings' ? 'My Bookings' : 'Admin Panel'}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Signed in as {session.user.email}.
            </p>
          </section>
        )}
      </main>
    </div>
  );
}

export default App;
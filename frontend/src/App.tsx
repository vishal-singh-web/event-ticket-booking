import { useEffect, useState } from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useNavigate,
} from 'react-router-dom';
import type { AuthResponse, AuthUser } from './api/authApi';
import { Navbar } from './components/Navbar';
import { EventsPage } from './pages/EventsPage';
import { LoginPage } from './pages/LoginPage';
import { MyBookingsPage } from './pages/MyBookingsPage';
import { RegisterPage } from './pages/RegisterPage';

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

interface AppRoutesProps {
  session: PersistedSession | null;
  onAuthSuccess: (authData: AuthResponse) => void;
  onLogout: () => void;
}

function AppRoutes({ session, onAuthSuccess, onLogout }: AppRoutesProps) {
  const navigate = useNavigate();

  function handleLoginSuccess(authData: AuthResponse) {
    onAuthSuccess(authData);
    navigate('/events', { replace: true });
  }

  function handleSignOut() {
    onLogout();
    navigate('/login', { replace: true });
  }

  if (!session) {
    return (
      <Routes>
        <Route
          path="/login"
          element={
            <LoginPage
              onSuccess={handleLoginSuccess}
              onSwitchToRegister={() => navigate('/register')}
            />
          }
        />
        <Route
          path="/register"
          element={
            <RegisterPage
              onSuccess={handleLoginSuccess}
              onSwitchToLogin={() => navigate('/login')}
            />
          }
        />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Navbar user={session.user} onLogout={handleSignOut} />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <Routes>
          <Route path="/" element={<Navigate to="/events" replace />} />
          <Route
            path="/events"
            element={
              <EventsPage
                token={session.token}
                bookingsHref="/bookings"
                onSeeAllBookings={() => navigate('/bookings')}
              />
            }
          />
          <Route
            path="/bookings"
            element={
              <MyBookingsPage
                token={session.token}
                eventsHref="/events"
                onBrowseEvents={() => navigate('/events')}
              />
            }
          />
          <Route
            path="/admin"
            element={
              session.user.role === 'ADMIN' ? (
                <section
                  aria-labelledby="workspace-heading"
                  className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
                >
                  <h1
                    id="workspace-heading"
                    className="text-xl font-bold tracking-tight text-slate-900"
                  >
                    Admin Panel
                  </h1>
                  <p className="mt-1 text-sm text-slate-600">
                    Signed in as {session.user.email}.
                  </p>
                </section>
              ) : (
                <Navigate to="/events" replace />
              )
            }
          />
          <Route path="*" element={<Navigate to="/events" replace />} />
        </Routes>
      </main>
    </div>
  );
}

export function App() {
  const [session, setSession] = useState<PersistedSession | null>(() =>
    readPersistedSession()
  );

  useEffect(() => {
    writePersistedSession(session);
  }, [session]);

  function handleAuthSuccess(authData: AuthResponse) {
    setSession({
      token: authData.token,
      user: authData.user,
    });
  }

  function handleLogout() {
    setSession(null);
  }

  return (
    <BrowserRouter>
      <AppRoutes
        session={session}
        onAuthSuccess={handleAuthSuccess}
        onLogout={handleLogout}
      />
    </BrowserRouter>
  );
}

export default App;
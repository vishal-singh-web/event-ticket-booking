import { useCallback, useEffect, useState } from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import type { AuthResponse } from './api/authApi';
import { Navbar } from './components/Navbar';
import { AdminPage } from './pages/AdminPage';
import { EventsPage } from './pages/EventsPage';
import { LoginPage } from './pages/LoginPage';
import { MyBookingsPage } from './pages/MyBookingsPage';
import { RegisterPage } from './pages/RegisterPage';
import {
  isJwtExpired,
  readPersistedSession,
  toPersistedSession,
  writePersistedSession,
  type PersistedSession,
} from './utils/authSession';

interface AppRoutesProps {
  session: PersistedSession | null;
  onAuthSuccess: (authData: AuthResponse) => void;
  onLogout: () => void;
  onSessionExpired: () => void;
}

function AppRoutes({
  session,
  onAuthSuccess,
  onLogout,
  onSessionExpired,
}: AppRoutesProps) {
  const navigate = useNavigate();
  const location = useLocation();

  const hasValidSession =
    session !== null &&
    session.token.trim().length > 0 &&
    !isJwtExpired(session.token);

  useEffect(() => {
    if (session && isJwtExpired(session.token)) {
      onSessionExpired();
    }
  }, [session, location.pathname, onSessionExpired]);

  function handleLoginSuccess(authData: AuthResponse) {
    onAuthSuccess(authData);
    navigate('/events', { replace: true });
  }

  function handleSignOut() {
    onLogout();
    navigate('/login', { replace: true });
  }

  function handleExpired() {
    onSessionExpired();
    navigate('/login', { replace: true, state: { from: location.pathname } });
  }

  if (!hasValidSession) {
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
                onUnauthorized={handleExpired}
              />
            }
          />
          <Route
            path="/admin"
            element={
              session.user.role === 'ADMIN' ? (
                <AdminPage
                  token={session.token}
                  onUnauthorized={handleExpired}
                />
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

  const handleAuthSuccess = useCallback((authData: AuthResponse) => {
    setSession(toPersistedSession(authData));
  }, []);

  const handleLogout = useCallback(() => {
    setSession(null);
  }, []);

  const handleSessionExpired = useCallback(() => {
    setSession(null);
    writePersistedSession(null);
  }, []);

  return (
    <BrowserRouter>
      <AppRoutes
        session={session}
        onAuthSuccess={handleAuthSuccess}
        onLogout={handleLogout}
        onSessionExpired={handleSessionExpired}
      />
    </BrowserRouter>
  );
}

export default App;
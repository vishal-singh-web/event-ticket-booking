import { Link, NavLink } from 'react-router-dom';
import type { AuthUser } from '../api/authApi';

export interface NavbarProps {
  user: AuthUser;
  onLogout: () => void;
}

export function Navbar({ user, onLogout }: NavbarProps) {
  const isAdmin = user.role === 'ADMIN';

  function getLinkClasses({ isActive }: { isActive: boolean }) {
    return [
      'rounded-lg px-3 py-2 text-sm font-medium transition',
      isActive
        ? 'bg-indigo-50 text-indigo-700'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
    ].join(' ');
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-6">
          <Link
            to="/events"
            className="flex items-center gap-2 text-left focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:outline-none"
          >
            <img
              src="/logo.png"
              alt="TicketFlow"
              className="h-8 w-8 object-contain"
            />
            <span className="text-base font-bold tracking-tight text-slate-900">
              TicketFlow
            </span>
          </Link>

          <nav aria-label="Main Navigation" className="flex items-center gap-1">
            <NavLink to="/events" className={getLinkClasses}>
              Upcoming Events
            </NavLink>

            <NavLink to="/bookings" className={getLinkClasses}>
              My Bookings
            </NavLink>

            {isAdmin && (
              <NavLink to="/admin" className={getLinkClasses}>
                Admin Panel
              </NavLink>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1">
            <span
              aria-hidden="true"
              className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700"
            >
              {user.email.charAt(0).toUpperCase()}
            </span>
            <span className="max-w-44 truncate text-xs font-medium text-slate-700">
              {user.name}
            </span>
            {isAdmin && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-amber-800 uppercase">
                Admin
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:outline-none"
          >
            Logout
          </button>
        </div>
      </div>
    </header>
  );
}
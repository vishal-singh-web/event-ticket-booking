import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookingsApiError,
  cancelBooking,
  fetchMyBookings,
} from '../api/bookingsApi';
import { BookingList } from '../components/BookingList';
import type { UserBooking } from '../types/booking';

export interface MyBookingsPageProps {
  token?: string;
  eventsHref?: string;
  onBrowseEvents?: () => void;
}

export function MyBookingsPage({
  token,
  eventsHref = '/events',
  onBrowseEvents,
}: MyBookingsPageProps) {
  const [bookings, setBookings] = useState<UserBooking[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmingBooking, setConfirmingBooking] =
    useState<UserBooking | null>(null);
  const [pendingCancelId, setPendingCancelId] = useState<string | null>(null);
  const inFlightCancelRef = useRef<string | null>(null);

  const loadBookings = useCallback(async (authToken?: string) => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const items = await fetchMyBookings(authToken);
      setBookings(items);
    } catch (error) {
      setErrorMessage(
        error instanceof BookingsApiError
          ? error.message
          : 'Unable to load your bookings. Please try again.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    Promise.resolve().then(async () => {
      if (!active) {
        return;
      }
      await loadBookings(token);
    });

    return () => {
      active = false;
    };
  }, [token, loadBookings]);

  useEffect(() => {
    if (!confirmingBooking) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !inFlightCancelRef.current) {
        setConfirmingBooking(null);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [confirmingBooking]);

  function handleRequestCancel(booking: UserBooking) {
    if (inFlightCancelRef.current) {
      return;
    }
    setErrorMessage(null);
    setConfirmingBooking(booking);
  }

  function handleDismissConfirm() {
    if (inFlightCancelRef.current) {
      return;
    }
    setConfirmingBooking(null);
  }

  async function handleConfirmCancel(booking: UserBooking) {
    if (inFlightCancelRef.current) {
      return;
    }

    inFlightCancelRef.current = booking.id;
    setPendingCancelId(booking.id);
    setErrorMessage(null);

    try {
      const result = await cancelBooking(booking.id, token);
      const nextStatus =
        String(result.status ?? result.booking?.status ?? 'CANCELLED')
          .toUpperCase() === 'CONFIRMED'
          ? 'CONFIRMED'
          : 'CANCELLED';

      setBookings((prev) =>
        prev.map((item) =>
          item.id === booking.id ? { ...item, status: nextStatus } : item
        )
      );
      setConfirmingBooking(null);
    } catch (error) {
      setErrorMessage(
        error instanceof BookingsApiError
          ? error.message
          : 'Unable to cancel this booking. Please try again.'
      );
      setConfirmingBooking(null);
    } finally {
      inFlightCancelRef.current = null;
      setPendingCancelId(null);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            My Bookings
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            View your event reservations and cancel eligible upcoming bookings.
          </p>
        </div>

        {onBrowseEvents ? (
          <button
            type="button"
            onClick={onBrowseEvents}
            className="cursor-pointer self-start rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-2xs transition hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            Browse Events
          </button>
        ) : (
          <a
            href={eventsHref}
            className="self-start rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-2xs transition hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            Browse Events
          </a>
        )}
      </header>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
        >
          {errorMessage}
        </div>
      )}

      {isLoading ? (
        <div
          role="status"
          className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm font-medium text-slate-600 shadow-2xs"
        >
          Loading your bookings...
        </div>
      ) : (
        <BookingList
          bookings={bookings}
          pendingCancelId={pendingCancelId}
          confirmingBooking={confirmingBooking}
          onRequestCancel={handleRequestCancel}
          onDismissConfirm={handleDismissConfirm}
          onConfirmCancel={handleConfirmCancel}
        />
      )}
    </div>
  );
}
import { useState } from 'react';
import { BookingList } from '../components/BookingList';
import { CancelBookingModal } from '../components/CancelBookingModal';
import { useMyBookings } from '../hooks/useMyBookings';
import type { UserBooking } from '../types/booking';

export interface MyBookingsPageProps {
  token?: string;
  eventsHref?: string;
  onBrowseEvents?: () => void;
  onUnauthorized?: () => void;
}

export function MyBookingsPage({
  token,
  eventsHref = '/events',
  onBrowseEvents,
  onUnauthorized,
}: MyBookingsPageProps) {
  const {
    bookings,
    isLoading,
    errorMessage,
    pendingCancelId,
    clearError,
    cancelBookingById,
  } = useMyBookings(token, onUnauthorized);

  const [confirmingBooking, setConfirmingBooking] =
    useState<UserBooking | null>(null);

  function handleRequestCancel(booking: UserBooking) {
    if (pendingCancelId !== null) {
      return;
    }
    clearError();
    setConfirmingBooking(booking);
  }

  function handleDismissConfirm() {
    if (pendingCancelId !== null) {
      return;
    }
    setConfirmingBooking(null);
  }

  async function handleConfirmCancel(booking: UserBooking) {
    await cancelBookingById(booking);
    setConfirmingBooking(null);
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
          onRequestCancel={handleRequestCancel}
        />
      )}

      {confirmingBooking && (
        <CancelBookingModal
          booking={confirmingBooking}
          isSubmitting={pendingCancelId === confirmingBooking.id}
          onDismiss={handleDismissConfirm}
          onConfirm={handleConfirmCancel}
        />
      )}
    </div>
  );
}
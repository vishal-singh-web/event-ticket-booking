import { useEffect } from 'react';
import type { UserBooking } from '../types/booking';

export interface CancelBookingModalProps {
  booking: UserBooking;
  isSubmitting: boolean;
  onDismiss: () => void;
  onConfirm: (booking: UserBooking) => void;
}

export function CancelBookingModal({
  booking,
  isSubmitting,
  onDismiss,
  onConfirm,
}: CancelBookingModalProps) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isSubmitting) {
        onDismiss();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSubmitting, onDismiss]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) {
          onDismiss();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cancel-dialog-title"
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <h3
          id="cancel-dialog-title"
          className="text-base font-semibold text-slate-900"
        >
          Cancel Booking?
        </h3>
        <p className="mt-2 text-sm text-slate-600">
          Are you sure you want to cancel your reservation for{' '}
          <span className="font-medium text-slate-900">
            {booking.event.name}
          </span>{' '}
          ({booking.tickets} {booking.tickets === 1 ? 'ticket' : 'tickets'})?
        </p>

        <div className="mt-5 flex justify-end gap-2.5">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onDismiss}
            className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
          >
            Keep Booking
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => onConfirm(booking)}
            className="cursor-pointer rounded-lg bg-red-600 px-4 py-1.5 text-sm font-semibold text-white shadow-2xs transition hover:bg-red-500 focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? 'Cancelling...' : 'Confirm Cancellation'}
          </button>
        </div>
      </div>
    </div>
  );
}
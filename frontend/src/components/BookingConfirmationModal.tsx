import { useEffect } from 'react';
import type { BookingConfirmation } from '../api/bookingsApi';

export interface BookingConfirmationModalProps {
  confirmation: BookingConfirmation;
  eventName?: string;
  bookingsHref?: string;
  onBrowseEvents: () => void;
  onSeeAllBookings?: () => void;
}

function formatTotalPrice(totalPrice?: number): string | null {
  if (typeof totalPrice !== 'number') {
    return null;
  }
  return totalPrice === 0 ? 'Free' : `₹${totalPrice.toFixed(2)}`;
}

export function BookingConfirmationModal({
  confirmation,
  eventName,
  bookingsHref = '/bookings',
  onBrowseEvents,
  onSeeAllBookings,
}: BookingConfirmationModalProps) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onBrowseEvents();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onBrowseEvents]);

  const formattedTotal = formatTotalPrice(confirmation.totalPrice);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-confirmation-title"
      className="fixed inset-0 z-20 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      onClick={onBrowseEvents}
    >
      <style>{`
        @keyframes ticketPop {
          0% { transform: scale(0.75); opacity: 0; }
          70% { transform: scale(1.06); opacity: 1; }
          100% { transform: scale(1); opacity: 1; }
        }
        @keyframes checkDraw {
          0% { stroke-dashoffset: 28; }
          100% { stroke-dashoffset: 0; }
        }
        .ticket-badge-anim {
          animation: ticketPop 360ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .ticket-check-anim {
          stroke-dasharray: 28;
          stroke-dashoffset: 0;
          animation: checkDraw 320ms ease-out 140ms both;
        }
        @media (prefers-reduced-motion: reduce) {
          .ticket-badge-anim,
          .ticket-check-anim {
            animation: none;
          }
        }
      `}</style>

      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ticket-badge-anim mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-7 w-7"
            aria-hidden="true"
          >
            <polyline points="20 6 9 17 4 12" className="ticket-check-anim" />
          </svg>
        </div>

        <h2
          id="booking-confirmation-title"
          className="mt-4 text-xl font-bold text-slate-900"
        >
          Tickets Booked!
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          {confirmation.message ??
            `Your reservation for ${confirmation.quantity} ${
              confirmation.quantity === 1 ? 'ticket' : 'tickets'
            }${eventName ? ` to ${eventName}` : ''} is confirmed.`}
        </p>

        <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50 p-3.5 text-left text-sm">
          {eventName && (
            <div className="flex justify-between py-1">
              <span className="text-slate-500">Event</span>
              <span className="font-medium text-slate-900">{eventName}</span>
            </div>
          )}
          <div className="flex justify-between py-1">
            <span className="text-slate-500">Tickets</span>
            <span className="font-medium text-slate-900">
              {confirmation.quantity}
            </span>
          </div>
          {formattedTotal && (
            <div className="flex justify-between py-1">
              <span className="text-slate-500">Total</span>
              <span className="font-semibold text-slate-900">
                {formattedTotal}
              </span>
            </div>
          )}
          {confirmation.bookingId && (
            <div className="flex justify-between py-1">
              <span className="text-slate-500">Booking ID</span>
              <span className="font-mono text-xs font-medium text-slate-700">
                {confirmation.bookingId}
              </span>
            </div>
          )}
        </div>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={onBrowseEvents}
            className="flex-1 cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            Browse Events
          </button>

          <a
            href={bookingsHref}
            onClick={(e) => {
              if (onSeeAllBookings) {
                e.preventDefault();
                onSeeAllBookings();
              }
            }}
            className="flex-1 cursor-pointer rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            See All Bookings
          </a>
        </div>
      </div>
    </div>
  );
}
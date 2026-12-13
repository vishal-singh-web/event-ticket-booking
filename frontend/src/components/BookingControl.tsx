import { useEffect, useState, type FormEvent } from 'react';
import {
  bookEventTickets,
  BookingApiError,
  type BookingConfirmation,
} from '../api/bookingsApi';
import type { EventItem } from '../types/event';

export interface BookingControlProps {
  event: EventItem;
  token?: string;
  currency?: string;
  onBookingSuccess?: (confirmation: BookingConfirmation) => void | Promise<void>;
  onRefresh?: () => void | Promise<void>;
  onClose?: () => void;
}

function formatAmount(amount: number, currency: string): string {
  if (amount === 0) {
    return 'Free';
  }

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

function clampQuantity(value: number, maxSeats: number): number {
  if (maxSeats <= 0 || Number.isNaN(value)) {
    return 1;
  }
  return Math.min(Math.max(Math.trunc(value), 1), maxSeats);
}

export function BookingControl({
  event,
  token,
  currency = 'INR',
  onBookingSuccess,
  onRefresh,
  onClose,
}: BookingControlProps) {
  const [quantity, setQuantity] = useState<number>(() =>
    clampQuantity(1, event.seatsAvailable)
  );
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const timerId = window.setInterval(() => setCurrentTime(Date.now()), 30_000);
    return () => window.clearInterval(timerId);
  }, []);

  const isSoldOut = event.seatsAvailable <= 0;
  const isPastEvent = new Date(event.dateTime).getTime() <= currentTime;
  const isBookingUnavailable = isSoldOut || isPastEvent;

  const effectiveQuantity = isBookingUnavailable
    ? 0
    : clampQuantity(quantity, event.seatsAvailable);
  const liveTotal = effectiveQuantity * event.ticketPrice;

  const unavailabilityReason = isSoldOut
    ? 'Booking unavailable: This event is sold out.'
    : isPastEvent
      ? 'Booking unavailable: This event has already passed.'
      : null;

  function handleStepQuantity(delta: number) {
    if (isBookingUnavailable || isSubmitting) {
      return;
    }
    setErrorMessage(null);
    setQuantity(clampQuantity(effectiveQuantity + delta, event.seatsAvailable));
  }

  function handleQuantityInput(rawValue: string) {
    if (isBookingUnavailable || isSubmitting) {
      return;
    }
    setErrorMessage(null);
    if (rawValue === '') {
      setQuantity(1);
      return;
    }
    const parsed = Number(rawValue);
    setQuantity(clampQuantity(parsed, event.seatsAvailable));
  }

  async function handleSubmit(eventForm: FormEvent<HTMLFormElement>) {
    eventForm.preventDefault();

    if (isBookingUnavailable || isSubmitting) {
      return;
    }

    const validQuantity = effectiveQuantity;
    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const confirmation = await bookEventTickets({
        eventId: event.id,
        quantity: validQuantity,
        token,
      });

      setQuantity(1);
      await onBookingSuccess?.(confirmation);
      await onRefresh?.();
    } catch (error) {
      if (error instanceof BookingApiError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('Unable to complete booking. Please try again.');
      }
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-x-0 top-14 bottom-0 z-20 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) {
          onClose?.();
        }
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby={`booking-dialog-title-${event.id}`}
        className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <p className="font-mono text-xs font-semibold tracking-wide text-indigo-600 uppercase">
              {event.eventCode}
            </p>
            <h2
              id={`booking-dialog-title-${event.id}`}
              className="mt-1 text-lg font-bold tracking-tight text-slate-900"
            >
              {event.name}
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">
              {event.venue} · {formatAmount(event.ticketPrice, currency)} per seat
            </p>
          </div>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              aria-label="Close booking panel"
              className="cursor-pointer rounded-lg px-2.5 py-1 text-sm font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Close
            </button>
          )}
        </div>

        {unavailabilityReason && (
          <div
            role="status"
            className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900"
          >
            {unavailabilityReason}
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
          >
            {errorMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <label
                htmlFor={`booking-quantity-${event.id}`}
                className="block text-sm font-medium text-slate-700"
              >
                Quantity
              </label>
              <p className="text-xs text-slate-500">
                {isSoldOut
                  ? '0 seats available'
                  : `Available: ${event.seatsAvailable} ${
                      event.seatsAvailable === 1 ? 'seat' : 'seats'
                    }`}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleStepQuantity(-1)}
                disabled={
                  isBookingUnavailable || isSubmitting || effectiveQuantity <= 1
                }
                aria-label="Decrease quantity"
                className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
              >
                -
              </button>

              <input
                id={`booking-quantity-${event.id}`}
                name="quantity"
                type="number"
                min={isBookingUnavailable ? 0 : 1}
                max={Math.max(event.seatsAvailable, 1)}
                value={effectiveQuantity}
                onChange={(e) => handleQuantityInput(e.target.value)}
                disabled={isBookingUnavailable || isSubmitting}
                className="w-20 rounded-lg border border-slate-300 px-3 py-1.5 text-center text-sm font-semibold text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
              />

              <button
                type="button"
                onClick={() => handleStepQuantity(1)}
                disabled={
                  isBookingUnavailable ||
                  isSubmitting ||
                  effectiveQuantity >= event.seatsAvailable
                }
                aria-label="Increase quantity"
                className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
              >
                +
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg bg-slate-50 px-4 py-3">
            <span className="text-sm font-medium text-slate-600">
              Total Price
            </span>
            <span
              data-testid="booking-total"
              className="text-lg font-bold text-slate-900"
            >
              {formatAmount(liveTotal, currency)}
            </span>
          </div>

          <button
            type="submit"
            disabled={isBookingUnavailable || isSubmitting}
            className="inline-flex w-full cursor-pointer items-center justify-center rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
          >
            {isSubmitting
              ? 'Booking...'
              : isSoldOut
                ? 'Sold Out'
                : isPastEvent
                  ? 'Event Passed'
                  : 'Book'}
          </button>
        </form>
      </section>
    </div>
  );
}

import { useEffect, useState, type FormEvent } from 'react';
import type { EventMutationInput } from '../api/adminEventsApi';
import type { EventItem } from '../types/event';

export interface AdminEventFormModalProps {
  mode: 'create' | 'edit';
  initialEvent?: EventItem | null;
  isSubmitting: boolean;
  onDismiss: () => void;
  onSubmit: (payload: EventMutationInput) => Promise<void> | void;
}

interface FormValues {
  name: string;
  eventCode: string;
  category: string;
  venue: string;
  dateTime: string;
  ticketPrice: string;
  seats: string;
}

function toDatetimeLocalValue(isoValue?: string): string {
  if (!isoValue) {
    return '';
  }
  const date = new Date(isoValue);
  if (Number.isNaN(date.getTime())) {
    return isoValue.slice(0, 16);
  }
  const offsetMs = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

function buildInitialValues(event?: EventItem | null): FormValues {
  if (!event) {
    return {
      name: '',
      eventCode: '',
      category: 'Concert',
      venue: '',
      dateTime: '',
      ticketPrice: '0',
      seats: '50',
    };
  }

  const rawEvent = event as EventItem & { eventCode?: string; ticketPrice?: number };
  const resolvedPrice = Number(rawEvent.ticketPrice ?? rawEvent.price ?? 0);

  return {
    name: rawEvent.name ?? '',
    eventCode: rawEvent.eventCode ?? rawEvent.code ?? '',
    category: rawEvent.category ?? 'Concert',
    venue: rawEvent.venue ?? '',
    dateTime: toDatetimeLocalValue(rawEvent.dateTime),
    ticketPrice: String(Number.isFinite(resolvedPrice) ? resolvedPrice : 0),
    seats: String(rawEvent.seatsAvailable ?? 0),
  };
}

export function AdminEventFormModal({
  mode,
  initialEvent,
  isSubmitting,
  onDismiss,
  onSubmit,
}: AdminEventFormModalProps) {
  const [values, setValues] = useState<FormValues>(() =>
    buildInitialValues(initialEvent)
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    setValues(buildInitialValues(initialEvent));
    setValidationError(null);
  }, [initialEvent, mode]);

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

  async function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    const trimmedName = values.name.trim();
    const trimmedCode = values.eventCode.trim();
    const trimmedCategory = values.category.trim();
    const trimmedVenue = values.venue.trim();
    const parsedPrice = Number(values.ticketPrice);
    const parsedSeats = Number(values.seats);
    const parsedDate = new Date(values.dateTime);

    if (!trimmedName) {
      setValidationError('Event name is required.');
      return;
    }

    if (!trimmedCode) {
      setValidationError('Event code is required.');
      return;
    }

    if (!trimmedCategory) {
      setValidationError('Category is required.');
      return;
    }

    if (!trimmedVenue) {
      setValidationError('Venue is required.');
      return;
    }

    if (!values.dateTime.trim() || Number.isNaN(parsedDate.getTime())) {
      setValidationError('A valid event date and time is required.');
      return;
    }

    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setValidationError('Ticket price must be 0 or greater.');
      return;
    }

    if (
      !Number.isFinite(parsedSeats) ||
      !Number.isInteger(parsedSeats) ||
      parsedSeats <= 0
    ) {
      setValidationError('Seats must be a positive whole number.');
      return;
    }

    setValidationError(null);
    await onSubmit({
      name: trimmedName,
      eventCode: trimmedCode,
      category: trimmedCategory,
      venue: trimmedVenue,
      dateTime: values.dateTime,
      ticketPrice: parsedPrice,
      seats: parsedSeats,
    });
  }

  const titleText = mode === 'create' ? 'Create Event' : 'Edit Event';
  const submitText =
    mode === 'create'
      ? isSubmitting
        ? 'Creating...'
        : 'Create Event'
      : isSubmitting
        ? 'Saving...'
        : 'Save Changes';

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
        aria-labelledby="admin-event-modal-title"
        className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <div className="flex items-center justify-between">
          <h2
            id="admin-event-modal-title"
            className="text-lg font-semibold text-slate-900"
          >
            {titleText}
          </h2>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onDismiss}
            className="cursor-pointer rounded-lg px-2 py-1 text-sm font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Close
          </button>
        </div>

        {validationError && (
          <div
            role="alert"
            className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-800"
          >
            {validationError}
          </div>
        )}

        <form onSubmit={handleFormSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="admin-event-name"
                className="mb-1 block text-xs font-semibold tracking-wide text-slate-700 uppercase"
              >
                Event Name
              </label>
              <input
                id="admin-event-name"
                name="name"
                type="text"
                disabled={isSubmitting}
                value={values.name}
                onChange={(e) =>
                  setValues((prev) => ({ ...prev, name: e.target.value }))
                }
                placeholder="Mumbai Tech Fest"
                className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-2xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none disabled:bg-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="admin-event-code"
                className="mb-1 block text-xs font-semibold tracking-wide text-slate-700 uppercase"
              >
                Event Code
              </label>
              <input
                id="admin-event-code"
                name="eventCode"
                type="text"
                disabled={isSubmitting}
                value={values.eventCode}
                onChange={(e) =>
                  setValues((prev) => ({ ...prev, eventCode: e.target.value }))
                }
                placeholder="EVT-2026-01"
                className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-2xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none disabled:bg-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="admin-event-category"
                className="mb-1 block text-xs font-semibold tracking-wide text-slate-700 uppercase"
              >
                Category
              </label>
              <input
                id="admin-event-category"
                name="category"
                type="text"
                disabled={isSubmitting}
                value={values.category}
                onChange={(e) =>
                  setValues((prev) => ({ ...prev, category: e.target.value }))
                }
                placeholder="Conference"
                className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-2xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none disabled:bg-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="admin-event-venue"
                className="mb-1 block text-xs font-semibold tracking-wide text-slate-700 uppercase"
              >
                Venue
              </label>
              <input
                id="admin-event-venue"
                name="venue"
                type="text"
                disabled={isSubmitting}
                value={values.venue}
                onChange={(e) =>
                  setValues((prev) => ({ ...prev, venue: e.target.value }))
                }
                placeholder="Jio Convention Centre"
                className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-2xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none disabled:bg-slate-100"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="admin-event-datetime"
              className="mb-1 block text-xs font-semibold tracking-wide text-slate-700 uppercase"
            >
              Date &amp; Time
            </label>
            <input
              id="admin-event-datetime"
              name="dateTime"
              type="datetime-local"
              disabled={isSubmitting}
              value={values.dateTime}
              onChange={(e) =>
                setValues((prev) => ({ ...prev, dateTime: e.target.value }))
              }
              className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-2xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none disabled:bg-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="admin-event-price"
                className="mb-1 block text-xs font-semibold tracking-wide text-slate-700 uppercase"
              >
                Ticket Price
              </label>
              <input
                id="admin-event-price"
                name="ticketPrice"
                type="number"
                min="0"
                step="any"
                disabled={isSubmitting}
                value={values.ticketPrice}
                onChange={(e) =>
                  setValues((prev) => ({
                    ...prev,
                    ticketPrice: e.target.value,
                  }))
                }
                className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-2xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none disabled:bg-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="admin-event-seats"
                className="mb-1 block text-xs font-semibold tracking-wide text-slate-700 uppercase"
              >
                Seats
              </label>
              <input
                id="admin-event-seats"
                name="seats"
                type="number"
                min="1"
                step="1"
                disabled={isSubmitting}
                value={values.seats}
                onChange={(e) =>
                  setValues((prev) => ({ ...prev, seats: e.target.value }))
                }
                className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-2xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none disabled:bg-slate-100"
              />
            </div>
          </div>

          <div className="mt-6 flex justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onDismiss}
              className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="cursor-pointer rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-2xs transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitText}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
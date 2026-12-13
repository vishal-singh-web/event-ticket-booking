import { useEffect, useState, type FormEvent } from 'react';
import type { EventItem } from '../types/event';

export interface AddSeatsModalProps {
  event: EventItem;
  isSubmitting: boolean;
  onDismiss: () => void;
  onConfirmAddSeats: (event: EventItem, seatCount: number) => Promise<void> | void;
}

export function AddSeatsModal({
  event,
  isSubmitting,
  onDismiss,
  onConfirmAddSeats,
}: AddSeatsModalProps) {
  const [seatCountInput, setSeatCountInput] = useState<string>('50');
  const [seatError, setSeatError] = useState<string | null>(null);

  useEffect(() => {
    setSeatCountInput('50');
    setSeatError(null);
  }, [event.id]);

  useEffect(() => {
    function handleKeyDown(keyEvent: KeyboardEvent) {
      if (keyEvent.key === 'Escape' && !isSubmitting) {
        onDismiss();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSubmitting, onDismiss]);

  async function handleSubmit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (isSubmitting) {
      return;
    }

    const parsed = Number(seatCountInput);
    if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed <= 0) {
      setSeatError('Enter a positive whole number of seats to add.');
      return;
    }

    setSeatError(null);
    await onConfirmAddSeats(event, parsed);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) {
          onDismiss();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-seats-title"
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <h2
          id="add-seats-title"
          className="text-lg font-semibold text-slate-900"
        >
          Add Seats — {event.name}
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Current available seats:{' '}
          <span className="font-semibold text-slate-900">
            {event.seatsAvailable}
          </span>
        </p>

        {seatError && (
          <div
            role="alert"
            className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-sm font-medium text-red-800"
          >
            {seatError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => {
                setSeatError(null);
                setSeatCountInput('50');
              }}
              className="cursor-pointer rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-60"
            >
              +50 Seats Preset
            </button>
          </div>

          <div>
            <label
              htmlFor="admin-add-seats-input"
              className="mb-1 block text-xs font-semibold tracking-wide text-slate-700 uppercase"
            >
              Seats to Add
            </label>
            <input
              id="admin-add-seats-input"
              name="seatsToAdd"
              type="number"
              min="1"
              step="1"
              disabled={isSubmitting}
              value={seatCountInput}
              onChange={(e) => setSeatCountInput(e.target.value)}
              className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-2xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none disabled:bg-slate-100"
            />
          </div>

          <div className="mt-5 flex justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onDismiss}
              className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="cursor-pointer rounded-lg bg-indigo-600 px-4 py-1.5 text-sm font-semibold text-white shadow-2xs transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? 'Adding Seats...' : 'Add Seats'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export interface DeleteEventModalProps {
  event: EventItem;
  isSubmitting: boolean;
  onDismiss: () => void;
  onConfirmDelete: (event: EventItem) => Promise<void> | void;
}

export function DeleteEventModal({
  event,
  isSubmitting,
  onDismiss,
  onConfirmDelete,
}: DeleteEventModalProps) {
  useEffect(() => {
    function handleKeyDown(keyEvent: KeyboardEvent) {
      if (keyEvent.key === 'Escape' && !isSubmitting) {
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
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) {
          onDismiss();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-event-title"
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <h2
          id="delete-event-title"
          className="text-lg font-semibold text-slate-900"
        >
          Delete Event?
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Are you sure you want to permanently delete{' '}
          <span className="font-semibold text-slate-900">{event.name}</span> (
          {event.code})? This action cannot be undone.
        </p>

        <div className="mt-5 flex justify-end gap-2.5">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onDismiss}
            className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => onConfirmDelete(event)}
            className="cursor-pointer rounded-lg bg-red-600 px-4 py-1.5 text-sm font-semibold text-white shadow-2xs transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? 'Deleting...' : 'Confirm Delete'}
          </button>
        </div>
      </div>
    </div>
  );
}
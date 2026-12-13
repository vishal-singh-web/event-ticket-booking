import type { UserBooking } from '../types/booking';

export interface BookingListProps {
  bookings: UserBooking[];
  pendingCancelId: string | null;
  confirmingBooking: UserBooking | null;
  onRequestCancel: (booking: UserBooking) => void;
  onDismissConfirm: () => void;
  onConfirmCancel: (booking: UserBooking) => void;
}

function formatDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function formatCurrency(amount: number): string {
  if (amount === 0) {
    return 'Free';
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

function isConfirmedStatus(status: string): boolean {
  return status.toUpperCase() === 'CONFIRMED';
}

export function canCancelBooking(
  booking: UserBooking,
  nowMs: number = Date.now()
): boolean {
  if (!isConfirmedStatus(booking.status)) {
    return false;
  }
  const eventTime = new Date(booking.event.dateTime).getTime();
  if (Number.isNaN(eventTime)) {
    return false;
  }
  return eventTime > nowMs;
}

export function BookingList({
  bookings,
  pendingCancelId,
  confirmingBooking,
  onRequestCancel,
  onDismissConfirm,
  onConfirmCancel,
}: BookingListProps) {
  if (bookings.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
        <p className="text-sm font-medium text-slate-700">No bookings yet</p>
        <p className="mt-1 text-xs text-slate-500">
          Your confirmed and past event reservations will appear here.
        </p>
      </div>
    );
  }

  return (
    <>
      <ul className="space-y-4" aria-label="User Bookings">
        {bookings.map((booking) => {
          const confirmed = isConfirmedStatus(booking.status);
          const cancellable = canCancelBooking(booking);
          const isCancelling = pendingCancelId === booking.id;

          return (
            <li
              key={booking.id}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs transition"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-base font-semibold text-slate-900">
                      {booking.event.name}
                    </h2>
                    <span
                      className={
                        confirmed
                          ? 'inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/20 ring-inset'
                          : 'inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 ring-1 ring-slate-500/20 ring-inset'
                      }
                    >
                      {confirmed ? 'CONFIRMED' : 'CANCELLED'}
                    </span>
                  </div>

                  <p className="text-sm text-slate-600">
                    {booking.event.venue}
                  </p>

                  <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2 text-xs text-slate-600 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <dt className="font-medium text-slate-500">
                        Event Date &amp; Time
                      </dt>
                      <dd className="mt-0.5 font-medium text-slate-800">
                        {formatDateTime(booking.event.dateTime)}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium text-slate-500">Tickets</dt>
                      <dd className="mt-0.5 font-medium text-slate-800">
                        {booking.tickets}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium text-slate-500">
                        Total Paid
                      </dt>
                      <dd className="mt-0.5 font-semibold text-slate-900">
                        {formatCurrency(booking.totalPrice)}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium text-slate-500">Booked On</dt>
                      <dd className="mt-0.5 font-medium text-slate-800">
                        {formatDateTime(booking.bookedAt)}
                      </dd>
                    </div>
                  </dl>
                </div>

                {cancellable && (
                  <div className="flex shrink-0 items-center sm:pt-0.5">
                    <button
                      type="button"
                      disabled={pendingCancelId !== null}
                      onClick={() => onRequestCancel(booking)}
                      className="cursor-pointer rounded-lg border border-red-200 bg-red-50 px-3.5 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100 focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isCancelling ? 'Cancelling...' : 'Cancel Booking'}
                    </button>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {confirmingBooking && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget && !pendingCancelId) {
              onDismissConfirm();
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
                {confirmingBooking.event.name}
              </span>{' '}
              ({confirmingBooking.tickets}{' '}
              {confirmingBooking.tickets === 1 ? 'ticket' : 'tickets'})?
            </p>

            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={pendingCancelId !== null}
                onClick={onDismissConfirm}
                className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              >
                Keep Booking
              </button>
              <button
                type="button"
                disabled={pendingCancelId !== null}
                onClick={() => onConfirmCancel(confirmingBooking)}
                className="cursor-pointer rounded-lg bg-red-600 px-4 py-1.5 text-sm font-semibold text-white shadow-2xs transition hover:bg-red-500 focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              >
                {pendingCancelId === confirmingBooking.id
                  ? 'Cancelling...'
                  : 'Confirm Cancellation'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
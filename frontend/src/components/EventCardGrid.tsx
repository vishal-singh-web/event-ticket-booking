import type { EventItem } from '../types/event';

export interface EventCardGridProps {
  events: EventItem[];
  currentTime: number;
  lowSeatThreshold?: number;
  currency?: string;
  onSelectEvent?: (event: EventItem) => void;
}

function formatEventDateTime(isoDateTime: string): string {
  const parsed = new Date(isoDateTime);
  if (Number.isNaN(parsed.getTime())) {
    return isoDateTime;
  }

  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(parsed);
}

function formatTicketPrice(price: number, currency: string): string {
  if (price === 0) {
    return 'Free';
  }

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: price % 1 === 0 ? 0 : 2,
  }).format(price);
}

export function EventCardGrid({
  events,
  currentTime,
  lowSeatThreshold = 10,
  currency = 'INR',
  onSelectEvent,
}: EventCardGridProps) {
  if (events.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
        <p className="text-sm font-medium text-slate-700">No upcoming events found</p>
        <p className="mt-1 text-xs text-slate-500">
          Check back later or adjust your active filters.
        </p>
      </div>
    );
  }

  return (
    <div
      aria-label="Upcoming Events"
      className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3"
    >
      {events.map((event) => {
        const isSoldOut = event.seatsAvailable <= 0;
        const isPastEvent = new Date(event.dateTime).getTime() <= currentTime;
        const isLowSeats = !isSoldOut && event.seatsAvailable <= lowSeatThreshold;

        return (
          <article
            key={event.id}
            aria-labelledby={`event-title-${event.id}`}
            className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300 hover:shadow-md"
          >
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold tracking-wide text-slate-700">
                  {event.eventCode}
                </span>

                <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                  {event.category}
                </span>
              </div>

              <h2
                id={`event-title-${event.id}`}
                className="line-clamp-2 text-lg font-bold tracking-tight text-slate-900"
              >
                {event.name}
              </h2>

              <dl className="mt-4 space-y-2 text-sm text-slate-600">
                <div className="flex items-start justify-between gap-2">
                  <dt className="font-medium text-slate-500">Venue</dt>
                  <dd className="text-right font-medium text-slate-800">
                    {event.venue}
                  </dd>
                </div>

                <div className="flex items-start justify-between gap-2">
                  <dt className="font-medium text-slate-500">Date &amp; Time</dt>
                  <dd className="text-right text-slate-800">
                    <time dateTime={event.dateTime}>
                      {formatEventDateTime(event.dateTime)}
                    </time>
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <dt className="font-medium text-slate-500">Availability</dt>
                  <dd className="flex items-center gap-2">
                    {isSoldOut ? (
                      <span
                        role="status"
                        className="inline-flex items-center rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-800"
                      >
                        Sold Out
                      </span>
                    ) : (
                      <>
                        {isLowSeats && (
                          <span
                            role="status"
                            className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800"
                          >
                            Low Seats
                          </span>
                        )}
                        <span className="text-xs font-semibold text-slate-700">
                          {event.seatsAvailable}{' '}
                          {event.seatsAvailable === 1 ? 'seat' : 'seats'} left
                        </span>
                      </>
                    )}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
              <div>
                <p className="text-xs text-slate-500">Ticket Price</p>
                <p className="text-base font-bold text-slate-900">
                  {formatTicketPrice(event.ticketPrice, currency)}
                </p>
              </div>

              {onSelectEvent && (
                <button
                  type="button"
                  disabled={isSoldOut || isPastEvent}
                  onClick={() => onSelectEvent(event)}
                  className="cursor-pointer rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                >
                  {isSoldOut ? 'Sold Out' : isPastEvent ? 'Event Started' : 'Book Seats'}
                </button>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}

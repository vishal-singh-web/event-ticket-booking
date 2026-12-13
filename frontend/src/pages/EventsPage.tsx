import { useCallback, useEffect, useState } from 'react';
import type { BookingConfirmation } from '../api/bookingsApi';
import { EventsApiError, fetchEvents } from '../api/eventsApi';
import { BookingConfirmationModal } from '../components/BookingConfirmationModal';
import { BookingControl } from '../components/BookingControl';
import { EventCardGrid } from '../components/EventCardGrid';
import { EventFilterBar } from '../components/EventFilterBar';
import type { EventItem } from '../types/event';
import { DEFAULT_EVENT_FILTERS, type EventFilters } from '../types/eventFilter';

export interface EventsPageProps {
  token?: string;
  bookingsHref?: string;
  onSeeAllBookings?: () => void;
}

export function EventsPage({
  token,
  bookingsHref = '/bookings',
  onSeeAllBookings,
}: EventsPageProps) {
  const [draftFilters, setDraftFilters] = useState<EventFilters>({
    ...DEFAULT_EVENT_FILTERS,
  });
  const [appliedFilters, setAppliedFilters] = useState<EventFilters>({
    ...DEFAULT_EVENT_FILTERS,
  });
  const [events, setEvents] = useState<EventItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [bookingConfirmation, setBookingConfirmation] =
    useState<BookingConfirmation | null>(null);
  const [confirmedEventName, setConfirmedEventName] = useState<
    string | undefined
  >(undefined);

  const loadEvents = useCallback(
    async (activeFilters: EventFilters, authToken?: string) => {
      setIsLoading(true);
      setErrorMessage(null);

      try {
        const list = await fetchEvents(activeFilters, authToken);
        setEvents(list);
      } catch (error) {
        if (error instanceof EventsApiError) {
          setErrorMessage(error.message);
        } else {
          setErrorMessage('Unable to load upcoming events. Please try again.');
        }
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadEvents(appliedFilters, token);
  }, [appliedFilters, token, loadEvents]);

  const selectedEvent =
    events.find((item) => item.id === selectedEventId) ?? null;

  function handleSelectEvent(event: EventItem) {
    setBookingConfirmation(null);
    setConfirmedEventName(undefined);
    setSelectedEventId(event.id);
  }

  function handleApplyFilters() {
    setAppliedFilters({ ...draftFilters });
  }

  function handleResetFilters() {
    const cleanFilters: EventFilters = { ...DEFAULT_EVENT_FILTERS };
    setDraftFilters(cleanFilters);
    setAppliedFilters(cleanFilters);
  }

  function handleBookingSuccess(confirmation: BookingConfirmation) {
    if (typeof confirmation.remainingSeats === 'number') {
      const remaining = confirmation.remainingSeats;
      setEvents((prev) =>
        prev.map((item) =>
          item.id === confirmation.eventId
            ? { ...item, seatsAvailable: remaining }
            : item
        )
      );
    }

    const bookedEvent = events.find((item) => item.id === confirmation.eventId);
    setConfirmedEventName(bookedEvent?.name ?? selectedEvent?.name);
    setSelectedEventId(null);
    setBookingConfirmation(confirmation);
  }

  function handleCloseConfirmation() {
    setBookingConfirmation(null);
    setConfirmedEventName(undefined);
  }

  async function handleRefreshEvents() {
    await loadEvents(appliedFilters, token);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Upcoming Events
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Filter events and select an event to book seats.
        </p>
      </div>

      <EventFilterBar
        filters={draftFilters}
        onChange={setDraftFilters}
        onApply={handleApplyFilters}
        onReset={handleResetFilters}
        disabled={isLoading}
      />

      {selectedEvent && (
        <BookingControl
          event={selectedEvent}
          token={token}
          onBookingSuccess={handleBookingSuccess}
          onRefresh={handleRefreshEvents}
          onClose={() => setSelectedEventId(null)}
        />
      )}

      {bookingConfirmation && (
        <BookingConfirmationModal
          confirmation={bookingConfirmation}
          eventName={confirmedEventName}
          bookingsHref={bookingsHref}
          onBrowseEvents={handleCloseConfirmation}
          onSeeAllBookings={onSeeAllBookings}
        />
      )}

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
          Loading upcoming events...
        </div>
      ) : (
        <EventCardGrid events={events} onSelectEvent={handleSelectEvent} />
      )}
    </div>
  );
}
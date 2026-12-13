import { useEffect, useState } from 'react';
import type { BookingConfirmation } from '../api/bookingsApi';
import { BookingConfirmationModal } from '../components/BookingConfirmationModal';
import { BookingControl } from '../components/BookingControl';
import { EventCardGrid } from '../components/EventCardGrid';
import { EventFilterBar } from '../components/EventFilterBar';
import { useEventsSearch } from '../hooks/useEventsSearch';
import type { EventItem } from '../types/event';

export interface EventsPageProps {
  token?: string;
  bookingsHref?: string;
  onSeeAllBookings?: () => void;
}

type ActiveModalState =
  | { type: 'booking'; eventId: string }
  | {
      type: 'confirmed';
      confirmation: BookingConfirmation;
      eventName?: string;
    }
  | null;

export function EventsPage({
  token,
  bookingsHref = '/bookings',
  onSeeAllBookings,
}: EventsPageProps) {
  const [currentTime, setCurrentTime] = useState(() => Date.now());

  useEffect(() => {
    const timerId = window.setInterval(() => setCurrentTime(Date.now()), 30_000);
    return () => window.clearInterval(timerId);
  }, []);

  const {
    draftFilters,
    setDraftFilters,
    events,
    isLoading,
    errorMessage,
    applyFilters,
    resetFilters,
    updateEventSeats,
    refreshEvents,
  } = useEventsSearch(token);

  const [activeModal, setActiveModal] = useState<ActiveModalState>(null);

  const selectedEvent =
    activeModal?.type === 'booking'
      ? (events.find((item) => item.id === activeModal.eventId) ?? null)
      : null;

  function handleSelectEvent(event: EventItem) {
    setActiveModal({ type: 'booking', eventId: event.id });
  }

  function handleBookingSuccess(confirmation: BookingConfirmation) {
    if (typeof confirmation.remainingSeats === 'number') {
      updateEventSeats(confirmation.eventId, confirmation.remainingSeats);
    }

    const bookedEvent = events.find(
      (item) => item.id === confirmation.eventId
    );
    setActiveModal({
      type: 'confirmed',
      confirmation,
      eventName: bookedEvent?.name ?? selectedEvent?.name,
    });
  }

  function handleCloseModal() {
    setActiveModal(null);
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Upcoming Events
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Filter events and select an event to book seats.
        </p>
      </header>

      <EventFilterBar
        filters={draftFilters}
        onChange={setDraftFilters}
        onApply={applyFilters}
        onReset={resetFilters}
        disabled={isLoading}
      />

      {selectedEvent && (
        <BookingControl
          event={selectedEvent}
          token={token}
          onBookingSuccess={handleBookingSuccess}
          onRefresh={refreshEvents}
          onClose={handleCloseModal}
        />
      )}

      {activeModal?.type === 'confirmed' && (
        <BookingConfirmationModal
          confirmation={activeModal.confirmation}
          eventName={activeModal.eventName}
          bookingsHref={bookingsHref}
          onBrowseEvents={handleCloseModal}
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
        <EventCardGrid
          events={events}
          currentTime={currentTime}
          onSelectEvent={handleSelectEvent}
        />
      )}
    </div>
  );
}

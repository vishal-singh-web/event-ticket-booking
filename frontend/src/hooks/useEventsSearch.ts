import { useCallback, useEffect, useState } from 'react';
import { EventsApiError, fetchEvents } from '../api/eventsApi';
import type { EventItem } from '../types/event';
import { DEFAULT_EVENT_FILTERS, type EventFilters } from '../types/eventFilter';

function areFiltersDefault(filters: EventFilters): boolean {
  return (
    filters.search === DEFAULT_EVENT_FILTERS.search &&
    filters.category === DEFAULT_EVENT_FILTERS.category &&
    filters.fromDate === DEFAULT_EVENT_FILTERS.fromDate &&
    filters.toDate === DEFAULT_EVENT_FILTERS.toDate &&
    filters.minPrice === DEFAULT_EVENT_FILTERS.minPrice &&
    filters.maxPrice === DEFAULT_EVENT_FILTERS.maxPrice
  );
}

export function useEventsSearch(token?: string) {
  const [draftFilters, setDraftFilters] = useState<EventFilters>(() => ({
    ...DEFAULT_EVENT_FILTERS,
  }));
  const [appliedFilters, setAppliedFilters] = useState<EventFilters>(() => ({
    ...DEFAULT_EVENT_FILTERS,
  }));
  const [events, setEvents] = useState<EventItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const executeSearch = useCallback(
    async (activeFilters: EventFilters, authToken?: string) => {
      try {
        const list = await fetchEvents(activeFilters, authToken);
        setEvents(list);
        setErrorMessage(null);
      } catch (error) {
        setErrorMessage(
          error instanceof EventsApiError
            ? error.message
            : 'Unable to load upcoming events. Please try again.'
        );
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    let active = true;

    Promise.resolve().then(async () => {
      if (!active) {
        return;
      }
      setIsLoading(true);
      setErrorMessage(null);
      await executeSearch(appliedFilters, token);
    });

    return () => {
      active = false;
    };
  }, [appliedFilters, token, executeSearch]);

  function applyFilters() {
    setAppliedFilters({ ...draftFilters });
  }

  function resetFilters() {
    setDraftFilters({ ...DEFAULT_EVENT_FILTERS });
    setAppliedFilters((prev) =>
      areFiltersDefault(prev) ? prev : { ...DEFAULT_EVENT_FILTERS }
    );
  }

  function updateEventSeats(eventId: string, remainingSeats: number) {
    setEvents((prev) =>
      prev.map((item) =>
        item.id === eventId ? { ...item, seatsAvailable: remainingSeats } : item
      )
    );
  }

  async function refreshEvents() {
    setIsLoading(true);
    setErrorMessage(null);
    await executeSearch(appliedFilters, token);
  }

  return {
    draftFilters,
    setDraftFilters,
    events,
    isLoading,
    errorMessage,
    applyFilters,
    resetFilters,
    updateEventSeats,
    refreshEvents,
  };
}
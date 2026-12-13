import type { EventItem } from '../types/event';
import type { EventFilters } from '../types/eventFilter';
import { apiUrl } from './client';

export class EventsApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'EventsApiError';
    this.status = status;
  }
}

function toIsoStartOfDay(dateOnly: string): string | null {
  const parsed = new Date(`${dateOnly}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function toIsoEndOfDay(dateOnly: string): string | null {
  const parsed = new Date(`${dateOnly}T23:59:59.999Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function buildEventsSearchQueryString(filters: EventFilters): string {
  const params = new URLSearchParams();

  const trimmedSearch = filters.search.trim();
  if (trimmedSearch) {
    params.set('query', trimmedSearch);
  }
  if (filters.category) {
    params.set('category', filters.category);
  }
  if (filters.fromDate) {
    const startIso = toIsoStartOfDay(filters.fromDate);
    if (startIso) {
      params.set('startDate', startIso);
    }
  }
  if (filters.toDate) {
    const endIso = toIsoEndOfDay(filters.toDate);
    if (endIso) {
      params.set('endDate', endIso);
    }
  }
  if (filters.minPrice !== '') {
    params.set('minPrice', filters.minPrice);
  }
  if (filters.maxPrice !== '') {
    params.set('maxPrice', filters.maxPrice);
  }

  const query = params.toString();
  return query ? `?${query}` : '';
}

export async function fetchEvents(
  filters: EventFilters,
  token?: string
): Promise<EventItem[]> {
  let response: Response;

  try {
    const queryString = buildEventsSearchQueryString(filters);
    response = await fetch(apiUrl(`/api/events/search${queryString}`), {
      method: 'GET',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
  } catch {
    throw new EventsApiError(
      0,
      'Network error while loading events. Please try again.'
    );
  }

  if (!response.ok) {
    throw new EventsApiError(
      response.status,
      'Unable to load upcoming events. Please try again.'
    );
  }

  const data: unknown = await response.json();
  if (Array.isArray(data)) {
    return data as EventItem[];
  }

  if (
    data &&
    typeof data === 'object' &&
    Array.isArray((data as { events?: unknown }).events)
  ) {
    return (data as { events: EventItem[] }).events;
  }

  return [];
}

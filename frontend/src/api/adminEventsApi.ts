import type { EventItem } from '../types/event';
import { DEFAULT_EVENT_FILTERS, type EventFilters } from '../types/eventFilter';
import { EventsApiError, fetchEvents } from './eventsApi';
import { apiUrl } from './client';

export interface EventMutationInput {
  name: string;
  eventCode: string;
  category: string;
  venue: string;
  dateTime: string;
  ticketPrice: number;
  seats: number;
}

export interface AddSeatsResult {
  seatsAvailable?: number;
  remainingSeats?: number;
  seats?: number;
  event?: Partial<EventItem>;
}

function buildAuthHeaders(token?: string): Record<string, string> {
  if (!token) {
    return {};
  }
  return { Authorization: `Bearer ${token}` };
}

function toIsoDateTime(value: string): string {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value.trim() : parsed.toISOString();
}

function buildEventPayload(input: EventMutationInput): Record<string, unknown> {
  const isoDateTime = toIsoDateTime(input.dateTime);
  return {
    name: input.name.trim(),
    eventCode: input.eventCode.trim(),
    category: input.category.trim(),
    venue: input.venue.trim(),
    dateTime: isoDateTime,
    ticketPrice: input.ticketPrice,
    price: input.ticketPrice,
    seats: input.seats,
    seatsAvailable: input.seats,
  };
}

async function readSafeErrorMessage(
  response: Response,
  fallback: string
): Promise<string> {
  try {
    const data: unknown = await response.json();
    if (data && typeof data === 'object') {
      const record = data as Record<string, unknown>;
      if (typeof record.message === 'string' && record.message.trim()) {
        const msg = record.message.trim();
        if (!msg.includes('\n') && !/at\s+\S+\s+\(/i.test(msg)) {
          return msg;
        }
      }
    }
  } catch {
    return fallback;
  }
  return fallback;
}

export async function loadAdminEvents(
  token?: string,
  filters: EventFilters = DEFAULT_EVENT_FILTERS
): Promise<EventItem[]> {
  return fetchEvents(filters, token);
}

export async function createEvent(
  input: EventMutationInput,
  token?: string
): Promise<EventItem | null> {
  let response: Response;
  try {
    response = await fetch(apiUrl('/api/events'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...buildAuthHeaders(token),
      },
      body: JSON.stringify(buildEventPayload(input)),
    });
  } catch {
    throw new EventsApiError(
        0,
      'Unable to create event due to a network error. Please try again.'
    );
  }

  if (!response.ok) {
    const defaultConflictMsg =
      'An event with this event code already exists. Please use a unique event code.';
    const message = await readSafeErrorMessage(
      response,
      response.status === 409
        ? defaultConflictMsg
        : 'Unable to create event. Please try again.'
    );
    throw new EventsApiError(response.status,message);
  }

  try {
    const data: unknown = await response.json();
    if (data && typeof data === 'object') {
      const record = data as Record<string, unknown>;
      const candidate =
        record.event && typeof record.event === 'object'
          ? record.event
          : data;
      return candidate as EventItem;
    }
  } catch {
    return null;
  }

  return null;
}

export async function updateEvent(
  eventId: string,
  input: EventMutationInput,
  token?: string
): Promise<EventItem | null> {
  let response: Response;
  try {
    response = await fetch(apiUrl(`/api/events/${encodeURIComponent(eventId)}`), {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...buildAuthHeaders(token),
      },
      body: JSON.stringify(buildEventPayload(input)),
    });
  } catch {
    throw new EventsApiError(
        0,
      'Unable to update event due to a network error. Please try again.'
    );
  }

  if (!response.ok) {
    const message = await readSafeErrorMessage(
      response,
      'Unable to update event. Please try again.'
    );
    throw new EventsApiError(response.status,message);
  }

  try {
    const data: unknown = await response.json();
    if (data && typeof data === 'object') {
      const record = data as Record<string, unknown>;
      const candidate =
        record.event && typeof record.event === 'object'
          ? record.event
          : data;
      return candidate as EventItem;
    }
  } catch {
    return null;
  }

  return null;
}

export async function deleteEventById(
  eventId: string,
  token?: string
): Promise<void> {
  let response: Response;
  try {
    response = await fetch(apiUrl(`/api/events/${encodeURIComponent(eventId)}`), {
      method: 'DELETE',
      headers: {
        ...buildAuthHeaders(token),
      },
    });
  } catch {
    throw new EventsApiError(
    0,
      'Unable to delete event due to a network error. Please try again.'
    );
  }

  if (!response.ok) {
    const message = await readSafeErrorMessage(
      response,
      'Unable to delete event. Please try again.'
    );
    throw new EventsApiError( response.status,message);
  }
}

export async function addEventSeats(
  eventId: string,
  seatsToAdd: number,
  token?: string
): Promise<AddSeatsResult> {
  let response: Response;
  try {
    response = await fetch(
      apiUrl(`/api/events/${encodeURIComponent(eventId)}/add-seats`),
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildAuthHeaders(token),
        },
        body: JSON.stringify({
          seats: seatsToAdd,
          additionalSeats: seatsToAdd,
        }),
      }
    );
  } catch {
    throw new EventsApiError(
        0,
      'Unable to add seats due to a network error. Please try again.'
    );
  }

  if (!response.ok) {
    const message = await readSafeErrorMessage(
      response,
      'Unable to add seats. Please try again.'
    );
    throw new EventsApiError(response.status,message);
  }

  try {
    const data: unknown = await response.json();
    if (data && typeof data === 'object') {
      return data as AddSeatsResult;
    }
  } catch {
    return { seats: seatsToAdd };
  }

  return { seats: seatsToAdd };
}

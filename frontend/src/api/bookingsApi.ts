export interface BookEventRequest {
  eventId: string;
  quantity: number;
  token?: string;
}

export interface BookingConfirmation {
  bookingId?: string;
  eventId: string;
  quantity: number;
  totalPrice?: number;
  remainingSeats?: number;
  message?: string;
}

export class BookingApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'BookingApiError';
    this.status = status;
  }
}

async function extractSafeBookingError(
  response: Response,
  fallbackMessage: string
): Promise<string> {
  try {
    const data: unknown = await response.json();
    if (data && typeof data === 'object') {
      const record = data as Record<string, unknown>;
      for (const key of ['message', 'error'] as const) {
        const value = record[key];
        if (typeof value === 'string' && value.trim().length > 0) {
          return value.trim();
        }
      }
    }
  } catch {
    return fallbackMessage;
  }

  return fallbackMessage;
}

export async function bookEventTickets({
  eventId,
  quantity,
  token,
}: BookEventRequest): Promise<BookingConfirmation> {
  const normalizedTickets = Number(quantity);
  let response: Response;

  try {
    response = await fetch(apiUrl(`/api/events/${encodeURIComponent(eventId)}/book`), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ tickets: normalizedTickets }),
    });
  } catch {
    throw new BookingApiError(
      0,
      'Network error while booking tickets. Please try again.'
    );
  }

  if (!response.ok) {
    const fallback =
      response.status === 409
        ? 'Not enough seats available for this event.'
        : 'Unable to complete booking. Please try again.';
    const safeMessage = await extractSafeBookingError(response, fallback);
    throw new BookingApiError(response.status, safeMessage);
  }

  const raw = (await response.json()) as Record<string, unknown>;
  const bookingObj =
    raw.booking && typeof raw.booking === 'object'
      ? (raw.booking as Record<string, unknown>)
      : raw;
  const eventObj =
    raw.event && typeof raw.event === 'object'
      ? (raw.event as Record<string, unknown>)
      : raw;

  const bookingId =
    typeof bookingObj.bookingId === 'string'
      ? bookingObj.bookingId
      : typeof bookingObj.id === 'string'
        ? bookingObj.id
        : undefined;

  const confirmedQuantity =
    typeof bookingObj.tickets === 'number'
      ? bookingObj.tickets
      : typeof bookingObj.quantity === 'number'
        ? bookingObj.quantity
        : normalizedTickets;

  const totalPrice =
    typeof bookingObj.totalPrice === 'number'
      ? bookingObj.totalPrice
      : typeof bookingObj.total_price === 'number'
        ? bookingObj.total_price
        : undefined;

  const remainingSeats =
    typeof raw.remainingSeats === 'number'
      ? raw.remainingSeats
      : typeof raw.remaining_seats === 'number'
        ? raw.remaining_seats
        : typeof eventObj.seatsAvailable === 'number'
          ? eventObj.seatsAvailable
          : typeof eventObj.seats_available === 'number'
            ? eventObj.seats_available
            : undefined;

  const message =
    typeof raw.message === 'string' ? raw.message : undefined;

  return {
    bookingId,
    eventId,
    quantity: confirmedQuantity,
    totalPrice,
    remainingSeats,
    message,
  };
}
import type { CancelBookingResponse, UserBooking } from '../types/booking';
import { apiUrl } from './client';

export class BookingsApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'BookingsApiError';
    this.status = status;
  }
}

function buildAuthHeaders(token?: string): Record<string, string> {
  if (!token) {
    return {};
  }
  return { Authorization: `Bearer ${token}` };
}

function normalizeStatus(rawStatus: unknown): 'CONFIRMED' | 'CANCELLED' {
  return String(rawStatus ?? '').toUpperCase() === 'CANCELLED'
    ? 'CANCELLED'
    : 'CONFIRMED';
}

function normalizeBooking(raw: unknown): UserBooking | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }

  const record = raw as Record<string, unknown>;
  const nestedEvent =
    record.event && typeof record.event === 'object'
      ? (record.event as Record<string, unknown>)
      : null;

  const id = String(record.id ?? record._id ?? '').trim();
  const eventName = String(
    nestedEvent?.name ?? record.eventName ?? 'Untitled Event'
  ).trim();
  const venue = String(
    nestedEvent?.venue ?? record.venue ?? 'Venue TBA'
  ).trim();
  const dateTime = String(
    nestedEvent?.dateTime ?? record.eventDateTime ?? record.dateTime ?? ''
  ).trim();
  const bookedAt = String(
    record.bookedAt ?? record.createdAt ?? new Date().toISOString()
  ).trim();

  const rawTickets = Number(record.tickets ?? record.quantity ?? 1);
  const tickets = Number.isFinite(rawTickets) && rawTickets > 0 ? rawTickets : 1;

  const rawPrice = Number(
    record.totalPrice ??
      record.totalAmount ??
      Number(nestedEvent?.price ?? 0) * tickets
  );
  const totalPrice = Number.isFinite(rawPrice) && rawPrice >= 0 ? rawPrice : 0;

  if (!id || !dateTime) {
    return null;
  }

  const eventId = String(
    record.eventId ?? nestedEvent?.id ?? nestedEvent?._id ?? ''
  ).trim();

  return {
    id,
    ...(eventId ? { eventId } : {}),
    event: {
      ...(eventId ? { id: eventId } : {}),
      name: eventName,
      venue,
      dateTime,
    },
    tickets,
    totalPrice,
    bookedAt,
    status: normalizeStatus(record.status),
  };
}

function extractBookingsArray(payload: unknown): unknown[] {
  if (Array.isArray(payload)) {
    return payload;
  }
  if (payload && typeof payload === 'object') {
    const record = payload as Record<string, unknown>;
    if (Array.isArray(record.bookings)) {
      return record.bookings;
    }
    if (Array.isArray(record.data)) {
      return record.data;
    }
  }
  return [];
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

export async function fetchMyBookings(
  token?: string
): Promise<UserBooking[]> {
  let response: Response;
  try {
    response = await fetch(apiUrl('/api/bookings/me'), {
      method: 'GET',
      headers: {
        ...buildAuthHeaders(token),
      },
    });
  } catch {
    throw new BookingsApiError(
      'Unable to load your bookings due to a network error. Please try again.',
      0
    );
  }

  if (!response.ok) {
    const message = await readSafeErrorMessage(
      response,
      'Unable to load your bookings. Please try again.'
    );
    throw new BookingsApiError(message, response.status);
  }

  const payload: unknown = await response.json();
  return extractBookingsArray(payload)
    .map(normalizeBooking)
    .filter((item): item is UserBooking => item !== null);
}

export async function cancelBooking(
  bookingId: string,
  token?: string
): Promise<CancelBookingResponse> {
  let response: Response;
  try {
    response = await fetch(
      apiUrl(`/api/bookings/${encodeURIComponent(bookingId)}/cancel`),
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildAuthHeaders(token),
        },
      }
    );
  } catch {
    throw new BookingsApiError(
      'Unable to cancel booking due to a network error. Please try again.',
      0
    );
  }

  if (!response.ok) {
    const message = await readSafeErrorMessage(
      response,
      'Unable to cancel this booking. Please try again.'
    );
    throw new BookingsApiError(message, response.status);
  }

  try {
    const data: unknown = await response.json();
    if (data && typeof data === 'object') {
      return data as CancelBookingResponse;
    }
  } catch {
    return { status: 'CANCELLED' };
  }

  return { status: 'CANCELLED' };
}
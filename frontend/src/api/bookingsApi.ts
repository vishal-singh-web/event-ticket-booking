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
    response = await fetch(`/api/events/${encodeURIComponent(eventId)}/book`, {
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
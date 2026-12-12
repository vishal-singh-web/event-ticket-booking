import { hasDatabaseUrl, pool, withTransaction } from '../db/pool.js';
import { parsePositiveIntegerSeats } from '../utils/eventValidation.js';
import {
  EventError,
  bookingsStore,
  eventsStore,
  type BookingRecord,
  type EventCategory,
  type EventRecord,
  type UserBookingView,
} from './eventService.js';

interface DbEventRow {
  id: string | number;
  event_code: string;
  name: string;
  venue: string;
  category: EventCategory;
  date_time: string | Date;
  ticket_price: string | number;
  seats_available: string | number;
}

interface DbBookingRow {
  id: string | number;
  event_id: string | number | null;
  user_id: string | number;
  tickets: string | number;
  total_price: string | number;
  status: 'confirmed' | 'cancelled';
  booked_at: string | Date;
}

interface DbUserBookingJoinedRow extends DbBookingRow {
  event_code: string | null;
  event_name: string | null;
  event_venue: string | null;
  event_category: EventCategory | null;
  event_date_time: string | Date | null;
  event_ticket_price: string | number | null;
}

function toIsoString(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function mapRowToEvent(row: DbEventRow): EventRecord {
  return {
    id: String(row.id),
    eventCode: row.event_code,
    name: row.name,
    venue: row.venue,
    category: row.category,
    dateTime: toIsoString(row.date_time),
    ticketPrice: Number(row.ticket_price),
    seatsAvailable: Number(row.seats_available),
  };
}

function mapRowToBooking(row: DbBookingRow): BookingRecord {
  return {
    id: String(row.id),
    eventId: row.event_id === null ? '' : String(row.event_id),
    userId: String(row.user_id),
    tickets: Number(row.tickets),
    totalPrice: Number(row.total_price),
    status: row.status,
    bookedAt: toIsoString(row.booked_at),
  };
}


function parseTimestampMs(dateTime: string): number {
  return Date.parse(dateTime);
}

function isUpcomingTimestamp(dateTime: string, nowMs: number): boolean {
  const eventMs = parseTimestampMs(dateTime);
  return !Number.isNaN(eventMs) && eventMs > nowMs;
}

function calculateTotalPrice(ticketPrice: number, tickets: number): number {
  return Number((ticketPrice * tickets).toFixed(2));
}


function parseRequestedTickets(rawBody: unknown): number {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    throw new EventError(400, 'Request body is required');
  }

  const tickets = (rawBody as Record<string, unknown>).tickets;
  return parsePositiveIntegerSeats(tickets, 'tickets', (message) => {
    throw new EventError(400, message);
  });
}

let bookingCounter = 1;

export async function bookEvent(
  eventId: string,
  userId: string,
  rawBody: unknown,
  nowMs: number = Date.now()
): Promise<{ booking: BookingRecord }> {
  const tickets = parseRequestedTickets(rawBody);

  if (!hasDatabaseUrl()) {
    const existing = eventsStore.get(eventId);
    if (!existing) {
      throw new EventError(404, 'Event not found');
    }

    if (!isUpcomingTimestamp(existing.dateTime, nowMs)) {
      throw new EventError(400, 'Cannot book tickets for a past or started event');
    }

    if (existing.seatsAvailable === 0 || tickets > existing.seatsAvailable) {
      throw new EventError(400, 'Insufficient seats available');
    }

    eventsStore.set(eventId, {
      ...existing,
      seatsAvailable: existing.seatsAvailable - tickets,
    });

    const booking: BookingRecord = {
      id: `bkg_${bookingCounter++}`,
      eventId: existing.id,
      userId,
      tickets,
      totalPrice: calculateTotalPrice(existing.ticketPrice, tickets),
      status: 'confirmed',
      bookedAt: new Date(nowMs).toISOString(),
    };

    bookingsStore.set(booking.id, booking);
    return { booking };
  }

  return withTransaction(async (client) => {
    const eventRes = await client.query<DbEventRow>(
      `SELECT id, event_code, name, venue, category, date_time, ticket_price, seats_available
       FROM events
       WHERE id = $1
       FOR UPDATE`,
      [eventId]
    );

    const eventRow = eventRes.rows[0];
    if (!eventRow) {
      throw new EventError(404, 'Event not found');
    }

    const event = mapRowToEvent(eventRow);
    if (!isUpcomingTimestamp(event.dateTime, nowMs)) {
      throw new EventError(400, 'Cannot book tickets for a past or started event');
    }

    const decrementedRes = await client.query<DbEventRow>(
      `UPDATE events
       SET seats_available = seats_available - $1,
           updated_at = NOW()
       WHERE id = $2 AND seats_available >= $1
       RETURNING id, event_code, name, venue, category, date_time, ticket_price, seats_available`,
      [tickets, eventId]
    );

    if (decrementedRes.rowCount === 0) {
      throw new EventError(400, 'Insufficient seats available');
    }

    const totalPrice = calculateTotalPrice(event.ticketPrice, tickets);
    const bookedAt = new Date(nowMs).toISOString();

    const bookingRes = await client.query<DbBookingRow>(
      `INSERT INTO bookings (event_id, user_id, tickets, total_price, status, booked_at)
       VALUES ($1, $2, $3, $4, $5, $6::timestamptz)
       RETURNING id, event_id, user_id, tickets, total_price, status, booked_at`,
      [eventId, userId, tickets, totalPrice, 'confirmed', bookedAt]
    );

    const bookingRow = bookingRes.rows[0];
    if (!bookingRow) {
      throw new EventError(500, 'Failed to create booking');
    }

    return { booking: mapRowToBooking(bookingRow) };
  });
}

export async function getUserBookings(userId: string): Promise<UserBookingView[]> {
  if (!hasDatabaseUrl()) {
    return Array.from(bookingsStore.values())
      .filter((booking) => booking.userId === userId)
      .sort((a, b) => a.bookedAt.localeCompare(b.bookedAt) || a.id.localeCompare(b.id))
      .map((booking) => {
        const linkedEvent = eventsStore.get(booking.eventId);
        return {
          ...booking,
          event: linkedEvent
            ? {
                eventCode: linkedEvent.eventCode,
                name: linkedEvent.name,
                venue: linkedEvent.venue,
                category: linkedEvent.category,
                dateTime: linkedEvent.dateTime,
                ticketPrice: linkedEvent.ticketPrice,
              }
            : null,
        };
      });
  }

  const result = await pool.query<DbUserBookingJoinedRow>(
    `SELECT b.id,
            b.event_id,
            b.user_id,
            b.tickets,
            b.total_price,
            b.status,
            b.booked_at,
            e.event_code,
            e.name AS event_name,
            e.venue AS event_venue,
            e.category AS event_category,
            e.date_time AS event_date_time,
            e.ticket_price AS event_ticket_price
     FROM bookings b
     LEFT JOIN events e ON e.id = b.event_id
     WHERE b.user_id = $1
     ORDER BY b.booked_at ASC, b.id ASC`,
    [userId]
  );

  return result.rows.map((row) => {
    const base = mapRowToBooking(row);
    const hasEvent =
      row.event_code !== null &&
      row.event_name !== null &&
      row.event_venue !== null &&
      row.event_category !== null &&
      row.event_date_time !== null &&
      row.event_ticket_price !== null;

    return {
      ...base,
      event: hasEvent
        ? {
            eventCode: row.event_code!,
            name: row.event_name!,
            venue: row.event_venue!,
            category: row.event_category!,
            dateTime: toIsoString(row.event_date_time!),
            ticketPrice: Number(row.event_ticket_price!),
          }
        : null,
    };
  });
}

export async function cancelBooking(
  bookingId: string,
  userId: string,
  nowMs: number = Date.now()
): Promise<BookingRecord> {
  if (!hasDatabaseUrl()) {
    const booking = bookingsStore.get(bookingId);
    if (!booking) {
      throw new EventError(404, 'Booking not found');
    }

    if (booking.userId !== userId) {
      throw new EventError(403, 'You are not authorized to cancel this booking');
    }

    if (booking.status === 'cancelled') {
      throw new EventError(409, 'Booking is already cancelled');
    }

    const event = eventsStore.get(booking.eventId);
    if (event && Date.parse(event.dateTime) <= nowMs) {
      throw new EventError(400, 'Cannot cancel booking for an event that has already started');
    }

    booking.status = 'cancelled';
    if (event) {
      event.seatsAvailable += booking.tickets;
    }

    return { ...booking };
  }

  return withTransaction(async (client) => {
    const bookingRes = await client.query<DbBookingRow>(
      `SELECT id, event_id, user_id, tickets, total_price, status, booked_at
       FROM bookings
       WHERE id = $1
       FOR UPDATE`,
      [bookingId]
    );

    const bookingRow = bookingRes.rows[0];
    if (!bookingRow) {
      throw new EventError(404, 'Booking not found');
    }

    const booking = mapRowToBooking(bookingRow);
    if (booking.userId !== userId) {
      throw new EventError(403, 'You are not authorized to cancel this booking');
    }

    if (booking.status === 'cancelled') {
      throw new EventError(409, 'Booking is already cancelled');
    }

    if (booking.eventId) {
      const eventRes = await client.query<{ id: string | number; date_time: string | Date }>(
        `SELECT id, date_time
         FROM events
         WHERE id = $1
         FOR UPDATE`,
        [booking.eventId]
      );

      const eventRow = eventRes.rows[0];
      if (eventRow && Date.parse(toIsoString(eventRow.date_time)) <= nowMs) {
        throw new EventError(
          400,
          'Cannot cancel booking for an event that has already started'
        );
      }
    }

    const cancelledRes = await client.query<DbBookingRow>(
      `UPDATE bookings
       SET status = 'cancelled',
           cancelled_at = NOW()
       WHERE id = $1 AND user_id = $2 AND status = 'confirmed'
       RETURNING id, event_id, user_id, tickets, total_price, status, booked_at`,
      [bookingId, userId]
    );

    const cancelledRow = cancelledRes.rows[0];
    if (!cancelledRow) {
      throw new EventError(409, 'Booking is already cancelled');
    }

    if (cancelledRow.event_id !== null) {
      await client.query(
        `UPDATE events
         SET seats_available = seats_available + $1,
             updated_at = NOW()
         WHERE id = $2`,
        [booking.tickets, String(cancelledRow.event_id)]
      );
    }

    return mapRowToBooking(cancelledRow);
  });
}

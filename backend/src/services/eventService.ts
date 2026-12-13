import { hasDatabaseUrl, pool } from '../db/pool.js';
import {
  validateCreateEventInput,
  validateUpdateEventInput,
  parsePositiveIntegerSeats,
  type EventCategory,
  type NormalizedEventInput,
} from '../utils/eventValidation.js';
import {
  parseSearchFilters,
  type ParsedSearchFilters,
  type SearchEventsQuery,
} from '../utils/eventSearchQuery.js';

export type { EventCategory, SearchEventsQuery };

export interface EventRecord extends NormalizedEventInput {
  id: string;
}

export interface UpdateEventInput {
  eventCode?: unknown;
  name?: unknown;
  venue?: unknown;
  category?: unknown;
  dateTime?: unknown;
  ticketPrice?: unknown;
  seatsAvailable?: unknown;
}

export interface BookingRecord {
  id: string;
  eventId: string;
  userId: string;
  tickets: number;
  totalPrice: number;
  status: 'confirmed' | 'cancelled';
  bookedAt: string;
}

export interface BookingEventSummary {
  eventCode: string;
  name: string;
  venue: string;
  category: EventCategory;
  dateTime: string;
  ticketPrice: number;
}

export interface UserBookingView extends BookingRecord {
  event: BookingEventSummary | null;
}

export class EventError extends Error {
  public readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.name = 'EventError';
  }
}

export const eventsStore = new Map<string, EventRecord>();
export const bookingsStore = new Map<string, BookingRecord>();

let eventCounter = 1;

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

function getPgErrorCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }
  const err = error as { code?: unknown; cause?: { code?: unknown } };
  if (typeof err.code === 'string') {
    return err.code;
  }
  if (typeof err.cause?.code === 'string') {
    return err.cause.code;
  }
  return undefined;
}

function toIsoString(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function serializeEvent(event: EventRecord): EventRecord {
  return {
    id: event.id,
    eventCode: event.eventCode,
    name: event.name,
    venue: event.venue,
    category: event.category,
    dateTime: event.dateTime,
    ticketPrice: event.ticketPrice,
    seatsAvailable: event.seatsAvailable,
  };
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

function parseTimestampMs(dateTime: string): number {
  return Date.parse(dateTime);
}

function isUpcomingTimestamp(dateTime: string, nowMs: number): boolean {
  const eventMs = parseTimestampMs(dateTime);
  return !Number.isNaN(eventMs) && eventMs > nowMs;
}

function compareTextDeterministic(a: string, b: string): number {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
}

function compareEventsAscendingWithTieBreak(a: EventRecord, b: EventRecord): number {
  const timeDelta = parseTimestampMs(a.dateTime) - parseTimestampMs(b.dateTime);
  if (timeDelta !== 0) {
    return timeDelta;
  }

  const idDelta = compareTextDeterministic(a.id, b.id);
  if (idDelta !== 0) {
    return idDelta;
  }

  return compareTextDeterministic(a.eventCode, b.eventCode);
}

function matchesTextAndCategory(event: EventRecord, filters: ParsedSearchFilters): boolean {
  const hasNameFilter = filters.name !== null;
  const hasVenueFilter = filters.venue !== null;

  if (hasNameFilter || hasVenueFilter) {
    const matchesName =
      hasNameFilter && event.name.toLowerCase().includes(filters.name!);
    const matchesVenue =
      hasVenueFilter && event.venue.toLowerCase().includes(filters.venue!);

    if (!matchesName && !matchesVenue) {
      return false;
    }
  }

  if (filters.category !== null && event.category.toLowerCase() !== filters.category) {
    return false;
  }

  return true;
}

function matchesDateRange(event: EventRecord, filters: ParsedSearchFilters): boolean {
  const eventMs = parseTimestampMs(event.dateTime);
  if (filters.startDateMs !== null && eventMs < filters.startDateMs) {
    return false;
  }
  if (filters.endDateMs !== null && eventMs > filters.endDateMs) {
    return false;
  }
  return true;
}

function matchesPriceRange(event: EventRecord, filters: ParsedSearchFilters): boolean {
  if (filters.minPrice !== null && event.ticketPrice < filters.minPrice) {
    return false;
  }
  if (filters.maxPrice !== null && event.ticketPrice > filters.maxPrice) {
    return false;
  }
  return true;
}

function hasInvertedRange(filters: ParsedSearchFilters): boolean {
  const invertedDates =
    filters.startDateMs !== null &&
    filters.endDateMs !== null &&
    filters.startDateMs > filters.endDateMs;
  const invertedPrices =
    filters.minPrice !== null && filters.maxPrice !== null && filters.minPrice > filters.maxPrice;

  return invertedDates || invertedPrices;
}

function hasDuplicateEventCodeInMemory(eventCode: string, excludeEventId?: string): boolean {
  const normalizedTarget = eventCode.trim().toLowerCase();
  for (const [id, event] of eventsStore.entries()) {
    if (id !== excludeEventId && event.eventCode.trim().toLowerCase() === normalizedTarget) {
      return true;
    }
  }
  return false;
}

function parseAddedSeats(rawBody: unknown): number {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    throw new EventError(400, 'Request body is required');
  }

  const seats = (rawBody as Record<string, unknown>).seats;
  return parsePositiveIntegerSeats(seats, 'seats', (message) => {
    throw new EventError(400, message);
  });
}

export async function listUpcomingEvents(nowMs: number = Date.now()): Promise<EventRecord[]> {
  if (!hasDatabaseUrl()) {
    const results: EventRecord[] = [];
    for (const event of eventsStore.values()) {
      if (isUpcomingTimestamp(event.dateTime, nowMs)) {
        results.push(serializeEvent(event));
      }
    }
    return results.sort(compareEventsAscendingWithTieBreak);
  }

  const nowIso = new Date(nowMs).toISOString();
  const result = await pool.query<DbEventRow>(
    `SELECT id, event_code, name, venue, category, date_time, ticket_price, seats_available
     FROM events
     WHERE date_time > $1::timestamptz`,
    [nowIso]
  );

  return result.rows.map(mapRowToEvent).sort(compareEventsAscendingWithTieBreak);
}

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

export async function searchEvents(
  query: SearchEventsQuery = {},
  nowMs: number = Date.now()
): Promise<EventRecord[]> {
  const filters = parseSearchFilters(query, (message) => {
    throw new EventError(400, message);
  });

  if (hasInvertedRange(filters)) {
    return [];
  }

  if (!hasDatabaseUrl()) {
    const results: EventRecord[] = [];
    for (const event of eventsStore.values()) {
      if (
        isUpcomingTimestamp(event.dateTime, nowMs) &&
        matchesTextAndCategory(event, filters) &&
        matchesDateRange(event, filters) &&
        matchesPriceRange(event, filters)
      ) {
        results.push(serializeEvent(event));
      }
    }
    return results.sort(compareEventsAscendingWithTieBreak);
  }

  const params: unknown[] = [new Date(nowMs).toISOString()];
  const conditions: string[] = ['date_time > $1::timestamptz'];

  const textConditions: string[] = [];

  if (filters.name !== null) {
    params.push(`%${escapeLikePattern(filters.name)}%`);
    textConditions.push(`lower(name) LIKE $${params.length} ESCAPE '\\'`);
  }

  if (filters.venue !== null) {
    params.push(`%${escapeLikePattern(filters.venue)}%`);
    textConditions.push(`lower(venue) LIKE $${params.length} ESCAPE '\\'`);
  }

  if (textConditions.length > 0) {
    conditions.push(`(${textConditions.join(' OR ')})`);
  }

  if (filters.category !== null) {
    params.push(filters.category);
    conditions.push(`lower(category) = $${params.length}`);
  }

  if (filters.startDateMs !== null) {
    params.push(new Date(filters.startDateMs).toISOString());
    conditions.push(`date_time >= $${params.length}::timestamptz`);
  }

  if (filters.endDateMs !== null) {
    params.push(new Date(filters.endDateMs).toISOString());
    conditions.push(`date_time <= $${params.length}::timestamptz`);
  }

  if (filters.minPrice !== null) {
    params.push(filters.minPrice);
    conditions.push(`ticket_price >= $${params.length}`);
  }

  if (filters.maxPrice !== null) {
    params.push(filters.maxPrice);
    conditions.push(`ticket_price <= $${params.length}`);
  }

  const result = await pool.query<DbEventRow>(
    `SELECT id, event_code, name, venue, category, date_time, ticket_price, seats_available
     FROM events
     WHERE ${conditions.join(' AND ')}`,
    params
  );

  return result.rows.map(mapRowToEvent).sort(compareEventsAscendingWithTieBreak);
}

export async function createEvent(rawInput: unknown): Promise<{ event: EventRecord }> {
  if (!rawInput || typeof rawInput !== 'object'|| Array.isArray(rawInput)) {
    throw new EventError(400, 'Request body is required');
  }

  const normalized = validateCreateEventInput(rawInput as Record<string, unknown>, (message) => {
    throw new EventError(400, message);
  });

  if (!hasDatabaseUrl()) {
    if (hasDuplicateEventCodeInMemory(normalized.eventCode)) {
      throw new EventError(409, 'An event with this eventCode already exists');
    }

    const event: EventRecord = {
      id: `evt_${eventCounter++}`,
      ...normalized,
    };

    eventsStore.set(event.id, event);
    return { event: serializeEvent(event) };
  }

  try {
    const result = await pool.query<DbEventRow>(
      `INSERT INTO events (event_code, name, venue, category, date_time, ticket_price, seats_available)
       VALUES ($1, $2, $3, $4, $5::timestamptz, $6, $7)
       RETURNING id, event_code, name, venue, category, date_time, ticket_price, seats_available`,
      [
        normalized.eventCode,
        normalized.name,
        normalized.venue,
        normalized.category,
        normalized.dateTime,
        normalized.ticketPrice,
        normalized.seatsAvailable,
      ]
    );

    const row = result.rows[0];
    if (!row) {
      throw new EventError(500, 'Failed to create event');
    }

    return { event: mapRowToEvent(row) };
  } catch (error) {
    if (getPgErrorCode(error) === '23505') {
      throw new EventError(409, 'An event with this eventCode already exists');
    }
    throw error;
  }
}

export async function updateEvent(
  eventId: string,
  rawPatch: unknown,
  nowMs: number = Date.now()
): Promise<{ event: EventRecord }> {
  if (!rawPatch || typeof rawPatch !== 'object' || Array.isArray(rawPatch)) {
    throw new EventError(400, 'Request body is required');
  }

  if (!hasDatabaseUrl()) {
    const existing = eventsStore.get(eventId);
    if (!existing) {
      throw new EventError(404, 'Event not found');
    }

    const normalized = validateUpdateEventInput(
      existing,
      rawPatch as Record<string, unknown>,
      (message) => {
        throw new EventError(400, message);
      }
    );

    if (new Date(normalized.dateTime).getTime() <= nowMs) {
      throw new EventError(400, 'dateTime must be in the future');
    }

    if (hasDuplicateEventCodeInMemory(normalized.eventCode, eventId)) {
      throw new EventError(409, 'An event with this eventCode already exists');
    }

    const updated: EventRecord = {
      id: existing.id,
      ...normalized,
    };

    eventsStore.set(eventId, updated);
    return { event: serializeEvent(updated) };
  }

  const existingRes = await pool.query<DbEventRow>(
    `SELECT id, event_code, name, venue, category, date_time, ticket_price, seats_available
     FROM events
     WHERE id = $1`,
    [eventId]
  );

  const existingRow = existingRes.rows[0];
  if (!existingRow) {
    throw new EventError(404, 'Event not found');
  }

  const existing = mapRowToEvent(existingRow);
  const normalized = validateUpdateEventInput(
    existing,
    rawPatch as Record<string, unknown>,
    (message) => {
      throw new EventError(400, message);
    }
  );

  if (new Date(normalized.dateTime).getTime() <= nowMs) {
    throw new EventError(400, 'dateTime must be in the future');
  }

  try {
    const updatedRes = await pool.query<DbEventRow>(
      `UPDATE events
       SET event_code = $1,
           name = $2,
           venue = $3,
           category = $4,
           date_time = $5::timestamptz,
           ticket_price = $6,
           seats_available = $7,
           updated_at = NOW()
       WHERE id = $8
       RETURNING id, event_code, name, venue, category, date_time, ticket_price, seats_available`,
      [
        normalized.eventCode,
        normalized.name,
        normalized.venue,
        normalized.category,
        normalized.dateTime,
        normalized.ticketPrice,
        normalized.seatsAvailable,
        eventId,
      ]
    );

    const updatedRow = updatedRes.rows[0];
    if (!updatedRow) {
      throw new EventError(404, 'Event not found');
    }

    return { event: mapRowToEvent(updatedRow) };
  } catch (error) {
    if (getPgErrorCode(error) === '23505') {
      throw new EventError(409, 'An event with this eventCode already exists');
    }
    throw error;
  }
}

export async function deleteEvent(eventId: string): Promise<void> {
  if (!hasDatabaseUrl()) {
    const existing = eventsStore.get(eventId);
    if (!existing) {
      throw new EventError(404, 'Event not found');
    }
    eventsStore.delete(eventId);
    return;
  }

  try {
    const result = await pool.query(
      `DELETE FROM events
       WHERE id = $1
       RETURNING id`,
      [eventId]
    );

    if (result.rowCount === 0) {
      throw new EventError(404, 'Event not found');
    }
  } catch (error) {
    if (getPgErrorCode(error) === '23503') {
      throw new EventError(409, 'Cannot delete event with existing bookings');
    }
    throw error;
  }
}

export async function addEventSeats(eventId: string, rawBody: unknown): Promise<{ event: EventRecord }> {
  const seatsToAdd = parseAddedSeats(rawBody);

  if (!hasDatabaseUrl()) {
    const existing = eventsStore.get(eventId);
    if (!existing) {
      throw new EventError(404, 'Event not found');
    }

    const updated: EventRecord = {
      ...existing,
      seatsAvailable: existing.seatsAvailable + seatsToAdd,
    };

    eventsStore.set(eventId, updated);
    return { event: serializeEvent(updated) };
  }

  const result = await pool.query<DbEventRow>(
    `UPDATE events
     SET seats_available = seats_available + $1,
         updated_at = NOW()
     WHERE id = $2
     RETURNING id, event_code, name, venue, category, date_time, ticket_price, seats_available`,
    [seatsToAdd, eventId]
  );

  const row = result.rows[0];
  if (!row) {
    throw new EventError(404, 'Event not found');
  }

  return { event: mapRowToEvent(row) };
}



export { bookEvent, getUserBookings, cancelBooking } from './bookingService.js';

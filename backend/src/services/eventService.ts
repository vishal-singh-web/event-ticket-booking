import {
  validateCreateEventInput,
  type EventCategory,
  type NormalizedEventInput,
} from '../utils/eventValidation.js';
import {
  parseSearchFilters,
  type ParsedSearchFilters,
  type SearchEventsQuery,
} from '../utils/eventSearchQuery.js';
import { validateUpdateEventInput,parsePositiveIntegerSeats } from '../utils/eventValidation.js';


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

type EventPredicate = (event: EventRecord) => boolean;

const ALLOWED_CATEGORIES: ReadonlySet<string> = new Set([
  'concert',
  'conference',
  'sports',
  'theatre',
]);

const ISO_8601_WITH_OFFSET_OR_Z =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

export class EventError extends Error {
  public readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.name = 'EventError';
  }
}

export const eventsStore = new Map<string, EventRecord>();

let eventCounter = 1;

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

function queryUpcomingEvents(nowMs: number, predicate: EventPredicate): EventRecord[] {
  const results: EventRecord[] = [];

  for (const event of eventsStore.values()) {
    if (isUpcomingTimestamp(event.dateTime, nowMs) && predicate(event)) {
      results.push(serializeEvent(event));
    }
  }

  return results.sort(compareEventsAscendingWithTieBreak);
}

function matchesTextAndCategory(event: EventRecord, filters: ParsedSearchFilters): boolean {
  if (filters.name !== null && !event.name.toLowerCase().includes(filters.name)) {
    return false;
  }
  if (filters.venue !== null && !event.venue.toLowerCase().includes(filters.venue)) {
    return false;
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

function hasDuplicateEventCode(eventCode: string, excludeEventId?: string): boolean {
  const normalizedTarget = eventCode.trim().toLowerCase();
  for (const [id, event] of eventsStore.entries()) {
    if (id !== excludeEventId && event.eventCode.trim().toLowerCase() === normalizedTarget) {
      return true;
    }
  }
  return false;
}

function parseNonEmptyTrimmedString(value: unknown, fieldName: string): string {
  if (typeof value !== 'string') {
    throw new EventError(400, `${fieldName} must be a non-empty string`);
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new EventError(400, `${fieldName} cannot be empty`);
  }
  return trimmed;
}

function parseUpdatedCategory(value: unknown): EventCategory {
  if (typeof value !== 'string') {
    throw new EventError(400, 'category must be a valid event category');
  }
  const normalized = value.trim().toLowerCase();
  if (!ALLOWED_CATEGORIES.has(normalized)) {
    throw new EventError(400, 'category is not supported');
  }
  return normalized as EventCategory;
}

function parseUpdatedDateTime(value: unknown, nowMs: number): string {
  if (typeof value !== 'string') {
    throw new EventError(400, 'dateTime must be a valid ISO-8601 timestamp');
  }
  const trimmed = value.trim();
  if (!ISO_8601_WITH_OFFSET_OR_Z.test(trimmed)) {
    throw new EventError(400, 'dateTime must be a valid ISO-8601 timestamp');
  }
  const parsedMs = Date.parse(trimmed);
  if (Number.isNaN(parsedMs)) {
    throw new EventError(400, 'dateTime must be a valid ISO-8601 timestamp');
  }
  if (parsedMs <= nowMs) {
    throw new EventError(400, 'dateTime must be in the future');
  }
  return trimmed;
}

function parseUpdatedTicketPrice(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new EventError(400, 'ticketPrice must be a positive number');
  }
  return value;
}

function parseUpdatedSeatsAvailable(value: unknown): number {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    !Number.isInteger(value) ||
    value <= 0
  ) {
    throw new EventError(400, 'seatsAvailable must be a positive integer');
  }
  return value;
}

export function listUpcomingEvents(nowMs: number = Date.now()): EventRecord[] {
  return queryUpcomingEvents(nowMs, () => true);
}

export function searchEvents(
  query: SearchEventsQuery = {},
  nowMs: number = Date.now()
): EventRecord[] {
  const filters = parseSearchFilters(query, (message) => {
    throw new EventError(400, message);
  });

  if (hasInvertedRange(filters)) {
    return [];
  }

  return queryUpcomingEvents(
    nowMs,
    (event) =>
      matchesTextAndCategory(event, filters) &&
      matchesDateRange(event, filters) &&
      matchesPriceRange(event, filters)
  );
}

export function createEvent(rawInput: unknown): { event: EventRecord } {
  if (!rawInput || typeof rawInput !== 'object') {
    throw new EventError(400, 'Request body is required');
  }

  const normalized = validateCreateEventInput(rawInput as Record<string, unknown>, (message) => {
    throw new EventError(400, message);
  });

  if (hasDuplicateEventCode(normalized.eventCode)) {
    throw new EventError(409, 'An event with this eventCode already exists');
  }

  const event: EventRecord = {
    id: `evt_${eventCounter++}`,
    ...normalized,
  };

  eventsStore.set(event.id, event);

  return { event: serializeEvent(event) };
}

export function updateEvent(
  eventId: string,
  rawPatch: unknown,
  nowMs: number = Date.now()
): { event: EventRecord } {
  const existing = eventsStore.get(eventId);
  if (!existing) {
    throw new EventError(404, 'Event not found');
  }

  if (!rawPatch || typeof rawPatch !== 'object' || Array.isArray(rawPatch)) {
    throw new EventError(400, 'Request body is required');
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

  if (hasDuplicateEventCode(normalized.eventCode, eventId)) {
    throw new EventError(409, 'An event with this eventCode already exists');
  }

  const updated: EventRecord = {
    id: existing.id,
    ...normalized,
  };

  eventsStore.set(eventId, updated);
  return { event: serializeEvent(updated) };
}

export function deleteEvent(eventId: string): void {
  const existing = eventsStore.get(eventId);
  if (!existing) {
    throw new EventError(404, 'Event not found');
  }

  eventsStore.delete(eventId);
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

export function addEventSeats(eventId: string, rawBody: unknown): { event: EventRecord } {
  const existing = eventsStore.get(eventId);
  if (!existing) {
    throw new EventError(404, 'Event not found');
  }

  const seatsToAdd = parseAddedSeats(rawBody);
  const updated: EventRecord = {
    ...existing,
    seatsAvailable: existing.seatsAvailable + seatsToAdd,
  };

  eventsStore.set(eventId, updated);
  return { event: serializeEvent(updated) };
}
export interface BookingRecord {
  id: string;
  eventId: string;
  userId: string;
  tickets: number;
  totalPrice: number;
  status: 'confirmed';
  bookedAt: string;
}

export const bookingsStore = new Map<string, BookingRecord>();

let bookingCounter = 1;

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

export function bookEvent(
  eventId: string,
  userId: string,
  rawBody: unknown,
  nowMs: number = Date.now()
): { booking: BookingRecord } {
  const existing = eventsStore.get(eventId);
  if (!existing) {
    throw new EventError(404, 'Event not found');
  }

  const tickets = parseRequestedTickets(rawBody);

  if (!isUpcomingTimestamp(existing.dateTime, nowMs)) {
    throw new EventError(400, 'Cannot book tickets for a past or started event');
  }

  if (existing.seatsAvailable === 0 || tickets > existing.seatsAvailable) {
    throw new EventError(400, 'Insufficient seats available');
  }

  const updatedEvent: EventRecord = {
    ...existing,
    seatsAvailable: existing.seatsAvailable - tickets,
  };
  eventsStore.set(eventId, updatedEvent);

  const booking: BookingRecord = {
    id: `bkg_${bookingCounter++}`,
    eventId,
    userId,
    tickets,
    totalPrice: calculateTotalPrice(existing.ticketPrice, tickets),
    status: 'confirmed',
    bookedAt: new Date(nowMs).toISOString(),
  };

  bookingsStore.set(booking.id, booking);
  return { booking };
}
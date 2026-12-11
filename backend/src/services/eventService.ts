// src/services/eventService.ts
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

export type { EventCategory, SearchEventsQuery };

export interface EventRecord extends NormalizedEventInput {
  id: string;
}

type EventPredicate = (event: EventRecord) => boolean;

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

function hasDuplicateEventCode(eventCode: string): boolean {
  const normalizedTarget = eventCode.toLowerCase();
  for (const event of eventsStore.values()) {
    if (event.eventCode.toLowerCase() === normalizedTarget) {
      return true;
    }
  }
  return false;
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
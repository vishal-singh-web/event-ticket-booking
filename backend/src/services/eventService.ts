// src/services/eventService.ts
import {
  validateCreateEventInput,
  type EventCategory,
  type NormalizedEventInput,
} from '../utils/eventValidation.js';

export type { EventCategory };

export interface EventRecord extends NormalizedEventInput {
  id: string;
}

export interface SearchEventsQuery {
  name?: unknown;
  venue?: unknown;
  category?: unknown;
  startDate?: unknown;
  endDate?: unknown;
  minPrice?: unknown;
  maxPrice?: unknown;
}

interface ParsedSearchFilters {
  name: string | null;
  venue: string | null;
  category: string | null;
  startDateMs: number | null;
  endDateMs: number | null;
  minPrice: number | null;
  maxPrice: number | null;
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

let eventCounter = 1;

const ISO_8601_WITH_OFFSET_OR_Z =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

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

function hasDuplicateEventCode(eventCode: string): boolean {
  const normalizedTarget = eventCode.toLowerCase();
  for (const event of eventsStore.values()) {
    if (event.eventCode.toLowerCase() === normalizedTarget) {
      return true;
    }
  }
  return false;
}

function parseOptionalTrimmedLower(value: unknown): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    throw new EventError(400, 'Invalid text filter parameter');
  }
  const trimmed = value.trim().toLowerCase();
  return trimmed.length > 0 ? trimmed : null;
}

function parseOptionalIsoDateQueryParam(value: unknown, label: string): number | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    throw new EventError(400, `${label} must be a valid ISO-8601 timestamp`);
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (!ISO_8601_WITH_OFFSET_OR_Z.test(trimmed)) {
    throw new EventError(400, `${label} must be a valid ISO-8601 timestamp`);
  }
  const parsedMs = Date.parse(trimmed);
  if (Number.isNaN(parsedMs)) {
    throw new EventError(400, `${label} must be a valid ISO-8601 timestamp`);
  }
  return parsedMs;
}

function parseOptionalPriceQueryParam(value: unknown, label: string): number | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value === 'boolean' || typeof value === 'object') {
    throw new EventError(400, `${label} must be a valid non-negative number`);
  }
  const rawStr = typeof value === 'number' ? String(value) : String(value).trim();
  if (rawStr.length === 0) {
    return null;
  }
  const parsed = Number(rawStr);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new EventError(400, `${label} must be a finite non-negative number`);
  }
  return parsed;
}

function parseSearchFilters(query: SearchEventsQuery): ParsedSearchFilters {
  return {
    name: parseOptionalTrimmedLower(query.name),
    venue: parseOptionalTrimmedLower(query.venue),
    category: parseOptionalTrimmedLower(query.category),
    startDateMs: parseOptionalIsoDateQueryParam(query.startDate, 'startDate'),
    endDateMs: parseOptionalIsoDateQueryParam(query.endDate, 'endDate'),
    minPrice: parseOptionalPriceQueryParam(query.minPrice, 'minPrice'),
    maxPrice: parseOptionalPriceQueryParam(query.maxPrice, 'maxPrice'),
  };
}

function matchesSearchFilters(event: EventRecord, filters: ParsedSearchFilters): boolean {
  if (filters.name !== null && !event.name.toLowerCase().includes(filters.name)) {
    return false;
  }

  if (filters.venue !== null && !event.venue.toLowerCase().includes(filters.venue)) {
    return false;
  }

  if (filters.category !== null && event.category.toLowerCase() !== filters.category) {
    return false;
  }

  const eventMs = parseTimestampMs(event.dateTime);
  if (filters.startDateMs !== null && eventMs < filters.startDateMs) {
    return false;
  }
  if (filters.endDateMs !== null && eventMs > filters.endDateMs) {
    return false;
  }

  if (filters.minPrice !== null && event.ticketPrice < filters.minPrice) {
    return false;
  }
  if (filters.maxPrice !== null && event.ticketPrice > filters.maxPrice) {
    return false;
  }

  return true;
}

export function listUpcomingEvents(nowMs: number = Date.now()): EventRecord[] {
  const upcoming: EventRecord[] = [];

  for (const event of eventsStore.values()) {
    if (isUpcomingTimestamp(event.dateTime, nowMs)) {
      upcoming.push(serializeEvent(event));
    }
  }

  return upcoming.sort(compareEventsAscendingWithTieBreak);
}

export function searchEvents(
  query: SearchEventsQuery = {},
  nowMs: number = Date.now()
): EventRecord[] {
  const filters = parseSearchFilters(query);

  if (
    filters.startDateMs !== null &&
    filters.endDateMs !== null &&
    filters.startDateMs > filters.endDateMs
  ) {
    return [];
  }

  if (filters.minPrice !== null && filters.maxPrice !== null && filters.minPrice > filters.maxPrice) {
    return [];
  }

  const matches: EventRecord[] = [];

  for (const event of eventsStore.values()) {
    if (!isUpcomingTimestamp(event.dateTime, nowMs)) {
      continue;
    }
    if (matchesSearchFilters(event, filters)) {
      matches.push(serializeEvent(event));
    }
  }

  return matches.sort(compareEventsAscendingWithTieBreak);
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
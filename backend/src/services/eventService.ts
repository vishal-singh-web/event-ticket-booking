export type EventCategory = 'concert' | 'conference' | 'sports' | 'theatre';

export interface EventRecord {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: EventCategory;
  dateTime: string;
  ticketPrice: number;
  seatsAvailable: number;
}

export interface CreateEventRawInput {
  eventCode?: unknown;
  name?: unknown;
  venue?: unknown;
  category?: unknown;
  dateTime?: unknown;
  ticketPrice?: unknown;
  seatsAvailable?: unknown;
}

export class EventError extends Error {
  public readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.name = 'EventError';
  }
}

const VALID_CATEGORIES = new Set<EventCategory>([
  'concert',
  'conference',
  'sports',
  'theatre',
]);

const MAX_NAME_LENGTH = 200;
const MAX_VENUE_LENGTH = 200;
const ISO_8601_WITH_OFFSET_OR_Z =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

export const eventsStore = new Map<string, EventRecord>();

let eventCounter = 1;

function isNonEmptyTrimmedString(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > maxLength) {
    return null;
  }
  return trimmed;
}

function parseCategory(value: unknown): EventCategory | null {
  if (typeof value !== 'string') {
    return null;
  }
  const normalized = value.trim().toLowerCase() as EventCategory;
  return VALID_CATEGORIES.has(normalized) ? normalized : null;
}

function parseFutureIsoDateTime(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (!ISO_8601_WITH_OFFSET_OR_Z.test(trimmed)) {
    return null;
  }
  const parsedMs = Date.parse(trimmed);
  if (Number.isNaN(parsedMs)) {
    return null;
  }
  if (parsedMs <= Date.now()) {
    return null;
  }
  return trimmed;
}

function parsePositiveNumber(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  return value;
}

function parsePositiveInteger(value: unknown): number | null {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    !Number.isInteger(value) ||
    value <= 0
  ) {
    return null;
  }
  return value;
}

function validateAndNormalizeEventInput(raw: CreateEventRawInput): Omit<EventRecord, 'id'> {
  const eventCode = isNonEmptyTrimmedString(raw.eventCode, 64);
  if (!eventCode) {
    throw new EventError(400, 'eventCode is required and must be a non-empty string');
  }

  const name = isNonEmptyTrimmedString(raw.name, MAX_NAME_LENGTH);
  if (!name) {
    throw new EventError(400, 'name is required and must be a valid string');
  }

  const venue = isNonEmptyTrimmedString(raw.venue, MAX_VENUE_LENGTH);
  if (!venue) {
    throw new EventError(400, 'venue is required and must be a valid string');
  }

  const category = parseCategory(raw.category);
  if (!category) {
    throw new EventError(
      400,
      'category must be one of: concert, conference, sports, theatre'
    );
  }

  const dateTime = parseFutureIsoDateTime(raw.dateTime);
  if (!dateTime) {
    throw new EventError(400, 'dateTime must be a valid ISO-8601 timestamp in the future');
  }

  const ticketPrice = parsePositiveNumber(raw.ticketPrice);
  if (ticketPrice === null) {
    throw new EventError(400, 'ticketPrice must be a positive number greater than 0');
  }

  const seatsAvailable = parsePositiveInteger(raw.seatsAvailable);
  if (seatsAvailable === null) {
    throw new EventError(400, 'seatsAvailable must be a positive integer greater than 0');
  }

  return {
    eventCode,
    name,
    venue,
    category,
    dateTime,
    ticketPrice,
    seatsAvailable,
  };
}

export function createEvent(rawInput: CreateEventRawInput): { event: EventRecord } {
  if (!rawInput || typeof rawInput !== 'object') {
    throw new EventError(400, 'Request body is required');
  }

  const normalized = validateAndNormalizeEventInput(rawInput);
  const codeKey = normalized.eventCode.toLowerCase();

  for (const existing of eventsStore.values()) {
    if (existing.eventCode.toLowerCase() === codeKey) {
      throw new EventError(409, 'An event with this eventCode already exists');
    }
  }

  const createdEvent: EventRecord = {
    id: `evt_${eventCounter++}`,
    ...normalized,
  };

  eventsStore.set(createdEvent.id, createdEvent);

  return { event: createdEvent };
}
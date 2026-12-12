import type { EventRecord } from '../services/eventService.js';

export type EventCategory = 'concert' | 'conference' | 'sports' | 'theatre';

export interface NormalizedEventInput {
  eventCode: string;
  name: string;
  venue: string;
  category: EventCategory;
  dateTime: string;
  ticketPrice: number;
  seatsAvailable: number;
}

const VALID_CATEGORIES = new Set<EventCategory>([
  'concert',
  'conference',
  'sports',
  'theatre',
]);

const MAX_CODE_LENGTH = 64;
const MAX_TEXT_LENGTH = 200;
const ISO_8601_WITH_OFFSET_OR_Z =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

const UPDATE_KEYS = [
  'eventCode',
  'name',
  'venue',
  'category',
  'dateTime',
  'ticketPrice',
  'seatsAvailable',
] as const;

export function hasUpdateFields(rawPatch: Record<string, unknown>): boolean {
  return UPDATE_KEYS.some((key) => key in rawPatch && rawPatch[key] !== undefined);
}

export function trimRequiredString(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > maxLength) {
    return null;
  }
  return trimmed;
}

export function normalizeCategory(value: unknown): EventCategory | null {
  if (typeof value !== 'string') {
    return null;
  }
  const normalized = value.trim().toLowerCase() as EventCategory;
  return VALID_CATEGORIES.has(normalized) ? normalized : null;
}

export function validateFutureIsoDateTime(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (!ISO_8601_WITH_OFFSET_OR_Z.test(trimmed)) {
    return null;
  }
  const parsedMs = Date.parse(trimmed);
  if (Number.isNaN(parsedMs) || parsedMs <= Date.now()) {
    return null;
  }
  return trimmed;
}

export function validatePositiveNumber(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  return value;
}

export function validatePositiveInteger(value: unknown): number | null {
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

interface SeatValidationOptions {
  minSeats: number;
}

function validateEventFields(
  raw: Record<string, unknown>,
  onInvalid: (message: string) => never,
  { minSeats }: SeatValidationOptions
): NormalizedEventInput {
  const eventCode = trimRequiredString(raw.eventCode, MAX_CODE_LENGTH);
  if (!eventCode) {
    onInvalid('eventCode is required and must be a non-empty string');
  }

  const name = trimRequiredString(raw.name, MAX_TEXT_LENGTH);
  if (!name) {
    onInvalid('name is required and must be a valid string');
  }

  const venue = trimRequiredString(raw.venue, MAX_TEXT_LENGTH);
  if (!venue) {
    onInvalid('venue is required and must be a valid string');
  }

  const category = normalizeCategory(raw.category);
  if (!category) {
    onInvalid('category must be one of: concert, conference, sports, theatre');
  }

  const dateTime = validateFutureIsoDateTime(raw.dateTime);
  if (!dateTime) {
    onInvalid('dateTime must be a valid ISO-8601 timestamp in the future');
  }

  const ticketPrice = validatePositiveNumber(raw.ticketPrice);
  if (ticketPrice === null) {
    onInvalid('ticketPrice must be a positive number greater than 0');
  }
  function parseNonNegativeInteger(value: unknown): number | null {
    if (value === 0) {
      return 0;
    }
    return validatePositiveInteger(value);
  }
  const seatsAvailable = parseNonNegativeInteger(raw.seatsAvailable);
  if (seatsAvailable === null || seatsAvailable < minSeats) {
    onInvalid(
      minSeats > 0
        ? 'seatsAvailable must be a positive integer greater than 0'
        : 'seatsAvailable must be a non-negative integer'
    );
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

export function validateCreateEventInput(
  raw: Record<string, unknown>,
  onInvalid: (message: string) => never
): NormalizedEventInput {
  return validateEventFields(raw, onInvalid, { minSeats: 1 });
}

export function validateUpdateEventInput(
  existing: EventRecord,
  rawPatch: Record<string, unknown>,
  onInvalid: (message: string) => never
): NormalizedEventInput {
  if (!hasUpdateFields(rawPatch)) {
    onInvalid('Update payload cannot be empty');
  }

  const candidate: Record<string, unknown> = {
    eventCode: existing.eventCode,
    name: existing.name,
    venue: existing.venue,
    category: existing.category,
    dateTime: existing.dateTime,
    ticketPrice: existing.ticketPrice,
    seatsAvailable: existing.seatsAvailable,
  };

  for (const key of UPDATE_KEYS) {
    if (key in rawPatch && rawPatch[key] !== undefined) {
      candidate[key] = rawPatch[key];
    }
  }

  const seatsExplicitlyUpdated =
    'seatsAvailable' in rawPatch &&
    rawPatch.seatsAvailable !== undefined &&
    rawPatch.seatsAvailable !== existing.seatsAvailable;

  return validateEventFields(candidate, onInvalid, {
    minSeats: seatsExplicitlyUpdated ? 1 : 0,
  });
}
export function parsePositiveIntegerSeats(
  value: unknown,
  fieldName: string,
  onInvalid: (message: string) => never
): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isInteger(value) || value <= 0) {
    onInvalid(`${fieldName} must be a positive integer`);
  }
  return value as number;
}
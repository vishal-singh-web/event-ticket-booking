import {
  validateCreateEventInput,
  type EventCategory,
  type NormalizedEventInput,
} from '../utils/eventValidation.js';

export type { EventCategory };

export interface EventRecord extends NormalizedEventInput {
  id: string;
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

export function listUpcomingEvents(nowMs: number = Date.now()): EventRecord[] {
  const upcoming: EventRecord[] = [];

  for (const event of eventsStore.values()) {
    if (isUpcomingTimestamp(event.dateTime, nowMs)) {
      upcoming.push(serializeEvent(event));
    }
  }

  return upcoming.sort(compareEventsAscendingWithTieBreak);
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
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

function hasDuplicateEventCode(eventCode: string): boolean {
  const targetKey = eventCode.toLowerCase();
  for (const event of eventsStore.values()) {
    if (event.eventCode.toLowerCase() === targetKey) {
      return true;
    }
  }
  return false;
}

function toPublicEvent(event: EventRecord): EventRecord {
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

function compareUpcomingEvents(a: EventRecord, b: EventRecord): number {
  const timeDiff = Date.parse(a.dateTime) - Date.parse(b.dateTime);
  if (timeDiff !== 0) {
    return timeDiff;
  }

  // Deterministic tie-breaker when two events share the exact same dateTime
  const idCmp = a.id.localeCompare(b.id);
  if (idCmp !== 0) {
    return idCmp;
  }

  return a.eventCode.localeCompare(b.eventCode);
}

export function listUpcomingEvents(nowMs: number = Date.now()): EventRecord[] {
  const upcoming: EventRecord[] = [];

  for (const event of eventsStore.values()) {
    const eventTimeMs = Date.parse(event.dateTime);
    if (!Number.isNaN(eventTimeMs) && eventTimeMs > nowMs) {
      upcoming.push(toPublicEvent(event));
    }
  }

  return upcoming.sort(compareUpcomingEvents);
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

  return { event };
}
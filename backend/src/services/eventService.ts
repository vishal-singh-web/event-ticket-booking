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
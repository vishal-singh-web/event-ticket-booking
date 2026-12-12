import { usersStore, type UserRecord } from '../../src/services/authService.js';
import { eventsStore,type EventRecord,bookingsStore } from '../../src/services/eventService.js';

bookingsStore.clear();
export async function resetTestDb(): Promise<void> {
  usersStore.clear();
  eventsStore.clear();
  bookingsStore.clear();
}

export async function findUserByEmail(email: string): Promise<UserRecord | null> {
  const normalized = email.trim().toLowerCase();
  return usersStore.get(normalized) ?? null;
}

export async function seedTestEvents(events: EventRecord[]): Promise<void> {
  for (const event of events) {
    eventsStore.set(event.id, { ...event });
  }
}
import { usersStore, type UserRecord } from '../../src/services/authService.js';
import { eventsStore,type EventRecord,bookingsStore } from '../../src/services/eventService.js';
import { pool, hasDatabaseUrl } from '../../src/db/pool.js';

export async function resetTestDb(): Promise<void> {
  if (!hasDatabaseUrl()) {
    usersStore.clear();
    eventsStore.clear();
    bookingsStore.clear();
    return;
  }

  await pool.query('TRUNCATE TABLE bookings, events, users RESTART IDENTITY CASCADE');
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
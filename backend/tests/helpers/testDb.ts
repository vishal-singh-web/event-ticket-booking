import { usersStore, type UserRecord } from '../../src/services/authService.js';
import { eventsStore } from '../../src/services/eventService.js';

export async function resetTestDb(): Promise<void> {
  usersStore.clear();
  eventsStore.clear();
}

export async function findUserByEmail(email: string): Promise<UserRecord | null> {
  const normalized = email.trim().toLowerCase();
  return usersStore.get(normalized) ?? null;
}
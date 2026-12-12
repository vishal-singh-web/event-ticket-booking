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

  if (!hasDatabaseUrl()) {
    return usersStore.get(normalized) ?? null;
  }

  const result = await pool.query<{
    name: string;
    id: string;
    email: string;
    password_hash: string;
    role: 'USER' | 'ADMIN';
  }>(
    `SELECT name, id, email, password_hash, role
     FROM users
     WHERE lower(email) = $1
     LIMIT 1`,
    [normalized]
  );

  const row = result.rows[0];
  if (!row) {
    return null;
  }

  return {
    name:row.name,
    id: row.id,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role,
  };
}

export async function seedTestEvents(events: EventRecord[]): Promise<void> {
  if (!hasDatabaseUrl()) {
    for (const event of events) {
      eventsStore.set(event.id, { ...event });
    }
    return;
  }

  for (const event of events) {
    await pool.query(
      `INSERT INTO events (
         id,
         event_code,
         name,
         venue,
         category,
         date_time,
         ticket_price,
         seats_available
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (id) DO UPDATE SET
         event_code = EXCLUDED.event_code,
         name = EXCLUDED.name,
         venue = EXCLUDED.venue,
         category = EXCLUDED.category,
         date_time = EXCLUDED.date_time,
         ticket_price = EXCLUDED.ticket_price,
         seats_available = EXCLUDED.seats_available`,
      [
        event.id,
        event.eventCode,
        event.name,
        event.venue,
        event.category,
        event.dateTime,
        event.ticketPrice,
        event.seatsAvailable,
      ]
    );
  }
}
import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import { hasDatabaseUrl, pool } from './pool.js';
import { usersStore } from '../services/authService.js';
import { eventsStore, type EventRecord } from '../services/eventService.js';
import { hashPassword } from '../utils/password.js';

export type UserRole = 'ADMIN' | 'USER';
export type EventCategory = 'concert' | 'conference' | 'sports' | 'theatre';

export interface SeedUser {
  id: string;
  name: string;
  email: string;
  password: string;
  role: UserRole;
}

export interface SeedEvent {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: EventCategory;
  dateTime: string;
  ticketPrice: number;
  seatsAvailable: number;
}

export interface SeedStore {
  upsertUser(user: SeedUser): Promise<void>;
  upsertEvent(event: SeedEvent): Promise<void>;
}

const now = Date.now();
const dayMs = 24 * 60 * 60 * 1000;

export const SEED_USERS: SeedUser[] = [
  {
    id: 'usr-admin-001',
    name: 'Admin User',
    email: process.env.SEED_ADMIN_EMAIL ?? 'admin@example.com',
    password: process.env.SEED_ADMIN_PASSWORD ?? 'AdminPass123!',
    role: 'ADMIN',
  },
  {
    id: 'usr-standard-001',
    name: 'Standard User',
    email: process.env.SEED_USER_EMAIL ?? 'user@example.com',
    password: process.env.SEED_USER_PASSWORD ?? 'UserPass123!',
    role: 'USER',
  },
];

export const SEED_EVENTS: SeedEvent[] = [
  {
    id: 'evt-up-001',
    eventCode: 'CONC-2027-01',
    name: 'Indie Acoustic Night',
    venue: 'Blue Note Hall, Mumbai',
    category: 'concert',
    dateTime: new Date(now + 7 * dayMs).toISOString(),
    ticketPrice: 1500,
    seatsAvailable: 120,
  },
  {
    id: 'evt-up-002',
    eventCode: 'CONF-2027-02',
    name: 'Software Craft & TDD Summit',
    venue: 'Tech Park Convention Center, Pune',
    category: 'conference',
    dateTime: new Date(now + 14 * dayMs).toISOString(),
    ticketPrice: 2500,
    seatsAvailable: 80,
  },
  {
    id: 'evt-up-003',
    eventCode: 'SPRT-2027-03',
    name: 'City Futsal Championship',
    venue: 'Arena Sports Complex, Ahmedabad',
    category: 'sports',
    dateTime: new Date(now + 21 * dayMs).toISOString(),
    ticketPrice: 800,
    seatsAvailable: 45,
  },
  {
    id: 'evt-past-001',
    eventCode: 'THTR-2026-09',
    name: 'Midnight Monologues (Past)',
    venue: 'Prithvi Studio Stage, Mumbai',
    category: 'theatre',
    dateTime: new Date(now - 10 * dayMs).toISOString(),
    ticketPrice: 600,
    seatsAvailable: 0,
  },
  {
    id: 'evt-past-002',
    eventCode: 'CONC-2026-08',
    name: 'Monsoon Synth Sessions (Past)',
    venue: 'Bandra Amphitheatre, Mumbai',
    category: 'concert',
    dateTime: new Date(now - 25 * dayMs).toISOString(),
    ticketPrice: 1200,
    seatsAvailable: 15,
  },
];

export function createMemorySeedStore(): SeedStore {
  return {
    async upsertUser(user: SeedUser): Promise<void> {
      const normalizedEmail = user.email.trim().toLowerCase();
      const passwordHash = await hashPassword(user.password);
      usersStore.set(normalizedEmail, {
        id: user.id,
        name: user.name.trim(),
        email: normalizedEmail,
        passwordHash,
        role: user.role,
      });
    },
    async upsertEvent(event: SeedEvent): Promise<void> {
      const record: EventRecord = {
        id: event.id,
        eventCode: event.eventCode.trim(),
        name: event.name.trim(),
        venue: event.venue.trim(),
        category: event.category,
        dateTime: event.dateTime,
        ticketPrice: event.ticketPrice,
        seatsAvailable: event.seatsAvailable,
      };
      eventsStore.set(record.id, record);
    },
  };
}

export function createPgSeedStore(): SeedStore {
  return {
    async upsertUser(user: SeedUser): Promise<void> {
      const normalizedEmail = user.email.trim().toLowerCase();
      const passwordHash = await hashPassword(user.password);
      await pool.query(
        `INSERT INTO users (name, email, password_hash, role)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (email) DO UPDATE
         SET name = EXCLUDED.name,
             password_hash = EXCLUDED.password_hash,
             role = EXCLUDED.role`,
        [user.name.trim(), normalizedEmail, passwordHash, user.role]
      );
    },
    async upsertEvent(event: SeedEvent): Promise<void> {
      await pool.query(
        `INSERT INTO events (event_code, name, venue, category, date_time, ticket_price, seats_available)
         VALUES ($1, $2, $3, $4, $5::timestamptz, $6, $7)
         ON CONFLICT ((lower(trim(event_code)))) DO UPDATE
         SET name = EXCLUDED.name,
             venue = EXCLUDED.venue,
             category = EXCLUDED.category,
             date_time = EXCLUDED.date_time,
             ticket_price = EXCLUDED.ticket_price,
             seats_available = EXCLUDED.seats_available`,
        [
          event.eventCode.trim(),
          event.name.trim(),
          event.venue.trim(),
          event.category,
          event.dateTime,
          event.ticketPrice,
          event.seatsAvailable,
        ]
      );
    },
  };
}

export async function runSeed(store?: SeedStore): Promise<void> {
  const targetStore = store ?? (hasDatabaseUrl() ? createPgSeedStore() : createMemorySeedStore());

  for (const user of SEED_USERS) {
    await targetStore.upsertUser(user);
  }

  for (const event of SEED_EVENTS) {
    await targetStore.upsertEvent(event);
  }
}

const isDirectExecution =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  runSeed()
    .then(async () => {
      if (hasDatabaseUrl()) {
        await pool.end();
      }
      console.log('Seed completed successfully');
    })
    .catch(async (err: unknown) => {
      console.error('Seed failed:', err);
      if (hasDatabaseUrl()) {
        await pool.end().catch(() => undefined);
      }
      process.exit(1);
    });
}
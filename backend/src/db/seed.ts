import 'dotenv/config';

export type UserRole = 'ADMIN' | 'USER';
export type EventCategory = 'concert' | 'conference' | 'sports' | 'theatre';

export interface SeedUser {
  id: string;
  name: string;
  email: string;
  password: string; // Replace with bcrypt/argon2 hash in your auth/user repository
  role: UserRole;
}

export interface SeedEvent {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: EventCategory;
  dateTime: string; // ISO-8601 timestamp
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

export async function runSeed(store: SeedStore): Promise<void> {
  for (const user of SEED_USERS) {
    await store.upsertUser(user);
  }

  for (const event of SEED_EVENTS) {
    await store.upsertEvent(event);
  }
}
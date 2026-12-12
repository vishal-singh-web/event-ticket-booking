import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../../src/app.js';
import { resetTestDb, seedTestEvents } from '../helpers/testDb.js';
import * as eventService from '../../src/services/eventService.js';

const JWT_SECRET = process.env.JWT_SECRET || 'test-secret-key';
const FUTURE_ISO = '2027-07-20T19:00:00.000Z';
const NOW_ISO = '2026-12-12T18:15:00.000Z';
const PAST_ISO = '2026-12-12T18:14:59.999Z';

function makeToken(payload: Record<string, unknown>, options?: jwt.SignOptions): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '1h', ...options });
}

function buildEvent(overrides: Partial<eventService.EventRecord> = {}): eventService.EventRecord {
  return {
    id: 'evt_1',
    eventCode: 'EV-2027-01',
    name: 'Mumbai Live Night',
    venue: 'NSCI Dome',
    category: 'concert',
    dateTime: FUTURE_ISO,
    ticketPrice: 1500,
    seatsAvailable: 50,
    ...overrides,
  };
}

describe('POST /api/events/:id/book', () => {
  let app: ReturnType<typeof createApp>;
  let userToken: string;
  let adminToken: string;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(NOW_ISO));
    await resetTestDb();
    app = createApp();
    userToken = makeToken({ sub: 'usr_1', email: 'user@example.com', role: 'USER' });
    adminToken = makeToken({ sub: 'adm_1', email: 'admin@example.com', role: 'ADMIN' });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  describe('Auth and event lookup', () => {
    it('returns 401 for missing, malformed, tampered, or expired token', async () => {
      await seedTestEvents([buildEvent({ id: 'evt_1' })]);

      const expiredToken = makeToken(
        { sub: 'usr_1', email: 'user@example.com', role: 'USER' },
        { expiresIn: -10 }
      );

      const responses = await Promise.all([
        request(app).post('/api/events/evt_1/book').send({ tickets: 2 }),
        request(app)
          .post('/api/events/evt_1/book')
          .set('Authorization', 'Token malformed')
          .send({ tickets: 2 }),
        request(app)
          .post('/api/events/evt_1/book')
          .set('Authorization', `Bearer ${userToken.slice(0, -4)}xxxx`)
          .send({ tickets: 2 }),
        request(app)
          .post('/api/events/evt_1/book')
          .set('Authorization', `Bearer ${expiredToken}`)
          .send({ tickets: 2 }),
      ]);

      for (const res of responses) {
        expect(res.status).toBe(401);
      }
    });

    it('returns 404 when event does not exist', async () => {
      const res = await request(app)
        .post('/api/events/evt_missing/book')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 1 });

      expect(res.status).toBe(404);
    });
  });

  describe('Tickets validation, past events, and seat availability', () => {
    it('returns 400 for empty body, malformed JSON, or invalid tickets values without changing seatsAvailable', async () => {
      await seedTestEvents([buildEvent({ id: 'evt_1', seatsAvailable: 20 })]);

      const invalidPayloads = [
        {},
        { tickets: 0 },
        { tickets: -2 },
        { tickets: 1.5 },
        { tickets: '2' },
        { tickets: null },
        { tickets: true },
        { tickets: {} },
        { tickets: [2] },
        { tickets: Number.NaN },
        { tickets: Number.POSITIVE_INFINITY },
      ];

      const [malformedRes, ...invalidResponses] = await Promise.all([
        request(app)
          .post('/api/events/evt_1/book')
          .set('Authorization', `Bearer ${userToken}`)
          .set('Content-Type', 'application/json')
          .send('{ bad-json '),
        ...invalidPayloads.map((body) =>
          request(app)
            .post('/api/events/evt_1/book')
            .set('Authorization', `Bearer ${userToken}`)
            .send(body)
        ),
      ]);

      expect(malformedRes.status).toBe(400);
      for (const res of invalidResponses) {
        expect(res.status).toBe(400);
      }

      const listRes = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${userToken}`);
      const evt = listRes.body.events.find(
        (e: eventService.EventRecord) => e.id === 'evt_1'
      );
      expect(evt?.seatsAvailable).toBe(20);
    });

    it('rejects booking past events or events at exact now with 400 and leaves seatsAvailable unchanged', async () => {
      await seedTestEvents([
        buildEvent({ id: 'evt_past', eventCode: 'PAST-1', dateTime: PAST_ISO, seatsAvailable: 15 }),
        buildEvent({ id: 'evt_now', eventCode: 'NOW-1', dateTime: NOW_ISO, seatsAvailable: 15 }),
      ]);

      const [pastRes, nowRes] = await Promise.all([
        request(app)
          .post('/api/events/evt_past/book')
          .set('Authorization', `Bearer ${userToken}`)
          .send({ tickets: 1 }),
        request(app)
          .post('/api/events/evt_now/book')
          .set('Authorization', `Bearer ${userToken}`)
          .send({ tickets: 1 }),
      ]);

      expect(pastRes.status).toBe(400);
      expect(nowRes.status).toBe(400);
      expect(eventService.eventsStore.get('evt_past')?.seatsAvailable).toBe(15);
      expect(eventService.eventsStore.get('evt_now')?.seatsAvailable).toBe(15);
    });

    it('rejects tickets exceeding seatsAvailable or sold-out events without mutating seat count', async () => {
      await seedTestEvents([
        buildEvent({ id: 'evt_low', eventCode: 'LOW-1', seatsAvailable: 3 }),
        buildEvent({ id: 'evt_sold', eventCode: 'SOLD-1', seatsAvailable: 0 }),
      ]);

      const [overRes, soldRes] = await Promise.all([
        request(app)
          .post('/api/events/evt_low/book')
          .set('Authorization', `Bearer ${userToken}`)
          .send({ tickets: 4 }),
        request(app)
          .post('/api/events/evt_sold/book')
          .set('Authorization', `Bearer ${userToken}`)
          .send({ tickets: 1 }),
      ]);

      expect([400, 409]).toContain(overRes.status);
      expect([400, 409]).toContain(soldRes.status);
      expect(eventService.eventsStore.get('evt_low')?.seatsAvailable).toBe(3);
      expect(eventService.eventsStore.get('evt_sold')?.seatsAvailable).toBe(0);
    });
  });

  describe('Successful booking, seat decrementing, price snapshotting, and errors', () => {
    it('creates booking with 201, decrements seatsAvailable, and allows ADMIN or exact remaining seats', async () => {
      await seedTestEvents([
        buildEvent({ id: 'evt_1', eventCode: 'BK-1', ticketPrice: 19.99, seatsAvailable: 5 }),
      ]);

      const userBookRes = await request(app)
        .post('/api/events/evt_1/book')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 2, ignoredExtra: 'noop' });

      expect(userBookRes.status).toBe(201);
      const firstBooking = userBookRes.body.booking ?? userBookRes.body;
      expect(firstBooking).toMatchObject({
        eventId: 'evt_1',
        userId: 'usr_1',
        tickets: 2,
        totalPrice: 39.98,
        status: 'confirmed',
      });
      expect(typeof firstBooking.id).toBe('string');
      expect(Number.isNaN(Date.parse(firstBooking.bookedAt))).toBe(false);
      expect(eventService.eventsStore.get('evt_1')?.seatsAvailable).toBe(3);

      const adminBookRes = await request(app)
        .post('/api/events/evt_1/book')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ tickets: 3 });

      expect(adminBookRes.status).toBe(201);
      const adminBooking = adminBookRes.body.booking ?? adminBookRes.body;
      expect(adminBooking.userId).toBe('adm_1');
      expect(eventService.eventsStore.get('evt_1')?.seatsAvailable).toBe(0);
    });

    it('snapshots totalPrice at booking time even if event ticketPrice later changes', async () => {
      await seedTestEvents([
        buildEvent({ id: 'evt_snap', eventCode: 'SNAP-1', ticketPrice: 500, seatsAvailable: 10 }),
      ]);

      const bookRes = await request(app)
        .post('/api/events/evt_snap/book')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 3 });

      expect(bookRes.status).toBe(201);
      const booking = bookRes.body.booking ?? bookRes.body;
      expect(booking.totalPrice).toBe(1500);

      await request(app)
        .put('/api/events/evt_snap')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ ticketPrice: 900 });

      const storedBooking = eventService.bookingsStore.get(booking.id);
      expect(storedBooking?.totalPrice).toBe(1500);
    });

    it('returns 500 without leaking stack traces on unexpected service errors', async () => {
      await seedTestEvents([buildEvent({ id: 'evt_1' })]);

      vi.spyOn(
        eventService as unknown as Record<string, () => unknown>,
        'bookEvent'
      ).mockImplementationOnce(() => {
        throw new Error('Unexpected booking failure');
      });

      const res = await request(app)
        .post('/api/events/evt_1/book')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 1 });

      expect(res.status).toBe(500);
      expect(res.body.stack).toBeUndefined();
      expect(JSON.stringify(res.body)).not.toMatch(/Unexpected booking failure|at \//);
    });
  });
});
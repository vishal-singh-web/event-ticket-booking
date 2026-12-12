import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../../src/app.js';
import { resetTestDb, seedTestEvents } from '../helpers/testDb.js';
import * as eventService from '../../src/services/eventService.js';

const JWT_SECRET = process.env.JWT_SECRET || 'test-secret-key';
const NOW_ISO = '2026-12-12T18:42:00.000Z';
const FUTURE_ISO_1 = '2027-07-20T19:00:00.000Z';
const FUTURE_ISO_2 = '2027-08-15T20:30:00.000Z';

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
    dateTime: FUTURE_ISO_1,
    ticketPrice: 1500,
    seatsAvailable: 50,
    ...overrides,
  };
}

describe('GET /api/bookings/me', () => {
  let app: ReturnType<typeof createApp>;
  let userAToken: string;
  let userBToken: string;
  let adminToken: string;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(NOW_ISO));
    await resetTestDb();
    app = createApp();
    userAToken = makeToken({ sub: 'usr_a', email: 'usera@example.com', role: 'USER' });
    userBToken = makeToken({ sub: 'usr_b', email: 'userb@example.com', role: 'USER' });
    adminToken = makeToken({ sub: 'adm_1', email: 'admin@example.com', role: 'ADMIN' });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  describe('Authentication', () => {
    it('returns 401 for missing, malformed, tampered, or expired token', async () => {
      const expiredToken = makeToken(
        { sub: 'usr_a', email: 'usera@example.com', role: 'USER' },
        { expiresIn: -10 }
      );

      const responses = await Promise.all([
        request(app).get('/api/bookings/me'),
        request(app).get('/api/bookings/me').set('Authorization', 'Token invalid-prefix'),
        request(app)
          .get('/api/bookings/me')
          .set('Authorization', `Bearer ${userAToken.slice(0, -4)}xxxx`),
        request(app).get('/api/bookings/me').set('Authorization', `Bearer ${expiredToken}`),
      ]);

      for (const res of responses) {
        expect(res.status).toBe(401);
      }
    });
  });

  describe('Empty state and strict user/admin isolation', () => {
    it('returns 200 with empty bookings array when user has no bookings', async () => {
      const res = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${userAToken}`);

      expect(res.status).toBe(200);
      expect(res.body.bookings).toEqual([]);
    });

    it('isolates bookings per caller so USER A, USER B, and ADMIN only see their own bookings', async () => {
      await seedTestEvents([
        buildEvent({ id: 'evt_1', eventCode: 'EV-1', name: 'Concert One' }),
        buildEvent({ id: 'evt_2', eventCode: 'EV-2', name: 'Conference Two', category: 'conference' }),
      ]);

      await request(app)
        .post('/api/events/evt_1/book')
        .set('Authorization', `Bearer ${userAToken}`)
        .send({ tickets: 2 });

      await request(app)
        .post('/api/events/evt_2/book')
        .set('Authorization', `Bearer ${userBToken}`)
        .send({ tickets: 1 });

      await request(app)
        .post('/api/events/evt_1/book')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ tickets: 3 });

      const [resA, resB, resAdmin] = await Promise.all([
        request(app).get('/api/bookings/me').set('Authorization', `Bearer ${userAToken}`),
        request(app).get('/api/bookings/me').set('Authorization', `Bearer ${userBToken}`),
        request(app).get('/api/bookings/me').set('Authorization', `Bearer ${adminToken}`),
      ]);

      expect(resA.status).toBe(200);
      expect(resA.body.bookings).toHaveLength(1);
      expect(resA.body.bookings[0].userId).toBe('usr_a');
      expect(resA.body.bookings[0].tickets).toBe(2);

      expect(resB.status).toBe(200);
      expect(resB.body.bookings).toHaveLength(1);
      expect(resB.body.bookings[0].userId).toBe('usr_b');
      expect(resB.body.bookings[0].tickets).toBe(1);

      expect(resAdmin.status).toBe(200);
      expect(resAdmin.body.bookings).toHaveLength(1);
      expect(resAdmin.body.bookings[0].userId).toBe('adm_1');
      expect(resAdmin.body.bookings[0].tickets).toBe(3);
    });
  });

  describe('Booking payload shape, event details, snapshotted price, and errors', () => {
    it('returns full booking fields with embedded event details and preserves snapshotted totalPrice', async () => {
      await seedTestEvents([
        buildEvent({
          id: 'evt_snap',
          eventCode: 'SNAP-100',
          name: 'Symphony Night',
          venue: 'NCPA Mumbai',
          category: 'concert',
          dateTime: FUTURE_ISO_1,
          ticketPrice: 500,
          seatsAvailable: 40,
        }),
        buildEvent({
          id: 'evt_second',
          eventCode: 'CONF-200',
          name: 'TS Conf',
          venue: 'Jio World Centre',
          category: 'conference',
          dateTime: FUTURE_ISO_2,
          ticketPrice: 1200,
          seatsAvailable: 60,
        }),
      ]);

      await request(app)
        .post('/api/events/evt_snap/book')
        .set('Authorization', `Bearer ${userAToken}`)
        .send({ tickets: 3 });

      await request(app)
        .post('/api/events/evt_second/book')
        .set('Authorization', `Bearer ${userAToken}`)
        .send({ tickets: 1 });

      await request(app)
        .put('/api/events/evt_snap')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ ticketPrice: 950 });

      const res = await request(app)
        .get('/api/bookings/me?ignoredQuery=1')
        .set('Authorization', `Bearer ${userAToken}`);

      expect(res.status).toBe(200);
      expect(res.body.bookings).toHaveLength(2);

      const first = res.body.bookings.find(
        (b: Record<string, unknown>) => b.eventId === 'evt_snap'
      );
      expect(first).toMatchObject({
        eventId: 'evt_snap',
        userId: 'usr_a',
        tickets: 3,
        totalPrice: 1500,
        status: 'confirmed',
        event: {
          eventCode: 'SNAP-100',
          name: 'Symphony Night',
          venue: 'NCPA Mumbai',
          category: 'concert',
          dateTime: FUTURE_ISO_1,
          ticketPrice: 950,
        },
      });
      expect(typeof first.id).toBe('string');
      expect(Number.isNaN(Date.parse(first.bookedAt))).toBe(false);
    });

    it('handles bookings cleanly when the underlying event was deleted', async () => {
      await seedTestEvents([buildEvent({ id: 'evt_del', eventCode: 'DEL-1', ticketPrice: 400 })]);

      await request(app)
        .post('/api/events/evt_del/book')
        .set('Authorization', `Bearer ${userAToken}`)
        .send({ tickets: 2 });

      await request(app)
        .delete('/api/events/evt_del')
        .set('Authorization', `Bearer ${adminToken}`);

      const res = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${userAToken}`);

      expect(res.status).toBe(200);
      expect(res.body.bookings).toHaveLength(1);
      expect(res.body.bookings[0]).toMatchObject({
        eventId: 'evt_del',
        userId: 'usr_a',
        tickets: 2,
        totalPrice: 800,
        status: 'confirmed',
      });
    });

    it('returns 500 without leaking stack traces on unexpected service errors', async () => {
      vi.spyOn(
        eventService as unknown as Record<string, () => unknown>,
        'getUserBookings'
      ).mockImplementationOnce(() => {
        throw new Error('Unexpected bookings read failure');
      });

      const res = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${userAToken}`);

      expect(res.status).toBe(500);
      expect(res.body.stack).toBeUndefined();
      expect(JSON.stringify(res.body)).not.toMatch(/Unexpected bookings read failure|at \//);
    });
  });
});
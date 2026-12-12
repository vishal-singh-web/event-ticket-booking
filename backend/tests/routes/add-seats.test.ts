import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../../src/app.js';
import { resetTestDb, seedTestEvents } from '../helpers/testDb.js';
import * as eventService from '../../src/services/eventService.js';

const JWT_SECRET = process.env.JWT_SECRET || 'test-secret-key';
const FUTURE_ISO = '2027-07-20T19:00:00.000Z';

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

describe('POST /api/events/:id/add-seats (Admin only)', () => {
  let app: ReturnType<typeof createApp>;
  let adminToken: string;
  let userToken: string;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-12T17:56:00.000Z'));
    await resetTestDb();
    app = createApp();
    adminToken = makeToken({ sub: 'adm_1', email: 'admin@example.com', role: 'ADMIN' });
    userToken = makeToken({ sub: 'usr_1', email: 'user@example.com', role: 'USER' });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  describe('Auth, admin role, and event lookup', () => {
    it('returns 401 for missing, malformed, tampered, or expired token', async () => {
      await seedTestEvents([buildEvent({ id: 'evt_1' })]);

      const expiredToken = makeToken(
        { sub: 'adm_1', email: 'admin@example.com', role: 'ADMIN' },
        { expiresIn: -10 }
      );

      const responses = await Promise.all([
        request(app).post('/api/events/evt_1/add-seats').send({ seats: 20 }),
        request(app)
          .post('/api/events/evt_1/add-seats')
          .set('Authorization', 'Bearer bad-token')
          .send({ seats: 20 }),
        request(app)
          .post('/api/events/evt_1/add-seats')
          .set('Authorization', `Bearer ${adminToken.slice(0, -4)}xxxx`)
          .send({ seats: 20 }),
        request(app)
          .post('/api/events/evt_1/add-seats')
          .set('Authorization', `Bearer ${expiredToken}`)
          .send({ seats: 20 }),
      ]);

      for (const res of responses) {
        expect(res.status).toBe(401);
      }
    });

    it('returns 403 for non-admin USER role', async () => {
      await seedTestEvents([buildEvent({ id: 'evt_1' })]);

      const res = await request(app)
        .post('/api/events/evt_1/add-seats')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ seats: 10 });

      expect(res.status).toBe(403);
    });

    it('returns 404 when event does not exist', async () => {
      const res = await request(app)
        .post('/api/events/evt_missing/add-seats')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: 10 });

      expect(res.status).toBe(404);
    });
  });

  describe('Seats payload validation', () => {
    it('returns 400 for empty body, malformed JSON, or invalid seats values', async () => {
      await seedTestEvents([buildEvent({ id: 'evt_1' })]);

      const invalidPayloads = [
        {},
        { seats: 0 },
        { seats: -5 },
        { seats: 2.5 },
        { seats: '10' },
        { seats: null },
        { seats: true },
        { seats: {} },
        { seats: [10] },
        { seats: Number.NaN },
        { seats: Number.POSITIVE_INFINITY },
      ];

      const [malformedRes, ...invalidResponses] = await Promise.all([
        request(app)
          .post('/api/events/evt_1/add-seats')
          .set('Authorization', `Bearer ${adminToken}`)
          .set('Content-Type', 'application/json')
          .send('{ invalid-json '),
        ...invalidPayloads.map((body) =>
          request(app)
            .post('/api/events/evt_1/add-seats')
            .set('Authorization', `Bearer ${adminToken}`)
            .send(body)
        ),
      ]);

      expect(malformedRes.status).toBe(400);
      for (const res of invalidResponses) {
        expect(res.status).toBe(400);
      }
    });
  });

  describe('Adding seats, sold-out events, and error safety', () => {
    it('adds seats to an upcoming event and sold-out event while ignoring extra fields', async () => {
      await seedTestEvents([
        buildEvent({ id: 'evt_open', eventCode: 'OPEN-1', seatsAvailable: 40 }),
        buildEvent({ id: 'evt_sold_out', eventCode: 'SOLD-1', seatsAvailable: 0 }),
        buildEvent({ id: 'evt_other', eventCode: 'OTHER-1', seatsAvailable: 90 }),
      ]);

      const openRes = await request(app)
        .post('/api/events/evt_open/add-seats')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: 35, ignoredProp: 'noop' });

      expect(openRes.status).toBe(200);
      const updatedOpen = openRes.body.event ?? openRes.body;
      expect(updatedOpen.seatsAvailable).toBe(75);
      expect(updatedOpen.ignoredProp).toBeUndefined();

      const soldOutRes = await request(app)
        .post('/api/events/evt_sold_out/add-seats')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: 25 });

      expect(soldOutRes.status).toBe(200);
      const updatedSoldOut = soldOutRes.body.event ?? soldOutRes.body;
      expect(updatedSoldOut.seatsAvailable).toBe(25);

      const listRes = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${adminToken}`);
      const other = listRes.body.events.find(
        (e: eventService.EventRecord) => e.id === 'evt_other'
      );
      expect(other?.seatsAvailable).toBe(90);
    });

    it('returns 500 without leaking stack traces on unexpected errors', async () => {
      await seedTestEvents([buildEvent({ id: 'evt_1' })]);

      vi.spyOn(
        eventService as unknown as Record<string, () => unknown>,
        'addEventSeats'
      ).mockImplementationOnce(() => {
        throw new Error('Unexpected seat update error');
      });

      const res = await request(app)
        .post('/api/events/evt_1/add-seats')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: 10 });

      expect(res.status).toBe(500);
      expect(res.body.stack).toBeUndefined();
      expect(JSON.stringify(res.body)).not.toMatch(/Unexpected seat update error|at \//);
    });
    it('returns 401 or 403 when token payload omits role', async () => {
      await seedTestEvents([buildEvent({ id: 'evt_1' })]);

      const rolelessToken = makeToken({ sub: 'adm_1', email: 'admin@example.com' });
      const res = await request(app)
        .post('/api/events/evt_1/add-seats')
        .set('Authorization', `Bearer ${rolelessToken}`)
        .send({ seats: 10 });

      expect([401, 403]).toContain(res.status);
    });
  });
});
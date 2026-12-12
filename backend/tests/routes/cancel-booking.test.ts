import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../../src/app.js';
import { resetTestDb, seedTestEvents } from '../helpers/testDb.js';
import * as eventService from '../../src/services/eventService.js';

const JWT_SECRET = process.env.JWT_SECRET || 'test-secret-key';
const NOW_ISO = '2026-12-12T21:36:00.000Z';
const UPCOMING_ISO = '2027-06-15T18:00:00.000Z';
const PAST_ISO = '2026-12-01T10:00:00.000Z';

function makeToken(payload: Record<string, unknown>, options?: jwt.SignOptions): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '1h', ...options });
}

function buildEvent(overrides: Partial<eventService.EventRecord> = {}): eventService.EventRecord {
  return {
    id: 'evt_1',
    eventCode: 'EV-2027-10',
    name: 'Mumbai Indie Showcase',
    venue: 'Mehboob Studio',
    category: 'concert',
    dateTime: UPCOMING_ISO,
    ticketPrice: 1000,
    seatsAvailable: 20,
    ...overrides,
  };
}

describe('POST /api/bookings/:id/cancel', () => {
  let app: ReturnType<typeof createApp>;
  let ownerToken: string;
  let otherUserToken: string;
  let adminToken: string;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(NOW_ISO));
    await resetTestDb();
    app = createApp();
    ownerToken = makeToken({ sub: 'usr_owner', email: 'owner@example.com', role: 'USER' });
    otherUserToken = makeToken({ sub: 'usr_other', email: 'other@example.com', role: 'USER' });
    adminToken = makeToken({ sub: 'adm_1', email: 'admin@example.com', role: 'ADMIN' });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  describe('Authentication and lookup guards', () => {
    it('returns 401 for missing, malformed, tampered, or expired token', async () => {
      const expiredToken = makeToken(
        { sub: 'usr_owner', email: 'owner@example.com', role: 'USER' },
        { expiresIn: -10 }
      );

      const responses = await Promise.all([
        request(app).post('/api/bookings/bkg_1/cancel'),
        request(app).post('/api/bookings/bkg_1/cancel').set('Authorization', 'Bearer'),
        request(app)
          .post('/api/bookings/bkg_1/cancel')
          .set('Authorization', `Bearer ${ownerToken.slice(0, -4)}zzzz`),
        request(app)
          .post('/api/bookings/bkg_1/cancel')
          .set('Authorization', `Bearer ${expiredToken}`),
      ]);

      for (const res of responses) {
        expect(res.status).toBe(401);
      }
    });

    it('returns 404 when booking does not exist', async () => {
      const res = await request(app)
        .post('/api/bookings/bkg_missing/cancel')
        .set('Authorization', `Bearer ${ownerToken}`);

      expect(res.status).toBe(404);
    });
  });

  describe('Ownership and start-time rules', () => {
    it('returns 403 when another USER or ADMIN tries to cancel someone else’s booking', async () => {
      await seedTestEvents([buildEvent({ id: 'evt_own', seatsAvailable: 15 })]);

      const bookRes = await request(app)
        .post('/api/events/evt_own/book')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ tickets: 3 });

      const bookingId = bookRes.body.booking?.id ?? bookRes.body.id;

      const [otherRes, adminRes] = await Promise.all([
        request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set('Authorization', `Bearer ${otherUserToken}`),
        request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set('Authorization', `Bearer ${adminToken}`),
      ]);

      expect(otherRes.status).toBe(403);
      expect(adminRes.status).toBe(403);

      const meRes = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(meRes.body.bookings[0].status).not.toBe('cancelled');
      expect(meRes.body.bookings[0].event.ticketPrice).toBe(1000);

      const eventsRes = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${ownerToken}`);
      const event = eventsRes.body.events.find((e: { id: string }) => e.id === 'evt_own');
      expect(event.seatsAvailable).toBe(12);
    });

    it('returns 400 when event dateTime is in the past or at exact current time', async () => {
      await seedTestEvents([
        buildEvent({ id: 'evt_past', dateTime: PAST_ISO, seatsAvailable: 10 }),
        buildEvent({ id: 'evt_exact', dateTime: NOW_ISO, seatsAvailable: 10 }),
      ]);

      vi.setSystemTime(new Date('2026-11-01T00:00:00.000Z'));
      const pastBook = await request(app)
        .post('/api/events/evt_past/book')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ tickets: 2 });

      const exactBook = await request(app)
        .post('/api/events/evt_exact/book')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ tickets: 2 });

      vi.setSystemTime(new Date(NOW_ISO));

      const [pastCancel, exactCancel] = await Promise.all([
        request(app)
          .post(`/api/bookings/${pastBook.body.booking?.id ?? pastBook.body.id}/cancel`)
          .set('Authorization', `Bearer ${ownerToken}`),
        request(app)
          .post(`/api/bookings/${exactBook.body.booking?.id ?? exactBook.body.id}/cancel`)
          .set('Authorization', `Bearer ${ownerToken}`),
      ]);

      expect(pastCancel.status).toBe(400);
      expect(exactCancel.status).toBe(400);

      const meRes = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(meRes.body.bookings).toHaveLength(2);
      expect(meRes.body.bookings.every((b: { status: string }) => b.status !== 'cancelled')).toBe(
        true
      );
    });
  });

  describe('Valid cancellation, seat restoration, duplicate guard, and 500 safety', () => {
    it('cancels a valid upcoming booking, restores seats, preserves fields, and blocks duplicate cancel', async () => {
      await seedTestEvents([
        buildEvent({ id: 'evt_valid', dateTime: UPCOMING_ISO, ticketPrice: 750, seatsAvailable: 25 }),
      ]);

      const bookRes = await request(app)
        .post('/api/events/evt_valid/book')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ tickets: 4 });

      const bookingId = bookRes.body.booking?.id ?? bookRes.body.id;
      const originalBookedAt = bookRes.body.booking?.bookedAt ?? bookRes.body.bookedAt;

      const cancelRes = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${ownerToken}`);

      expect(cancelRes.status).toBe(200);
      const cancelledBooking = cancelRes.body.booking ?? cancelRes.body;
      expect(cancelledBooking).toMatchObject({
        id: bookingId,
        eventId: 'evt_valid',
        userId: 'usr_owner',
        tickets: 4,
        totalPrice: 3000,
        status: 'cancelled',
      });
      if (originalBookedAt) {
        expect(cancelledBooking.bookedAt).toBe(originalBookedAt);
      }

      const eventsAfterCancel = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${ownerToken}`);
      const evt = eventsAfterCancel.body.events.find(
        (e: { id: string }) => e.id === 'evt_valid'
      );
      expect(evt.seatsAvailable).toBe(25);

      const meRes = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(meRes.body.bookings[0].status).toBe('cancelled');
      expect(meRes.body.bookings[0].totalPrice).toBe(3000);

      const secondCancelRes = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${ownerToken}`);
      expect([400, 409]).toContain(secondCancelRes.status);

      const eventsAfterSecond = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${ownerToken}`);
      const evtAfterSecond = eventsAfterSecond.body.events.find(
        (e: { id: string }) => e.id === 'evt_valid'
      );
      expect(evtAfterSecond.seatsAvailable).toBe(25);
    });

    it('returns 500 without leaking stack traces on unexpected service errors', async () => {
      vi.spyOn(
        eventService as unknown as Record<string, () => unknown>,
        'cancelBooking'
      ).mockImplementationOnce(() => {
        throw new Error('Unexpected booking cancellation failure');
      });

      const res = await request(app)
        .post('/api/bookings/bkg_1/cancel')
        .set('Authorization', `Bearer ${ownerToken}`);

      expect(res.status).toBe(500);
      expect(res.body.stack).toBeUndefined();
      expect(JSON.stringify(res.body)).not.toMatch(
        /Unexpected booking cancellation failure|at \//
      );
    });
  });
});
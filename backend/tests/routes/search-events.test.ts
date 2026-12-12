import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

import { createApp } from '../../src/app.js';
import { resetTestDb, seedTestEvents } from '../helpers/testDb.js';
import * as eventService from '../../src/services/eventService.js';

const JWT_SECRET = process.env.JWT_SECRET || 'test-secret-key';

function makeToken(payload: Record<string, unknown>, options?: jwt.SignOptions): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '1h', ...options });
}

function buildEvent(overrides: Partial<eventService.EventRecord> = {}): eventService.EventRecord {
  return {
    id: 'evt_default',
    eventCode: 'EV-DEFAULT',
    name: 'Sample Event',
    venue: 'City Hall',
    category: 'concert',
    dateTime: '2026-12-15T18:00:00.000Z',
    ticketPrice: 1000,
    seatsAvailable: 100,
    ...overrides,
  };
}

describe('GET /api/events/search', () => {
  let app: ReturnType<typeof createApp>;
  let authHeader: string;

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-12T00:00:00.000Z'));
    await resetTestDb();
    app = createApp();
    authHeader = `Bearer ${makeToken({ sub: 'usr_1', email: 'user@example.com', role: 'USER' })}`;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  describe('Access, authorization headers, and route precedence', () => {
    it('returns 401 for missing, malformed, tampered, or expired token', async () => {
      const expiredToken = makeToken(
        { sub: 'usr_1', email: 'user@example.com', role: 'USER' },
        { expiresIn: -60 }
      );
      const validToken = makeToken({ sub: 'usr_1', email: 'user@example.com', role: 'USER' });

      const responses = await Promise.all([
        request(app).get('/api/events/search'),
        request(app).get('/api/events/search').set('Authorization', 'Token abc.def.ghi'),
        request(app)
          .get('/api/events/search')
          .set('Authorization', `Bearer ${validToken.slice(0, -4)}zzzz`),
        request(app).get('/api/events/search').set('Authorization', `Bearer ${expiredToken}`),
      ]);

      for (const res of responses) {
        expect(res.status).toBe(401);
      }
    });

    it('returns 200 OK for authenticated USER and ADMIN tokens', async () => {
      await seedTestEvents([
        buildEvent({ id: 'evt_1', eventCode: 'EV-1', dateTime: '2026-12-14T10:00:00.000Z' }),
      ]);

      const userToken = makeToken({ sub: 'usr_1', email: 'user@example.com', role: 'USER' });
      const adminToken = makeToken({ sub: 'adm_1', email: 'admin@example.com', role: 'ADMIN' });

      const userRes = await request(app)
        .get('/api/events/search')
        .set('Authorization', `Bearer ${userToken}`);
      expect(userRes.status).toBe(200);
      expect(userRes.body.events).toHaveLength(1);

      const adminRes = await request(app)
        .get('/api/events/search')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminRes.status).toBe(200);
      expect(adminRes.body.events).toHaveLength(1);
    });

    it('matches /api/events/search as search route rather than /:id', async () => {
      await seedTestEvents([
        buildEvent({ id: 'evt_search_1', eventCode: 'SR-1', name: 'Searchable Concert' }),
      ]);

      const res = await request(app)
        .get('/api/events/search?name=Searchable')
        .set('Authorization', authHeader);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.events)).toBe(true);
      expect(res.body.events).toHaveLength(1);
      expect(res.body.events[0].id).toBe('evt_search_1');
    });
  });

  describe('Default upcoming filtering and ordering', () => {
    it('returns sorted upcoming events and excludes past or current timestamp events', async () => {
      await seedTestEvents([
        buildEvent({ id: 'evt_past', eventCode: 'P1', dateTime: '2026-12-11T23:59:59.999Z' }),
        buildEvent({ id: 'evt_now', eventCode: 'P2', dateTime: '2026-12-12T00:00:00.000Z' }),
        buildEvent({ id: 'evt_later', eventCode: 'F2', dateTime: '2026-12-20T18:00:00.000Z' }),
        buildEvent({ id: 'evt_tie_b', eventCode: 'F1B', dateTime: '2026-12-15T12:00:00.000Z' }),
        buildEvent({ id: 'evt_tie_a', eventCode: 'F1A', dateTime: '2026-12-15T12:00:00.000Z' }),
      ]);

      const res = await request(app).get('/api/events/search').set('Authorization', authHeader);
      expect(res.status).toBe(200);
      expect(res.body.events.map((e: eventService.EventRecord) => e.id)).toEqual([
        'evt_tie_a',
        'evt_tie_b',
        'evt_later',
      ]);
    });
  });

  describe('Text and category filters', () => {
    it('supports partial, case-insensitive, trimmed, and regex-safe name matching', async () => {
      await seedTestEvents([
        buildEvent({ id: 'evt_1', eventCode: 'N1', name: 'Rock & Roll [Live] Night' }),
        buildEvent({ id: 'evt_2', eventCode: 'N2', name: 'Jazz Evening' }),
      ]);

      const partialRes = await request(app)
        .get('/api/events/search?name=%20%20rock%20%20')
        .set('Authorization', authHeader);
      expect(partialRes.status).toBe(200);
      expect(partialRes.body.events.map((e: eventService.EventRecord) => e.id)).toEqual(['evt_1']);

      const regexCharRes = await request(app)
        .get(`/api/events/search?name=${encodeURIComponent('[Live]')}`)
        .set('Authorization', authHeader);
      expect(regexCharRes.status).toBe(200);
      expect(regexCharRes.body.events.map((e: eventService.EventRecord) => e.id)).toEqual(['evt_1']);

      const emptyNameRes = await request(app)
        .get('/api/events/search?name=%20%20')
        .set('Authorization', authHeader);
      expect(emptyNameRes.status).toBe(200);
      expect(emptyNameRes.body.events).toHaveLength(2);
    });

    it('supports partial, case-insensitive, trimmed, and special-char venue matching', async () => {
      await seedTestEvents([
        buildEvent({ id: 'evt_v1', eventCode: 'V1', venue: "St. Jude's Dome (Hall A)" }),
        buildEvent({ id: 'evt_v2', eventCode: 'V2', venue: 'City Convention Center' }),
      ]);

      const venueRes = await request(app)
        .get(`/api/events/search?venue=${encodeURIComponent('  (Hall A)  ')}`)
        .set('Authorization', authHeader);
      expect(venueRes.status).toBe(200);
      expect(venueRes.body.events.map((e: eventService.EventRecord) => e.id)).toEqual(['evt_v1']);

      const blankVenueRes = await request(app)
        .get('/api/events/search?venue=')
        .set('Authorization', authHeader);
      expect(blankVenueRes.status).toBe(200);
      expect(blankVenueRes.body.events).toHaveLength(2);
    });

    it('matches category case-insensitively and returns { events: [] } for unknown category', async () => {
      await seedTestEvents([
        buildEvent({ id: 'evt_c1', eventCode: 'C1', category: 'concert' }),
        buildEvent({ id: 'evt_c2', eventCode: 'C2', category: 'sports' }),
      ]);

      const matchRes = await request(app)
        .get('/api/events/search?category=%20CONCERT%20')
        .set('Authorization', authHeader);
      expect(matchRes.status).toBe(200);
      expect(matchRes.body.events.map((e: eventService.EventRecord) => e.id)).toEqual(['evt_c1']);

      const unknownRes = await request(app)
        .get('/api/events/search?category=magic')
        .set('Authorization', authHeader);
      expect(unknownRes.status).toBe(200);
      expect(unknownRes.body).toEqual({ events: [] });

      const blankCatRes = await request(app)
        .get('/api/events/search?category=%20')
        .set('Authorization', authHeader);
      expect(blankCatRes.status).toBe(200);
      expect(blankCatRes.body.events).toHaveLength(2);
    });
  });

  describe('Date and price range filters', () => {
    it('applies inclusive startDate and endDate boundaries and ISO-8601 offsets', async () => {
      await seedTestEvents([
        buildEvent({ id: 'evt_d1', eventCode: 'D1', dateTime: '2026-12-13T10:00:00.000Z' }),
        buildEvent({ id: 'evt_d2', eventCode: 'D2', dateTime: '2026-12-14T15:30:00+05:30' }),
        buildEvent({ id: 'evt_d3', eventCode: 'D3', dateTime: '2026-12-18T12:00:00.000Z' }),
      ]);

      const rangeRes = await request(app)
        .get(
          `/api/events/search?startDate=${encodeURIComponent('2026-12-13T10:00:00.000Z')}&endDate=${encodeURIComponent('2026-12-14T10:00:00.000Z')}`
        )
        .set('Authorization', authHeader);
      expect(rangeRes.status).toBe(200);
      expect(rangeRes.body.events.map((e: eventService.EventRecord) => e.id)).toEqual([
        'evt_d1',
        'evt_d2',
      ]);

      const startOnlyRes = await request(app)
        .get(
          `/api/events/search?startDate=${encodeURIComponent('2026-12-18T12:00:00.000Z')}`
        )
        .set('Authorization', authHeader);
      expect(startOnlyRes.status).toBe(200);
      expect(startOnlyRes.body.events.map((e: eventService.EventRecord) => e.id)).toEqual([
        'evt_d3',
      ]);

      const endOnlyRes = await request(app)
        .get(
          `/api/events/search?endDate=${encodeURIComponent('2026-12-13T10:00:00.000Z')}`
        )
        .set('Authorization', authHeader);
      expect(endOnlyRes.status).toBe(200);
      expect(endOnlyRes.body.events.map((e: eventService.EventRecord) => e.id)).toEqual([
        'evt_d1',
      ]);
    });

    it('returns { events: [] } for inverted date range and excludes past events even if startDate is in past', async () => {
      await seedTestEvents([
        buildEvent({ id: 'evt_past', eventCode: 'P1', dateTime: '2026-12-05T10:00:00.000Z' }),
        buildEvent({ id: 'evt_future', eventCode: 'F1', dateTime: '2026-12-15T10:00:00.000Z' }),
      ]);

      const invertedRes = await request(app)
        .get(
          `/api/events/search?startDate=${encodeURIComponent('2026-12-20T00:00:00.000Z')}&endDate=${encodeURIComponent('2026-12-14T00:00:00.000Z')}`
        )
        .set('Authorization', authHeader);
      expect(invertedRes.status).toBe(200);
      expect(invertedRes.body).toEqual({ events: [] });

      const pastStartRes = await request(app)
        .get(
          `/api/events/search?startDate=${encodeURIComponent('2026-12-01T00:00:00.000Z')}`
        )
        .set('Authorization', authHeader);
      expect(pastStartRes.status).toBe(200);
      expect(pastStartRes.body.events.map((e: eventService.EventRecord) => e.id)).toEqual([
        'evt_future',
      ]);
    });

    it('rejects invalid or non-ISO startDate or endDate with 400', async () => {
      for (const query of ['startDate=not-a-date', 'endDate=12/20/2026', 'startDate=2026-12-20']) {
        const res = await request(app)
          .get(`/api/events/search?${query}`)
          .set('Authorization', authHeader);
        expect(res.status).toBe(400);
      }
    });

    it('applies inclusive minPrice and maxPrice boundaries including decimals and 0', async () => {
      await seedTestEvents([
        buildEvent({ id: 'evt_p1', eventCode: 'PR1', ticketPrice: 250.5 }),
        buildEvent({ id: 'evt_p2', eventCode: 'PR2', ticketPrice: 1000 }),
        buildEvent({ id: 'evt_p3', eventCode: 'PR3', ticketPrice: 2500 }),
      ]);

      const betweenRes = await request(app)
        .get('/api/events/search?minPrice=250.5&maxPrice=1000')
        .set('Authorization', authHeader);
      expect(betweenRes.status).toBe(200);
      expect(betweenRes.body.events.map((e: eventService.EventRecord) => e.id)).toEqual([
        'evt_p1',
        'evt_p2',
      ]);

      const zeroMinRes = await request(app)
        .get('/api/events/search?minPrice=0')
        .set('Authorization', authHeader);
      expect(zeroMinRes.status).toBe(200);
      expect(zeroMinRes.body.events).toHaveLength(3);

      const minOnlyRes = await request(app)
        .get('/api/events/search?minPrice=2500')
        .set('Authorization', authHeader);
      expect(minOnlyRes.status).toBe(200);
      expect(minOnlyRes.body.events.map((e: eventService.EventRecord) => e.id)).toEqual([
        'evt_p3',
      ]);

      const maxOnlyRes = await request(app)
        .get('/api/events/search?maxPrice=250.5')
        .set('Authorization', authHeader);
      expect(maxOnlyRes.status).toBe(200);
      expect(maxOnlyRes.body.events.map((e: eventService.EventRecord) => e.id)).toEqual([
        'evt_p1',
      ]);
    });

    it('returns { events: [] } for inverted price range and 400 for negative or non-numeric prices', async () => {
      await seedTestEvents([
        buildEvent({ id: 'evt_p1', eventCode: 'PR1', ticketPrice: 500 }),
      ]);

      const invertedPriceRes = await request(app)
        .get('/api/events/search?minPrice=1500&maxPrice=500')
        .set('Authorization', authHeader);
      expect(invertedPriceRes.status).toBe(200);
      expect(invertedPriceRes.body).toEqual({ events: [] });

      for (const badPriceQuery of [
        'minPrice=-1',
        'maxPrice=-10',
        'minPrice=abc',
        'maxPrice=NaN',
        'minPrice=Infinity',
      ]) {
        const badRes = await request(app)
          .get(`/api/events/search?${badPriceQuery}`)
          .set('Authorization', authHeader);
        expect(badRes.status).toBe(400);
      }
    });
  });

  describe('Combined filters, shape, unexpected params, and errors', () => {
    it('combines all filters with AND logic and returns shape without stack traces', async () => {
      await seedTestEvents([
        buildEvent({
          id: 'evt_match',
          eventCode: 'ALL-1',
          name: 'Tech Summit Keynote',
          venue: 'BKC Convention Center',
          category: 'conference',
          dateTime: '2026-12-16T11:00:00.000Z',
          ticketPrice: 1200,
          seatsAvailable: 0,
        }),
        buildEvent({
          id: 'evt_wrong_cat',
          eventCode: 'ALL-2',
          name: 'Tech Summit Concert',
          venue: 'BKC Convention Center',
          category: 'concert',
          dateTime: '2026-12-16T11:00:00.000Z',
          ticketPrice: 1200,
          seatsAvailable: 20,
        }),
      ]);

      const query = [
        'name=Summit',
        'venue=BKC',
        'category=conference',
        `startDate=${encodeURIComponent('2026-12-16T00:00:00.000Z')}`,
        `endDate=${encodeURIComponent('2026-12-16T23:59:59.000Z')}`,
        'minPrice=1000',
        'maxPrice=1500',
        'unexpectedParam=ignored',
      ].join('&');

      const res = await request(app)
        .get(`/api/events/search?${query}`)
        .set('Authorization', authHeader);
      expect(res.status).toBe(200);
      expect(res.body.events).toHaveLength(1);
      expect(res.body.events[0]).toEqual({
        id: 'evt_match',
        eventCode: 'ALL-1',
        name: 'Tech Summit Keynote',
        venue: 'BKC Convention Center',
        category: 'conference',
        dateTime: '2026-12-16T11:00:00.000Z',
        ticketPrice: 1200,
        seatsAvailable: 0,
      });
      expect(JSON.stringify(res.body)).not.toMatch(/stack|at \/|Error:/i);
    });

    it('returns { events: [] } when no events match and returns 500 on unexpected error', async () => {
      const noMatchRes = await request(app)
        .get('/api/events/search?name=NonExistentEventName')
        .set('Authorization', authHeader);
      expect(noMatchRes.status).toBe(200);
      expect(noMatchRes.body).toEqual({ events: [] });

      vi.spyOn(
        eventService as unknown as Record<string, () => unknown>,
        'searchEvents'
      ).mockImplementationOnce(() => {
        throw new Error('Unexpected search failure');
      });

      const errRes = await request(app)
        .get('/api/events/search')
        .set('Authorization', authHeader);
      expect(errRes.status).toBe(500);
      expect(errRes.body.stack).toBeUndefined();
      expect(JSON.stringify(errRes.body)).not.toMatch(/Unexpected search failure|at \//);
    });
  });
});
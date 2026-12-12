import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

import { createApp } from '../../src/app.js';
import { resetTestDb, seedTestEvents } from '../helpers/testDb.js';
import * as eventService from '../../src/services/eventService.js';

const JWT_SECRET = process.env.JWT_SECRET || 'test-secret-key';
const FUTURE_ISO = '2027-07-20T19:00:00.000Z';
const FUTURE_ISO_UPDATED = '2027-08-10T20:00:00.000Z';
const PAST_ISO = '2025-05-01T10:00:00.000Z';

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
    seatsAvailable: 200,
    ...overrides,
  };
}

describe('PUT and DELETE /api/events/:id (Admin only)', () => {
  let app: ReturnType<typeof createApp>;
  let adminToken: string;
  let userToken: string;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-12T16:15:00.000Z'));
    await resetTestDb();
    app = createApp();
    adminToken = makeToken({ sub: 'adm_1', email: 'admin@example.com', role: 'ADMIN' });
    userToken = makeToken({ sub: 'usr_1', email: 'user@example.com', role: 'USER' });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  describe('PUT /api/events/:id - Auth, admin role, and lookup', () => {
    it('returns 401 on missing, malformed, tampered, or expired token', async () => {
      await seedTestEvents([buildEvent({ id: 'evt_1' })]);

      const expiredToken = makeToken(
        { sub: 'adm_1', email: 'admin@example.com', role: 'ADMIN' },
        { expiresIn: -10 }
      );

      const responses = await Promise.all([
        request(app).put('/api/events/evt_1').send({ name: 'Updated' }),
        request(app)
          .put('/api/events/evt_1')
          .set('Authorization', 'Token abc')
          .send({ name: 'Updated' }),
        request(app)
          .put('/api/events/evt_1')
          .set('Authorization', `Bearer ${adminToken.slice(0, -4)}xxxx`)
          .send({ name: 'Updated' }),
        request(app)
          .put('/api/events/evt_1')
          .set('Authorization', `Bearer ${expiredToken}`)
          .send({ name: 'Updated' }),
      ]);

      for (const res of responses) {
        expect(res.status).toBe(401);
      }
    });

    it('returns 403 when non-admin USER attempts update', async () => {
      await seedTestEvents([buildEvent({ id: 'evt_1' })]);

      const res = await request(app)
        .put('/api/events/evt_1')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ name: 'Hacked Name' });

      expect(res.status).toBe(403);
    });

    it('returns 404 when event id does not exist', async () => {
      const res = await request(app)
        .put('/api/events/evt_missing')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Does Not Exist' });

      expect(res.status).toBe(404);
    });
  });

  describe('PUT /api/events/:id - Validation, normalization, duplicates, and updates', () => {
    it('rejects empty or malformed JSON body with 400', async () => {
      await seedTestEvents([buildEvent({ id: 'evt_1' })]);

      const [emptyRes, malformedRes] = await Promise.all([
        request(app)
          .put('/api/events/evt_1')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({}),
        request(app)
          .put('/api/events/evt_1')
          .set('Authorization', `Bearer ${adminToken}`)
          .set('Content-Type', 'application/json')
          .send('{ broken-json '),
      ]);

      expect(emptyRes.status).toBe(400);
      expect(malformedRes.status).toBe(400);
    });

    it('rejects invalid field values on update with 400', async () => {
      await seedTestEvents([buildEvent({ id: 'evt_1' })]);

      const invalidPayloads = [
        { eventCode: '   ' },
        { name: '' },
        { venue: '   ' },
        { category: 'unknown-cat' },
        { dateTime: 'not-a-date' },
        { dateTime: PAST_ISO },
        { ticketPrice: 0 },
        { ticketPrice: -50 },
        { ticketPrice: 'free' },
        { seatsAvailable: 0 },
        { seatsAvailable: -10 },
        { seatsAvailable: 3.5 },
      ];

      const responses = await Promise.all(
        invalidPayloads.map((body) =>
          request(app)
            .put('/api/events/evt_1')
            .set('Authorization', `Bearer ${adminToken}`)
            .send(body)
        )
      );

      for (const res of responses) {
        expect(res.status).toBe(400);
      }
    });

    it('returns 409 when eventCode conflicts with another event (case or whitespace insensitive)', async () => {
      await seedTestEvents([
        buildEvent({ id: 'evt_1', eventCode: 'CODE-1' }),
        buildEvent({ id: 'evt_2', eventCode: 'CODE-2' }),
      ]);

      const dupRes = await request(app)
        .put('/api/events/evt_2')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ eventCode: '  code-1  ' });

      expect(dupRes.status).toBe(409);
    });

    it('allows keeping the same eventCode (with trimming/casing) without 409', async () => {
      await seedTestEvents([buildEvent({ id: 'evt_1', eventCode: 'KEEP-ME-1' })]);

      const res = await request(app)
        .put('/api/events/evt_1')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ eventCode: '  keep-me-1  ', name: 'Renamed Event' });

      expect([200, 201]).toContain(res.status);
      const updated = res.body.event ?? res.body;
      expect(updated.eventCode).toBe('keep-me-1');
      expect(updated.name).toBe('Renamed Event');
    });

    it('normalizes trimmed strings and lowercase category, ignores extra fields, and leaves other events untouched', async () => {
      await seedTestEvents([
        buildEvent({ id: 'evt_1', eventCode: 'EV-1', name: 'Original Name' }),
        buildEvent({ id: 'evt_other', eventCode: 'EV-OTHER', name: 'Untouched Event' }),
      ]);

      const res = await request(app)
        .put('/api/events/evt_1')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: '  EV-1-UPD  ',
          name: '  Updated Concert  ',
          venue: '  BKC Arena  ',
          category: 'CONFERENCE',
          dateTime: FUTURE_ISO_UPDATED,
          ticketPrice: 2200,
          seatsAvailable: 150,
          extraField: 'should-not-persist',
        });

      expect(res.status).toBe(200);
      const updated = res.body.event ?? res.body;
      expect(updated).toMatchObject({
        id: 'evt_1',
        eventCode: 'EV-1-UPD',
        name: 'Updated Concert',
        venue: 'BKC Arena',
        category: 'conference',
        dateTime: FUTURE_ISO_UPDATED,
        ticketPrice: 2200,
        seatsAvailable: 150,
      });
      expect(updated.extraField).toBeUndefined();

      const listRes = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${adminToken}`);
      const other = listRes.body.events.find(
        (e: eventService.EventRecord) => e.id === 'evt_other'
      );
      expect(other?.name).toBe('Untouched Event');
    });
  });

  describe('DELETE /api/events/:id - Auth, admin role, removal, and edge cases', () => {
    it('returns 401 on missing or invalid token and 403 for non-admin USER', async () => {
      await seedTestEvents([buildEvent({ id: 'evt_1' })]);

      const [unauth, forbidden] = await Promise.all([
        request(app).delete('/api/events/evt_1'),
        request(app).delete('/api/events/evt_1').set('Authorization', `Bearer ${userToken}`),
      ]);

      expect(unauth.status).toBe(401);
      expect(forbidden.status).toBe(403);
    });

    it('returns 404 when deleting a non-existent event', async () => {
      const res = await request(app)
        .delete('/api/events/evt_nonexistent')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(res.status).toBe(404);
    });

    it('deletes an event, removes it from GET /api/events, returns 404 on repeat delete, and keeps other events', async () => {
      await seedTestEvents([
        buildEvent({ id: 'evt_del', eventCode: 'DEL-1', name: 'To Delete' }),
        buildEvent({ id: 'evt_keep', eventCode: 'KEEP-1', name: 'To Keep' }),
      ]);

      const delRes = await request(app)
        .delete('/api/events/evt_del')
        .set('Authorization', `Bearer ${adminToken}`);
      expect([200, 204]).toContain(delRes.status);

      const listRes = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(listRes.status).toBe(200);
      expect(listRes.body.events.map((e: eventService.EventRecord) => e.id)).toEqual([
        'evt_keep',
      ]);

    const repeatDel = await request(app)
      .delete('/api/events/evt_del')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(repeatDel.status).toBe(404);
  });

  it('returns 500 without leaking stack traces on unexpected service errors', async () => {
    await seedTestEvents([buildEvent({ id: 'evt_1' })]);

    vi.spyOn(
      eventService as unknown as Record<string, () => unknown>,
      'deleteEvent'
    ).mockImplementationOnce(() => {
      throw new Error('Simulated delete failure');
    });

    const res = await request(app)
      .delete('/api/events/evt_1')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(500);
    expect(res.body.stack).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toMatch(/Simulated delete failure|at \//);
  });
});
});
import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

// Adjust these imports to match your project structure
import { createApp } from '../../src/app.js';
import { resetTestDb } from '../helpers/testDb.js';

const JWT_SECRET = process.env.JWT_SECRET || 'test-secret-key';
const FUTURE_ISO = '2027-06-15T18:30:00.000Z';
const PAST_ISO = '2025-01-10T18:30:00.000Z';

function makeToken(payload: Record<string, unknown>, options?: jwt.SignOptions): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '1h', ...options });
}

function validPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    eventCode: 'EV-2027-01',
    name: 'Mumbai Indie Showcase',
    venue: 'NSCI Dome',
    category: 'concert',
    dateTime: FUTURE_ISO,
    ticketPrice: 1500,
    seatsAvailable: 200,
    ...overrides,
  };
}

describe('POST /api/events (Admin only)', () => {
  let app: ReturnType<typeof createApp>;
  let adminToken: string;
  let userToken: string;

  beforeEach(async () => {
    await resetTestDb();
    app = createApp();
    adminToken = makeToken({ sub: 'adm_1', email: 'admin@example.com', role: 'ADMIN' });
    userToken = makeToken({ sub: 'usr_1', email: 'user@example.com', role: 'USER' });
  });

  describe('Authentication and authorization', () => {
    it('rejects missing authorization token with 401', async () => {
      const res = await request(app).post('/api/events').send(validPayload());
      expect(res.status).toBe(401);
    });

    it('rejects malformed bearer header with 401', async () => {
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', 'Basic some-token')
        .send(validPayload());
      expect(res.status).toBe(401);
    });

    it('rejects invalid or tampered token with 401', async () => {
      const tampered = `${adminToken.slice(0, -4)}xxxx`;
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${tampered}`)
        .send(validPayload());
      expect(res.status).toBe(401);
    });

    it('rejects expired token with 401', async () => {
      const expired = makeToken(
        { sub: 'adm_1', email: 'admin@example.com', role: 'ADMIN' },
        { expiresIn: -10 }
      );
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${expired}`)
        .send(validPayload());
      expect(res.status).toBe(401);
    });

    it('rejects non-string or empty bearer token with 401', async () => {
      const emptyRes = await request(app)
        .post('/api/events')
        .set('Authorization', 'Bearer   ')
        .send(validPayload());
      expect(emptyRes.status).toBe(401);

      const arrayRes = await request(app)
        .post('/api/events')
        .set('Authorization', ['Bearer one', 'Bearer two'] as unknown as string)
        .send(validPayload());
      expect(arrayRes.status).toBe(401);
    });

    it('rejects normal USER role with 403', async () => {
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${userToken}`)
        .send(validPayload());
      expect(res.status).toBe(403);
    });

    it('rejects token missing role with 401 or 403', async () => {
      const noRoleToken = makeToken({ sub: 'usr_2', email: 'norole@example.com' });
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${noRoleToken}`)
        .send(validPayload());
      expect([401, 403]).toContain(res.status);
    });
  });

  describe('Required fields and string validation', () => {
    it('rejects missing or empty/whitespace eventCode with 400', async () => {
      for (const eventCode of [undefined, '', '   ']) {
        const res = await request(app)
          .post('/api/events')
          .set('Authorization', `Bearer ${adminToken}`)
          .send(validPayload({ eventCode }));
        expect(res.status).toBe(400);
      }
    });

    it('rejects missing or empty/whitespace name with 400', async () => {
      for (const name of [undefined, '', '   ']) {
        const res = await request(app)
          .post('/api/events')
          .set('Authorization', `Bearer ${adminToken}`)
          .send(validPayload({ name }));
        expect(res.status).toBe(400);
      }
    });

    it('rejects missing or empty/whitespace venue with 400', async () => {
      for (const venue of [undefined, '', '   ']) {
        const res = await request(app)
          .post('/api/events')
          .set('Authorization', `Bearer ${adminToken}`)
          .send(validPayload({ venue }));
        expect(res.status).toBe(400);
      }
    });

    it('rejects missing or unsupported category with 400', async () => {
      for (const category of [undefined, '', 'festival', 123]) {
        const res = await request(app)
          .post('/api/events')
          .set('Authorization', `Bearer ${adminToken}`)
          .send(validPayload({ category }));
        expect(res.status).toBe(400);
      }
    });

    it('rejects overly long name or venue with 400', async () => {
      const tooLong = 'A'.repeat(501);
      for (const patch of [{ name: tooLong }, { venue: tooLong }]) {
        const res = await request(app)
          .post('/api/events')
          .set('Authorization', `Bearer ${adminToken}`)
          .send(validPayload(patch));
        expect(res.status).toBe(400);
      }
    });
  });

  describe('DateTime validation', () => {
    it('rejects missing, invalid, or non-ISO dateTime with 400', async () => {
      for (const dateTime of [undefined, '', 'not-a-date', '06/15/2027 6:30 PM', '2027-06-15']) {
        const res = await request(app)
          .post('/api/events')
          .set('Authorization', `Bearer ${adminToken}`)
          .send(validPayload({ dateTime }));
        expect(res.status).toBe(400);
      }
    });

    it('rejects past dateTime with 400', async () => {
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(validPayload({ dateTime: PAST_ISO }));
      expect(res.status).toBe(400);
    });
  });

  describe('TicketPrice and seatsAvailable validation', () => {
    it('rejects missing, zero, negative, non-number, or non-finite ticketPrice with 400', async () => {
      for (const ticketPrice of [undefined, 0, -100, '500', null, Number.NaN, Number.POSITIVE_INFINITY]) {
        const res = await request(app)
          .post('/api/events')
          .set('Authorization', `Bearer ${adminToken}`)
          .send(validPayload({ ticketPrice }));
        expect(res.status).toBe(400);
      }
    });

    it('rejects missing, zero, negative, decimal, non-number, or non-finite seatsAvailable with 400', async () => {
      for (const seatsAvailable of [
        undefined,
        0,
        -5,
        12.5,
        '100',
        null,
        Number.NaN,
        Number.POSITIVE_INFINITY,
      ]) {
        const res = await request(app)
          .post('/api/events')
          .set('Authorization', `Bearer ${adminToken}`)
          .send(validPayload({ seatsAvailable }));
        expect(res.status).toBe(400);
      }
    });
  });

  describe('Body parsing, duplicates, normalization, and response shape', () => {
    it('rejects empty or malformed JSON body with 400', async () => {
      const emptyRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({});
      expect(emptyRes.status).toBe(400);

      const badJsonRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('Content-Type', 'application/json')
        .send('{ invalid-json ');
      expect(badJsonRes.status).toBe(400);
    });

    it('rejects duplicate eventCode on exact match with 409', async () => {
      await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(validPayload({ eventCode: 'DUP-2027' }));

      const dupRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(validPayload({ eventCode: 'DUP-2027', name: 'Other Event' }));

      expect(dupRes.status).toBe(409);
    });

    it('rejects duplicate eventCode with different casing or whitespace with 409', async () => {
      await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(validPayload({ eventCode: 'CONF-2027' }));

      const dupRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(validPayload({ eventCode: '  conf-2027  ', name: 'Summit Copy' }));

      expect(dupRes.status).toBe(409);
    });

    it('trims strings, normalizes category to lowercase, and ignores extra fields on 201', async () => {
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(
          validPayload({
            eventCode: '  THEA-2027-09  ',
            name: '  Midnight Play  ',
            venue: '  Prithvi Stage  ',
            category: 'THEATRE',
            dateTime: FUTURE_ISO,
            ticketPrice: 800,
            seatsAvailable: 90,
            extraField: 'should-be-ignored',
            isFeatured: true,
          })
        );

      expect(res.status).toBe(201);
      const created = res.body.event ?? res.body;

      expect(created.id).toBeDefined();
      expect(created.eventCode).toBe('THEA-2027-09');
      expect(created.name).toBe('Midnight Play');
      expect(created.venue).toBe('Prithvi Stage');
      expect(created.category).toBe('theatre');
      expect(created.dateTime).toBe(FUTURE_ISO);
      expect(created.ticketPrice).toBe(800);
      expect(created.seatsAvailable).toBe(90);
      expect(created.extraField).toBeUndefined();
      expect(created.isFeatured).toBeUndefined();
      expect(JSON.stringify(res.body)).not.toMatch(/stack|at \/|Error:/i);
    });

    it('accepts all valid lowercase/mixed-case categories', async () => {
      const categories = ['concert', 'conference', 'sports', 'theatre'];

      for (const [i, category] of categories.entries()) {
        const res = await request(app)
          .post('/api/events')
          .set('Authorization', `Bearer ${adminToken}`)
          .send(
            validPayload({
              eventCode: `CAT-2027-${i + 1}`,
              category: category.toUpperCase(),
              dateTime: FUTURE_ISO,
            })
          );

        expect(res.status).toBe(201);
        const created = res.body.event ?? res.body;
        expect(created.category).toBe(category);
      }
    });
  });
});
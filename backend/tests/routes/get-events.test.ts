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
        dateTime: '2026-12-13T10:00:00.000Z',
        ticketPrice: 500,
        seatsAvailable: 100,
        ...overrides,
    };
}

describe('GET /api/events', () => {
    let app: ReturnType<typeof createApp>;

    beforeEach(async () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-12-12T00:00:00.000Z'));
        await resetTestDb();
        app = createApp();
    });

    afterEach(() => {
        vi.restoreAllMocks();
        vi.useRealTimers();
    });

    describe('Access and authorization headers', () => {
        it('returns 200 OK for unauthenticated requests', async () => {
            const res = await request(app).get('/api/events');
            expect(res.status).toBe(200);
            expect(res.body).toEqual({ events: [] });
        });

        it('returns 200 OK for authenticated USER and ADMIN tokens', async () => {
            await seedTestEvents([
                buildEvent({ id: 'evt_1', eventCode: 'EV-1', dateTime: '2026-12-13T12:00:00.000Z' }),
            ]);

            const userToken = makeToken({ sub: 'usr_1', email: 'user@example.com', role: 'USER' });
            const adminToken = makeToken({ sub: 'adm_1', email: 'admin@example.com', role: 'ADMIN' });

            const userRes = await request(app)
                .get('/api/events')
                .set('Authorization', `Bearer ${userToken}`);
            expect(userRes.status).toBe(200);
            expect(userRes.body.events).toHaveLength(1);

            const adminRes = await request(app)
                .get('/api/events')
                .set('Authorization', `Bearer ${adminToken}`);
            expect(adminRes.status).toBe(200);
            expect(adminRes.body.events).toHaveLength(1);
        });

        it('ignores malformed or expired Authorization headers and still returns 200 OK', async () => {
            await seedTestEvents([
                buildEvent({ id: 'evt_1', eventCode: 'EV-1', dateTime: '2026-12-13T12:00:00.000Z' }),
            ]);

            const expiredToken = makeToken(
                { sub: 'usr_1', email: 'user@example.com', role: 'USER' },
                { expiresIn: -60 }
            );

            const malformedRes = await request(app)
                .get('/api/events')
                .set('Authorization', 'Bearer invalid.token.value');
            expect(malformedRes.status).toBe(200);
            expect(malformedRes.body.events).toHaveLength(1);

            const expiredRes = await request(app)
                .get('/api/events')
                .set('Authorization', `Bearer ${expiredToken}`);
            expect(expiredRes.status).toBe(200);
            expect(expiredRes.body.events).toHaveLength(1);
        });
    });

    describe('Empty and past-only datasets', () => {
        it('returns 200 with { events: [] } when no events exist', async () => {
            const res = await request(app).get('/api/events');
            expect(res.status).toBe(200);
            expect(res.body).toEqual({ events: [] });
        });

        it('returns 200 with { events: [] } when only past events exist', async () => {
            await seedTestEvents([
                buildEvent({ id: 'evt_past_1', eventCode: 'PAST-1', dateTime: '2026-12-01T10:00:00.000Z' }),
                buildEvent({ id: 'evt_past_2', eventCode: 'PAST-2', dateTime: '2026-12-10T18:00:00.000Z' }),
            ]);

            const res = await request(app).get('/api/events');
            expect(res.status).toBe(200);
            expect(res.body).toEqual({ events: [] });
        });
    });

    describe('Timestamp boundaries and ISO-8601 consistency', () => {
        it('excludes events in the past, at exact now, or 1ms/1s in the past', async () => {
            await seedTestEvents([
                buildEvent({ id: 'evt_past', eventCode: 'P1', dateTime: '2026-11-20T09:00:00.000Z' }),
                buildEvent({ id: 'evt_1s_ago', eventCode: 'P2', dateTime: '2026-12-11T23:59:59.000Z' }),
                buildEvent({ id: 'evt_1ms_ago', eventCode: 'P3', dateTime: '2026-12-11T23:59:59.999Z' }),
                buildEvent({ id: 'evt_now', eventCode: 'P4', dateTime: '2026-12-12T00:00:00.000Z' }),
            ]);

            const res = await request(app).get('/api/events');
            expect(res.status).toBe(200);
            expect(res.body).toEqual({ events: [] });
        });

        it('includes events 1 second or far in the future and handles ISO-8601 offsets consistently', async () => {
            await seedTestEvents([
                buildEvent({ id: 'evt_1s_ahead', eventCode: 'F1', dateTime: '2026-12-12T00:00:01.000Z' }),
                buildEvent({
                    id: 'evt_offset',
                    eventCode: 'F2',
                    dateTime: '2026-12-12T07:00:00+05:30', // 01:30:00.000Z
                }),
                buildEvent({ id: 'evt_far_future', eventCode: 'F3', dateTime: '2027-08-15T18:00:00.000Z' }),
            ]);

            const res = await request(app).get('/api/events');
            expect(res.status).toBe(200);
            expect(res.body.events.map((e: eventService.EventRecord) => e.id)).toEqual([
                'evt_1s_ahead',
                'evt_offset',
                'evt_far_future',
            ]);
        });
    });

    describe('Ordering, seat availability, and response shape', () => {
        it('sorts ascending by dateTime with deterministic tie-breaking on equal timestamps', async () => {
            await seedTestEvents([
                buildEvent({ id: 'evt_later', eventCode: 'L1', dateTime: '2026-12-15T18:00:00.000Z' }),
                buildEvent({ id: 'evt_tie_b', eventCode: 'T2', dateTime: '2026-12-13T12:00:00.000Z' }),
                buildEvent({ id: 'evt_tie_a', eventCode: 'T1', dateTime: '2026-12-13T12:00:00.000Z' }),
            ]);

            const res = await request(app).get('/api/events');
            expect(res.status).toBe(200);
            const ids = res.body.events.map((e: eventService.EventRecord) => e.id);
            expect(ids[0]).toBe('evt_tie_a');
            expect(ids[1]).toBe('evt_tie_b');
            expect(ids[2]).toBe('evt_later');
        });

        it('includes upcoming events with seatsAvailable = 0 and seatsAvailable >= 1', async () => {
            await seedTestEvents([
                buildEvent({
                    id: 'evt_sold_out',
                    eventCode: 'SO-1',
                    dateTime: '2026-12-14T10:00:00.000Z',
                    seatsAvailable: 0,
                }),
                buildEvent({
                    id: 'evt_open',
                    eventCode: 'OP-1',
                    dateTime: '2026-12-14T14:00:00.000Z',
                    seatsAvailable: 25,
                }),
            ]);

            const res = await request(app).get('/api/events');
            expect(res.status).toBe(200);
            expect(res.body.events).toHaveLength(2);
            expect(res.body.events[0].seatsAvailable).toBe(0);
            expect(res.body.events[1].seatsAvailable).toBe(25);
        });

        it('returns expected public fields without internal flags or stack traces', async () => {
            await seedTestEvents([
                buildEvent({
                    id: 'evt_shape',
                    eventCode: 'SH-1',
                    name: 'Symphony Night',
                    venue: 'Grand Hall',
                    category: 'concert',
                    dateTime: '2026-12-16T20:00:00.000Z',
                    ticketPrice: 1200,
                    seatsAvailable: 50,
                }),
            ]);

            const res = await request(app).get('/api/events');
            expect(res.status).toBe(200);
            expect(res.body.events[0]).toEqual({
                id: 'evt_shape',
                eventCode: 'SH-1',
                name: 'Symphony Night',
                venue: 'Grand Hall',
                category: 'concert',
                dateTime: '2026-12-16T20:00:00.000Z',
                ticketPrice: 1200,
                seatsAvailable: 50,
            });
            expect(JSON.stringify(res.body)).not.toMatch(/stack|at \/|Error:/i);
        });
    });

    describe('Query parameters and error handling', () => {
        it('ignores unknown query parameters cleanly', async () => {
            await seedTestEvents([
                buildEvent({ id: 'evt_q', eventCode: 'Q-1', dateTime: '2026-12-14T10:00:00.000Z' }),
            ]);

            const res = await request(app).get('/api/events?foo=bar&debug=true');
            expect(res.status).toBe(200);
            expect(res.body.events).toHaveLength(1);
        });

        it('returns 500 with generic message and no stack trace on unexpected service error', async () => {
            vi.spyOn(
                eventService as unknown as Record<string, (...args: unknown[]) => unknown>,
                "listUpcomingEvents"
            );

            const res = await request(app).get('/api/events');
            expect(res.status).toBe(500);
            expect(res.body.stack).toBeUndefined();
            expect(JSON.stringify(res.body)).not.toMatch(/Simulated DB failure|at \//);
        });
    });
});
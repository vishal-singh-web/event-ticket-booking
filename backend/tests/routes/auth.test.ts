import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import type { Request, Response } from "express";
 
// TDD Red step: these imports intentionally point to modules not yet implemented
// and will fail until the app, test DB helpers, and auth middleware are written.
import { createApp } from '../../src/app.js'
import { resetTestDb, findUserByEmail } from '../helpers/testDb.js';
import { requireAuth, requireRole } from '../../src/middleware/auth.js';

const JWT_SECRET = process.env.JWT_SECRET || 'test-secret-key';

describe('Auth & Authorization (Event Ticket Booking)', () => {
  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    await resetTestDb();
    app = createApp();
  });

  describe('POST /api/auth/register', () => {
    it('creates a new user with a hashed password and returns 201', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: 'Riya Sharma',
        email: 'riya@example.com',
        password: 'Password123!',
      });

      expect(res.status).toBe(201);
      expect(res.body.user).toMatchObject({
        name: 'Riya Sharma',
        email: 'riya@example.com',
        role: 'USER',
      });
      expect(res.body.user.password).toBeUndefined();
      expect(res.body.user.passwordHash).toBeUndefined();

      const savedUser = await findUserByEmail('riya@example.com');
      expect(savedUser).not.toBeNull();
      expect(savedUser?.passwordHash).toBeDefined();
      expect(savedUser?.passwordHash).not.toBe('Password123!');
      expect(await bcrypt.compare('Password123!', savedUser!.passwordHash)).toBe(true);
    });

    it('normalizes email casing/whitespace and trims name on registration', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: '  Arjun Verma  ',
        email: '  Arjun.Verma@Example.COM  ',
        password: 'Password123!',
      });

      expect(res.status).toBe(201);
      expect(res.body.user.email).toBe('arjun.verma@example.com');
      expect(res.body.user.name).toBe('Arjun Verma');
    });

    it('returns 409 Conflict when registering with a duplicate email', async () => {
      await request(app).post('/api/auth/register').send({
        name: 'First User',
        email: 'dup@example.com',
        password: 'Password123!',
      });

      const secondRes = await request(app).post('/api/auth/register').send({
        name: 'Second User',
        email: 'DUP@example.com',
        password: 'AnotherPassword123!',
      });

      expect(secondRes.status).toBe(409);
      expect(secondRes.body.error || secondRes.body.message).toMatch(/already exists|conflict|in use/i);
    });

    it('ignores role: ADMIN in the request body and assigns USER role', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: 'Sneaky User',
        email: 'sneaky@example.com',
        password: 'Password123!',
        role: 'ADMIN',
      });

      expect(res.status).toBe(201);
      expect(res.body.user.role).toBe('USER');
    });

    it('returns 400 for missing fields, invalid email, or weak/short password', async () => {
      const badPayloads = [
        { email: 'no-name@example.com', password: 'Password123!' },
        { name: 'Bad Email', email: 'not-an-email', password: 'Password123!' },
        { name: 'Short Pass', email: 'short@example.com', password: '123' },
        {},
      ];

      for (const payload of badPayloads) {
        const res = await request(app).post('/api/auth/register').send(payload);
        expect(res.status).toBe(400);
      }
    });
  });

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      await request(app).post('/api/auth/register').send({
        name: 'Neha Nair',
        email: 'neha@example.com',
        password: 'StrongPassword1!',
      });
    });

    it('returns 200 and a valid JWT with user claims and expiry on valid login', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: '  NEHA@example.com  ',
        password: 'StrongPassword1!',
      });

      expect(res.status).toBe(200);
      expect(typeof res.body.token).toBe('string');

      const decoded = jwt.verify(res.body.token, JWT_SECRET) as jwt.JwtPayload;
      expect(decoded.sub || decoded.userId || decoded.id).toBeDefined();
      expect(decoded.email).toBe('neha@example.com');
      expect(decoded.role).toBe('USER');
      expect(typeof decoded.exp).toBe('number');
      expect(typeof decoded.iat).toBe('number');
      expect(decoded.exp!).toBeGreaterThan(decoded.iat!);
    });

    it('returns 401 when password is incorrect', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'neha@example.com',
        password: 'WrongPassword999!',
      });

      expect(res.status).toBe(401);
    });

    it('returns 401 when email does not exist', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'unknown@example.com',
        password: 'StrongPassword1!',
      });

      expect(res.status).toBe(401);
    });

    it('returns 400 when email or password is missing or not a string', async () => {
      const invalidLogins = [
        { email: 'neha@example.com' },
        { password: 'StrongPassword1!' },
        { email: 'neha@example.com', password: { $ne: '' } },
      ];

      for (const body of invalidLogins) {
        const res = await request(app).post('/api/auth/login').send(body);
        expect(res.status).toBe(400);
      }
    });
  });

  describe('Auth & Role Middleware', () => {
    it('returns 401 on /api/bookings/me when token is missing, malformed, or expired', async () => {
      const noTokenRes = await request(app).get('/api/bookings/me');
      expect(noTokenRes.status).toBe(401);

      const badFormatRes = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', 'Token abc.def.ghi');
      expect(badFormatRes.status).toBe(401);

      const expiredToken = jwt.sign(
        { sub: 'usr_1', email: 'neha@example.com', role: 'USER' },
        JWT_SECRET,
        { expiresIn: -10 }
      );
      const expiredRes = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${expiredToken}`);
      expect(expiredRes.status).toBe(401);
    });

    it('returns 403 when a USER tries to access an ADMIN-only route, and allows ADMIN', async () => {
      const userToken = jwt.sign(
        { sub: 'usr_1', email: 'user@example.com', role: 'USER' },
        JWT_SECRET,
        { expiresIn: '1h' }
      );

      const adminToken = jwt.sign(
        { sub: 'adm_1', email: 'admin@example.com', role: 'ADMIN' },
        JWT_SECRET,
        { expiresIn: '1h' }
      );

      const forbiddenRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ name: 'Concert' });
      expect(forbiddenRes.status).toBe(403);

      const allowedRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Concert' });
      expect(allowedRes.status).not.toBe(403);
      expect(allowedRes.status).not.toBe(401);
    });

    it('invokes next() cleanly when middleware chain is called directly with valid role', () => {
      const validToken = jwt.sign(
        { sub: 'adm_1', email: 'admin@example.com', role: 'ADMIN' },
        JWT_SECRET,
        { expiresIn: '1h' }
      );

      const req = {
  headers: { authorization: `Bearer ${validToken}` },
} as unknown as Request;

const res = {
  status: vi.fn().mockReturnThis(),
  json: vi.fn(),
} as unknown as Response;
      const next = vi.fn();

      requireAuth(req, res, next);
      expect(next).toHaveBeenCalledTimes(1);
      expect(req.user?.role).toBe('ADMIN');

      requireRole('ADMIN')(req, res, next);
      expect(next).toHaveBeenCalledTimes(2);
    });
  });
});
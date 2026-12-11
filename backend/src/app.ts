import express from 'express';
import { loginController, registerController } from './controllers/authController.js';
import { authenticate, requireAdmin, requireAuth } from './middleware/auth.js';

export function createApp() {
  const app = express();
  app.use(express.json());

  // Auth routes
  app.post('/api/auth/register', registerController);
  app.post('/api/auth/login', loginController);

  // Protected user booking route
  app.get('/api/bookings/me', requireAuth, (req, res) => {
    res.status(200).json({ user: req.user, bookings: [] });
  });

  // Protected event routes
  app.get('/api/events/search', authenticate, (_req, res) => {
    res.status(200).json({ events: [] });
  });

  app.get('/api/events', authenticate, (_req, res) => {
    res.status(200).json({ events: [] });
  });

  app.post('/api/events', requireAuth, requireAdmin, (req, res) => {
    res.status(201).json({ event: req.body ?? {} });
  });

  return app;
}
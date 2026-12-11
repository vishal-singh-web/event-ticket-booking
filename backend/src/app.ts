import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { loginController, registerController } from './controllers/authController.js';
import { createEventController, listEventsController } from './controllers/eventController.js';
import { authenticate, requireAdmin, requireAuth } from './middleware/auth.js';

export function createApp() {
  const app = express();
  app.use(express.json());

  // Handle malformed JSON bodies cleanly with 400 and no stack trace
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Invalid JSON payload' });
      return;
    }
    next(err);
  });

  // Auth routes
  app.post('/api/auth/register', registerController);
  app.post('/api/auth/login', loginController);

  // Protected user booking route
  app.get('/api/bookings/me', requireAuth, (req, res) => {
    res.status(200).json({ user: req.user, bookings: [] });
  });

  // Public upcoming events endpoint 
  app.get('/api/events', listEventsController);

  // Protected event routes
  app.get('/api/events/search', authenticate, (_req, res) => {
    res.status(200).json({ events: [] });
  });

  app.post('/api/events', requireAuth, requireAdmin, createEventController);

  // Safe fallback error handler (avoids leaking internal errors or stack traces)
  app.use((_err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
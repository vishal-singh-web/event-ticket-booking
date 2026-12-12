import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { loginController, registerController } from './controllers/authController.js';
import {
  addEventSeatsController,
  bookEventController,
  cancelBookingController,
  createEventController,
  deleteEventController,
  listEventsController,
  listMyBookingsController,
  searchEventsController,
  updateEventController,
} from './controllers/eventController.js';
import { requireAdmin, requireAuth } from './middleware/auth.js';


export function createApp() {
  const app = express();
  app.use(express.json());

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
  app.get('/api/bookings/me', requireAuth, listMyBookingsController);
  app.post('/api/bookings/:id/cancel', requireAuth, cancelBookingController);
  app.post('/api/events/:id/book', requireAuth, bookEventController);


  // Public event routes (/search registered before /:id)
  app.get('/api/events/search', searchEventsController);
  app.get('/api/events', listEventsController);

  // Admin event routes
  app.post('/api/events', requireAuth, requireAdmin, createEventController);
  app.put('/api/events/:id', requireAuth, requireAdmin, updateEventController);
  app.delete('/api/events/:id', requireAuth, requireAdmin, deleteEventController);
  app.post('/api/events/:id/add-seats', requireAuth, requireAdmin, addEventSeatsController);

  app.use((_err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
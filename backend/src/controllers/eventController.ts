import type { NextFunction, Request, Response } from 'express';
import * as eventService from '../services/eventService.js';
import {
  addEventSeats,
  bookEvent,
  createEvent,
  deleteEvent,
  EventError,
  getUserBookings,
  updateEvent,
  cancelBooking
} from '../services/eventService.js';

function handleEventError(err: unknown, res: Response, next: NextFunction): void {
  if (err instanceof EventError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }
  next(err);
}

export function listEventsController(_req: Request, res: Response, next: NextFunction): void {
  try {
    const events = eventService.listUpcomingEvents();
    res.status(200).json({ events });
  } catch (err) {
    handleEventError(err, res, next);
  }
}

export function searchEventsController(req: Request, res: Response, next: NextFunction): void {
  try {
    const events = eventService.searchEvents(req.query);
    res.status(200).json({ events });
  } catch (err) {
    handleEventError(err, res, next);
  }
}

export function createEventController(req: Request, res: Response, next: NextFunction): void {
  try {
    if (!req.body || typeof req.body !== 'object' || Object.keys(req.body).length === 0) {
      res.status(400).json({ error: 'Event payload cannot be empty' });
      return;
    }

    const result = createEvent(req.body);
    res.status(201).json(result);
  } catch (err) {
    handleEventError(err, res, next);
  }
}
export function updateEventController(req: Request, res: Response, next: NextFunction): void {
  try {
    const id = req.params.id;
    if (typeof id !== 'string') {
      res.status(400).json({ error: 'Invalid event id' });
      return;
    }

    const result = updateEvent(id, req.body);
    res.status(200).json(result);
  } catch (err) {
    handleEventError(err, res, next);
  }
}

export function deleteEventController(req: Request, res: Response, next: NextFunction): void {
  try {
    const id = req.params.id;
    if (typeof id !== 'string') {
      res.status(400).json({ error: 'Invalid event id' });
      return;
    }

    deleteEvent(id);
    res.status(200).json({ deleted: true, id: req.params.id });
  } catch (err) {
    handleEventError(err, res, next);
  }
}
export function addEventSeatsController(req: Request, res: Response, next: NextFunction): void {
  try {
    const id = req.params.id;
    if (typeof id !== 'string') {
      res.status(400).json({ error: 'Invalid event id' });
      return;
    }
    const result = addEventSeats(id, req.body);
    res.status(200).json(result);
  } catch (err) {
    handleEventError(err, res, next);
  }
}
export function bookEventController(req: Request, res: Response, next: NextFunction): void {
  try {
    const eventid = req.params.id;
    if (typeof eventid !== 'string') {
      res.status(400).json({ error: 'Invalid event id' });
      return;
    }
    const userid = req.params.id;
    if (typeof userid !== 'string') {
      res.status(400).json({ error: 'Invalid event id' });
      return;
    }
    const userId = req.user?.sub ?? userid;
    if (!userId || typeof userId !== 'string') {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    
    const result = bookEvent(eventid, userId, req.body);
    res.status(201).json(result);
  } catch (err) {
    handleEventError(err, res, next);
  }
}
function requireAuthenticatedUserId(req: Request, res: Response): string | null {
  const userId = req.user?.sub;
  if (typeof userId !== 'string' || userId.length === 0) {
    res.status(401).json({ error: 'Unauthorized' });
    return null;
  }
  return userId;
}

export function listMyBookingsController(req: Request, res: Response, next: NextFunction): void {
  try {
    const userId = requireAuthenticatedUserId(req, res);
    if (!userId) {
      return;
    }

    const bookings = getUserBookings(userId);
    res.status(200).json({ bookings });
  } catch (err) {
    handleEventError(err, res, next);
  }
}
function parseNonEmptyIdParam(req: Request, res: Response, label: string): string | null {
  const value = req.params.id;
  if (typeof value !== 'string' || value.trim().length === 0) {
    res.status(400).json({ error: `Invalid ${label} id` });
    return null;
  }
  return value.trim();
}

export function cancelBookingController(req: Request, res: Response, next: NextFunction): void {
  try {
    const bookingId = parseNonEmptyIdParam(req, res, 'booking');
    if (!bookingId) {
      return;
    }

    const userId = requireAuthenticatedUserId(req, res);
    if (!userId) {
      return;
    }

    const booking = cancelBooking(bookingId, userId);
    res.status(200).json({ booking });
  } catch (err) {
    handleEventError(err, res, next);
  }
}
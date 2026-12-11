import type { NextFunction, Request, Response } from 'express';
import { createEvent, EventError } from '../services/eventService.js';

export function createEventController(req: Request, res: Response, next: NextFunction): void {
  try {
    if (!req.body || typeof req.body !== 'object' || Object.keys(req.body).length === 0) {
      res.status(400).json({ error: 'Event payload cannot be empty' });
      return;
    }

    const { eventCode, name, venue, category, dateTime, ticketPrice, seatsAvailable } = req.body;
    const result = createEvent({
      eventCode,
      name,
      venue,
      category,
      dateTime,
      ticketPrice,
      seatsAvailable,
    });

    res.status(201).json(result);
  } catch (err) { 
    if (err instanceof EventError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    next(err);
  }
}
// src/controllers/eventController.ts
import type { NextFunction, Request, Response } from 'express';
import * as eventService from '../services/eventService.js';
import { createEvent, EventError } from '../services/eventService.js';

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
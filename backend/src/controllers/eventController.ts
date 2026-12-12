import type { Request, Response, NextFunction } from 'express';
import {
  listUpcomingEvents,
  searchEvents,
  createEvent,
  updateEvent,
  deleteEvent,
  addEventSeats,
  EventError,
} from '../services/eventService.js';

function handleEventError(err: unknown, res: Response, next: NextFunction): void {
  if (err instanceof EventError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }
  next(err);
}


export async function listEventsController(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const events = await listUpcomingEvents();
    res.status(200).json({ events });
  } catch (err) {
    handleEventError(err, res, next);
  }
}

export async function searchEventsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const events = await searchEvents(req.query);
    res.status(200).json({ events });
  } catch (err) {
    handleEventError(err, res, next);
  }
}

export async function createEventController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await createEvent(req.body);
    res.status(201).json(result);
  } catch (err) {
    handleEventError(err, res, next);
  }
}

export async function updateEventController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const eventId = req.params.id;
    if (typeof eventId !== 'string') {
      res.status(400).json({ error: 'Invalid event id' });
      return;
    }

    const result = await updateEvent(eventId, req.body);
    res.status(200).json(result);
  } catch (err) {
    handleEventError(err, res, next);
  }
}

export async function deleteEventController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const eventId = req.params.id;
    if (typeof eventId !== 'string') {
      res.status(400).json({ error: 'Invalid event id' });
      return;
    }

    await deleteEvent(eventId);
    res.status(204).send();
  } catch (err) {
    handleEventError(err, res, next);
  }
}

export async function addEventSeatsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const eventId = req.params.id;
    if (typeof eventId !== 'string') {
      res.status(400).json({ error: 'Invalid event id' });
      return;
    }

    const result = await addEventSeats(eventId, req.body);
    res.status(200).json(result);
  } catch (err) {
    handleEventError(err, res, next);
  }
}

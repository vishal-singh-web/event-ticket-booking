import { Router } from 'express';
import {
  addEventSeatsController,
  createEventController,
  deleteEventController,
  listEventsController,
  searchEventsController,
  updateEventController,
} from '../controllers/eventController.js';
import { bookEventController } from '../controllers/bookingController.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';

export const eventRouter = Router();

// Register /search before /:id routes
eventRouter.get('/search', requireAuth, searchEventsController);
eventRouter.get('/', requireAuth, listEventsController);

eventRouter.post('/', requireAuth, requireAdmin, createEventController);
eventRouter.put('/:id', requireAuth, requireAdmin, updateEventController);
eventRouter.delete('/:id', requireAuth, requireAdmin, deleteEventController);
eventRouter.post('/:id/add-seats', requireAuth, requireAdmin, addEventSeatsController);
eventRouter.post('/:id/book', requireAuth, bookEventController);

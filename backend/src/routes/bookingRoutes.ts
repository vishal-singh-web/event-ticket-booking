import { Router } from 'express';
import {
  cancelBookingController,
  listMyBookingsController,
} from '../controllers/bookingController.js';
import { requireAuth } from '../middleware/auth.js';

export const bookingRouter = Router();

bookingRouter.get('/me', requireAuth, listMyBookingsController);
bookingRouter.post('/:id/cancel', requireAuth, cancelBookingController);

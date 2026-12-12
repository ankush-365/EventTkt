import { Router } from 'express';
import * as bookings from '../controllers/bookingController';
import { authenticate } from '../middleware/authenticate';

export const bookingRoutes = Router();

bookingRoutes.use(authenticate);

bookingRoutes.get('/me', bookings.listMine);
bookingRoutes.post('/:id/cancel', bookings.cancel);

import express from 'express';
import cors from 'cors';
import { authRoutes } from './routes/authRoutes';
import { eventRoutes } from './routes/eventRoutes';
import { bookingRoutes } from './routes/bookingRoutes';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';

/**
 * Builds the Express application. Kept separate from server.ts (which calls listen) so the
 * tests can drive the real app in-process with Supertest. Express 5 forwards errors thrown
 * in async handlers to the error handler automatically.
 */
export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.use('/api/auth', authRoutes);
  app.use('/api/events', eventRoutes);
  app.use('/api/bookings', bookingRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

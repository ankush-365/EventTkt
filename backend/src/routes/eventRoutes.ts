import { Router } from 'express';
import * as events from '../controllers/eventController';
import { authenticate } from '../middleware/authenticate';
import { requireAdmin } from '../middleware/requireAdmin';

export const eventRoutes = Router();

// Every event endpoint is protected.
eventRoutes.use(authenticate);

eventRoutes.get('/', events.list);
// '/search' must be registered before '/:id' routes so "search" is never treated as an id.
eventRoutes.get('/search', events.search);
eventRoutes.post('/', requireAdmin, events.create);
eventRoutes.put('/:id', requireAdmin, events.update);
eventRoutes.delete('/:id', requireAdmin, events.remove);
eventRoutes.post('/:id/book', events.book);
eventRoutes.post('/:id/add-seats', requireAdmin, events.addSeats);

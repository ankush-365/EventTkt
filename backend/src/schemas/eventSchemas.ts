import { z } from 'zod';
import { Category } from '@prisma/client';
import { hasAtMostTwoDecimals } from '../utils/money';
import { positiveInt } from './common';

const CATEGORIES = Object.values(Category) as [Category, ...Category[]];

/** Accepts "concert" or "CONCERT"; stores the enum value. */
const category = z.preprocess(
  (v) => (typeof v === 'string' ? v.trim().toUpperCase() : v),
  z.enum(CATEGORIES, { errorMap: () => ({ message: `category must be one of: ${CATEGORIES.join(', ')}` }) }),
);

/** Event codes are trimmed and upper-cased so that "jazz-01" and "JAZZ-01" count as the same code. */
const code = z.string().trim().min(1, 'code is required').max(50).toUpperCase();

const isoDate = z.coerce.date({ errorMap: () => ({ message: 'must be a valid date' }) });

const price = z
  .number({ required_error: 'price is required', invalid_type_error: 'price must be a number' })
  .nonnegative('price cannot be negative')
  .refine(hasAtMostTwoDecimals, 'price can have at most 2 decimal places');

const seatsAvailable = z
  .number({ required_error: 'seatsAvailable is required', invalid_type_error: 'seatsAvailable must be a number' })
  .int('seatsAvailable must be a whole number')
  .min(0, 'seatsAvailable cannot be negative');

const eventFields = {
  code,
  name: z.string().trim().min(1, 'name is required').max(200),
  venue: z.string().trim().min(1, 'venue is required').max(200),
  category,
  dateTime: isoDate,
  price,
  seatsAvailable,
};

export const createEventSchema = z.object(eventFields);

export const updateEventSchema = z
  .object(eventFields)
  .partial()
  .refine((data) => Object.keys(data).length > 0, 'Provide at least one field to update');

/** Query-string filters for GET /api/events/search. All optional, combined with AND. */
export const searchEventsSchema = z
  .object({
    name: z.string().trim().min(1).optional(),
    venue: z.string().trim().min(1).optional(),
    category: category.optional(),
    dateFrom: isoDate.optional(),
    dateTo: isoDate.optional(),
    minPrice: z.coerce.number({ invalid_type_error: 'minPrice must be a number' }).nonnegative().optional(),
    maxPrice: z.coerce.number({ invalid_type_error: 'maxPrice must be a number' }).nonnegative().optional(),
  })
  .refine((q) => !(q.dateFrom && q.dateTo) || q.dateFrom <= q.dateTo, 'dateFrom must be before dateTo')
  .refine(
    (q) => q.minPrice === undefined || q.maxPrice === undefined || q.minPrice <= q.maxPrice,
    'minPrice must not exceed maxPrice',
  );

export const addSeatsSchema = z.object({ seats: positiveInt('seats') });

export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
export type SearchEventsInput = z.infer<typeof searchEventsSchema>;

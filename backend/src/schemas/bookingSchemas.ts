import { z } from 'zod';
import { positiveInt } from './common';

export const bookTicketsSchema = z.object({ tickets: positiveInt('tickets') });

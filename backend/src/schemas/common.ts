import { z } from 'zod';
import { ValidationError } from '../errors';

/**
 * Parses untrusted input with a zod schema. On failure it throws a ValidationError
 * whose message lists every problem, e.g. "tickets: Expected integer, received float".
 */
export function parseInput<S extends z.ZodTypeAny>(schema: S, data: unknown): z.output<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const message = result.error.issues
      .map((issue) => (issue.path.length ? `${issue.path.join('.')}: ${issue.message}` : issue.message))
      .join('; ');
    throw new ValidationError(message);
  }
  return result.data;
}

/** A whole number >= 1. Strings such as "2" are rejected on purpose: JSON bodies must send numbers. */
export const positiveInt = (field: string) =>
  z
    .number({ required_error: `${field} is required`, invalid_type_error: `${field} must be a number` })
    .int(`${field} must be a whole number`)
    .min(1, `${field} must be at least 1`);

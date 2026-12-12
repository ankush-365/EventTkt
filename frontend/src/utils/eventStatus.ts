import type { Booking, Event } from '../types';

/**
 * UI mirrors of the backend's business rules. The backend still enforces every rule; these only
 * decide which buttons are enabled so users are not offered actions that would be rejected.
 */

export const hasStarted = (event: Pick<Event, 'dateTime'>, now: Date = new Date()) => new Date(event.dateTime) <= now;

export const isSoldOut = (event: Pick<Event, 'seatsAvailable'>) => event.seatsAvailable <= 0;

/** Why an event cannot be booked, or null if it can. */
export function bookingBlockReason(event: Event, now: Date = new Date()): 'Started' | 'Sold out' | null {
  if (hasStarted(event, now)) return 'Started';
  if (isSoldOut(event)) return 'Sold out';
  return null;
}

export const canCancel = (booking: Booking, now: Date = new Date()) =>
  booking.status === 'CONFIRMED' && !hasStarted(booking.event, now);

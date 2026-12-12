import { bookingBlockReason, canCancel, hasStarted, isSoldOut } from './eventStatus';
import { daysFromNow, makeBooking, makeEvent } from '../test/fixtures';

describe('eventStatus rules', () => {
  it('detects events that have started', () => {
    expect(hasStarted(makeEvent({ dateTime: daysFromNow(-1) }))).toBe(true);
    expect(hasStarted(makeEvent({ dateTime: daysFromNow(1) }))).toBe(false);
  });

  it('treats an event starting exactly now as started', () => {
    const now = new Date();
    expect(hasStarted({ dateTime: now.toISOString() }, now)).toBe(true);
  });

  it('detects sold-out events', () => {
    expect(isSoldOut(makeEvent({ seatsAvailable: 0 }))).toBe(true);
    expect(isSoldOut(makeEvent({ seatsAvailable: 1 }))).toBe(false);
  });

  it('explains why an event cannot be booked ("Started" wins over "Sold out")', () => {
    expect(bookingBlockReason(makeEvent())).toBeNull();
    expect(bookingBlockReason(makeEvent({ seatsAvailable: 0 }))).toBe('Sold out');
    expect(bookingBlockReason(makeEvent({ dateTime: daysFromNow(-1), seatsAvailable: 0 }))).toBe('Started');
  });

  it('allows cancelling only confirmed bookings for events that have not started', () => {
    expect(canCancel(makeBooking())).toBe(true);
    expect(canCancel(makeBooking({ status: 'CANCELLED' }))).toBe(false);
    expect(canCancel(makeBooking({ event: makeEvent({ dateTime: daysFromNow(-1) }) }))).toBe(false);
  });
});

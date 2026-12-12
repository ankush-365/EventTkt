import type { Booking, Event } from '@prisma/client';
import { prisma } from '../db';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../errors';

type BookingWithEvent = Booking & { event: Event };

/**
 * Books `tickets` seats on an event for a user.
 *
 * Seats are decremented with a conditional update (`WHERE seatsAvailable >= tickets`) inside the same
 * transaction that creates the booking. Two concurrent requests can therefore never oversell
 * the event, and if anything fails the decrement is rolled back, so seats are never changed by a
 * rejected request.
 */
export async function book(
  userId: string,
  eventId: string,
  tickets: number,
  now: Date = new Date(),
): Promise<BookingWithEvent> {
  return prisma.$transaction(async (tx) => {
    const event = await tx.event.findUnique({ where: { id: eventId } });
    if (!event) throw new NotFoundError('Event not found');
    if (event.dateTime <= now) throw new ValidationError('This event has already started and can no longer be booked');

    const { count } = await tx.event.updateMany({
      where: { id: eventId, seatsAvailable: { gte: tickets } },
      data: { seatsAvailable: { decrement: tickets } },
    });
    if (count === 0) {
      throw new ConflictError(
        event.seatsAvailable === 0
          ? 'This event is sold out'
          : `Not enough seats: requested ${tickets}, but only ${event.seatsAvailable} available`,
      );
    }

    return tx.booking.create({
      data: {
        userId,
        eventId,
        tickets,
        totalPriceCents: event.priceCents * tickets, // price snapshot at booking time
        status: 'CONFIRMED',
        bookedAt: now,
      },
      include: { event: true },
    });
  });
}

/** The user's bookings, newest first, each with its event. */
export function listForUser(userId: string): Promise<BookingWithEvent[]> {
  return prisma.booking.findMany({
    where: { userId },
    include: { event: true },
    orderBy: { bookedAt: 'desc' },
  });
}

/**
 * Cancels a booking. Only its owner may cancel it, only once, and only before the event starts.
 * Marks it CANCELLED and returns its tickets to the event's seats, atomically.
 */
export async function cancel(userId: string, bookingId: string, now: Date = new Date()): Promise<BookingWithEvent> {
  return prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({ where: { id: bookingId }, include: { event: true } });
    if (!booking) throw new NotFoundError('Booking not found');
    if (booking.userId !== userId) throw new ForbiddenError('You can only cancel your own bookings');
    if (booking.status === 'CANCELLED') throw new ConflictError('This booking is already cancelled');
    if (booking.event.dateTime <= now) {
      throw new ValidationError('This event has already started, so the booking can no longer be cancelled');
    }

    // Conditional on status so that a concurrent double-cancel can only succeed once.
    const { count } = await tx.booking.updateMany({
      where: { id: bookingId, status: 'CONFIRMED' },
      data: { status: 'CANCELLED', cancelledAt: now },
    });
    if (count === 0) throw new ConflictError('This booking is already cancelled');

    await tx.event.update({
      where: { id: booking.eventId },
      data: { seatsAvailable: { increment: booking.tickets } },
    });

    return tx.booking.findUniqueOrThrow({ where: { id: bookingId }, include: { event: true } });
  });
}

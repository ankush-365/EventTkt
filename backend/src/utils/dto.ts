import type { Booking, Event, User } from '@prisma/client';
import { fromCents } from './money';

/** Shapes database rows into the public API representation (cents → price, no secrets). */

export const toEventDto = (event: Event) => ({
  id: event.id,
  code: event.code,
  name: event.name,
  venue: event.venue,
  category: event.category,
  dateTime: event.dateTime.toISOString(),
  price: fromCents(event.priceCents),
  seatsAvailable: event.seatsAvailable,
  createdAt: event.createdAt.toISOString(),
  updatedAt: event.updatedAt.toISOString(),
});

export const toBookingDto = (booking: Booking & { event?: Event }) => ({
  id: booking.id,
  userId: booking.userId,
  eventId: booking.eventId,
  tickets: booking.tickets,
  totalPrice: fromCents(booking.totalPriceCents),
  status: booking.status,
  bookedAt: booking.bookedAt.toISOString(),
  cancelledAt: booking.cancelledAt ? booking.cancelledAt.toISOString() : null,
  ...(booking.event ? { event: toEventDto(booking.event) } : {}),
});

export const toUserDto = (user: User) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
});

export type EventDto = ReturnType<typeof toEventDto>;
export type BookingDto = ReturnType<typeof toBookingDto>;
export type UserDto = ReturnType<typeof toUserDto>;

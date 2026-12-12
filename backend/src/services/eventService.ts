import { Prisma, type Event } from '@prisma/client';
import { prisma } from '../db';
import { ConflictError, NotFoundError, ValidationError } from '../errors';
import type { CreateEventInput, SearchEventsInput, UpdateEventInput } from '../schemas/eventSchemas';
import { toCents } from '../utils/money';

const duplicateCodeError = (code: string) => new ConflictError(`Event code '${code}' already exists`);

/** True when a Prisma error is a unique-constraint violation (the DB-level backstop for event codes). */
const isUniqueViolation = (err: unknown) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';

export async function getEventOrThrow(id: string): Promise<Event> {
  const event = await prisma.event.findUnique({ where: { id } });
  if (!event) throw new NotFoundError('Event not found');
  return event;
}

/** All events that have not started yet, soonest first. */
export function listUpcoming(now: Date = new Date()): Promise<Event[]> {
  return prisma.event.findMany({ where: { dateTime: { gt: now } }, orderBy: { dateTime: 'asc' } });
}

/**
 * Searches upcoming events. Text filters are partial matches (case-insensitive for ASCII, the
 * behaviour of SQLite's LIKE); date and price ranges are inclusive. All filters are combined with AND.
 */
export function search(filters: SearchEventsInput, now: Date = new Date()): Promise<Event[]> {
  const where: Prisma.EventWhereInput = {
    dateTime: { gt: now, gte: filters.dateFrom, lte: filters.dateTo },
    name: filters.name ? { contains: filters.name } : undefined,
    venue: filters.venue ? { contains: filters.venue } : undefined,
    category: filters.category,
    priceCents: {
      gte: filters.minPrice !== undefined ? toCents(filters.minPrice) : undefined,
      lte: filters.maxPrice !== undefined ? toCents(filters.maxPrice) : undefined,
    },
  };
  return prisma.event.findMany({ where, orderBy: { dateTime: 'asc' } });
}

function assertFutureDate(dateTime: Date | undefined, now: Date) {
  if (dateTime && dateTime <= now) throw new ValidationError('Event date and time must be in the future');
}

export async function create(input: CreateEventInput, now: Date = new Date()): Promise<Event> {
  assertFutureDate(input.dateTime, now);
  if (await prisma.event.findUnique({ where: { code: input.code } })) throw duplicateCodeError(input.code);

  const { price, ...rest } = input;
  try {
    return await prisma.event.create({ data: { ...rest, priceCents: toCents(price) } });
  } catch (err) {
    if (isUniqueViolation(err)) throw duplicateCodeError(input.code); // lost a race with a concurrent create
    throw err;
  }
}

export async function update(id: string, input: UpdateEventInput, now: Date = new Date()): Promise<Event> {
  const existing = await getEventOrThrow(id);
  assertFutureDate(input.dateTime, now);

  if (input.code && input.code !== existing.code) {
    if (await prisma.event.findUnique({ where: { code: input.code } })) throw duplicateCodeError(input.code);
  }

  const { price, ...rest } = input;
  try {
    return await prisma.event.update({
      where: { id },
      data: { ...rest, ...(price !== undefined ? { priceCents: toCents(price) } : {}) },
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw duplicateCodeError(input.code ?? existing.code);
    throw err;
  }
}

/** Deletes an event. Its bookings are removed with it (onDelete: Cascade). */
export async function remove(id: string): Promise<void> {
  await getEventOrThrow(id);
  await prisma.event.delete({ where: { id } });
}

/** Admin action: increases the seats available by `seats` (an atomic increment). */
export async function addSeats(id: string, seats: number): Promise<Event> {
  await getEventOrThrow(id);
  return prisma.event.update({ where: { id }, data: { seatsAvailable: { increment: seats } } });
}

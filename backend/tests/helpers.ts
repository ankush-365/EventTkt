import request from 'supertest';
import bcrypt from 'bcryptjs';
import type { Event, Role } from '@prisma/client';
import { createApp } from '../src/app';
import { prisma } from '../src/db';
import { signToken } from '../src/services/authService';

export const app = createApp();
export const api = () => request(app);

const DAY = 24 * 60 * 60 * 1000;
export const daysFromNow = (days: number) => new Date(Date.now() + days * DAY);

/** Wipes all tables (children first) so each test starts from a clean database. */
export async function resetDb() {
  await prisma.booking.deleteMany();
  await prisma.event.deleteMany();
  await prisma.user.deleteMany();
}

let userCounter = 0;

export async function createUser(role: Role = 'USER') {
  userCounter += 1;
  const user = await prisma.user.create({
    data: {
      name: `${role} ${userCounter}`,
      email: `${role.toLowerCase()}${userCounter}@test.com`,
      passwordHash: await bcrypt.hash('password123', 4),
      role,
    },
  });
  return { user, token: signToken(user), auth: { Authorization: `Bearer ${signToken(user)}` } };
}

export const createAdmin = () => createUser('ADMIN');

let eventCounter = 0;

/** Inserts an event directly (bypassing the API), e.g. to create events in the past. */
export async function makeEvent(overrides: Partial<Omit<Event, 'id' | 'createdAt' | 'updatedAt'>> = {}) {
  eventCounter += 1;
  return prisma.event.create({
    data: {
      code: `EVT-${eventCounter}`,
      name: `Event ${eventCounter}`,
      venue: 'Main Hall',
      category: 'CONCERT',
      dateTime: daysFromNow(10),
      priceCents: 50000,
      seatsAvailable: 100,
      ...overrides,
    },
  });
}

/** A valid body for POST /api/events. */
export function eventPayload(overrides: Record<string, unknown> = {}) {
  eventCounter += 1;
  return {
    code: `NEW-${eventCounter}`,
    name: 'Jazz Night',
    venue: 'Blue Note Club',
    category: 'concert',
    dateTime: daysFromNow(30).toISOString(),
    price: 499.99,
    seatsAvailable: 120,
    ...overrides,
  };
}

export const seatsOf = async (eventId: string) =>
  (await prisma.event.findUniqueOrThrow({ where: { id: eventId } })).seatsAvailable;

export { prisma };

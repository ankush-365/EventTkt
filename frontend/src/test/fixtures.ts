import type { Booking, Event } from '../types';

const DAY = 24 * 60 * 60 * 1000;
export const daysFromNow = (d: number) => new Date(Date.now() + d * DAY).toISOString();

export const makeEvent = (overrides: Partial<Event> = {}): Event => ({
  id: 'evt-1',
  code: 'CON-JAZZ',
  name: 'Jazz by the Bay',
  venue: 'NCPA, Mumbai',
  category: 'CONCERT',
  dateTime: daysFromNow(5),
  price: 1200,
  seatsAvailable: 80,
  ...overrides,
});

export const makeBooking = (overrides: Partial<Booking> = {}): Booking => ({
  id: 'bk-1',
  eventId: 'evt-1',
  tickets: 2,
  totalPrice: 2400,
  status: 'CONFIRMED',
  bookedAt: new Date().toISOString(),
  cancelledAt: null,
  event: makeEvent(),
  ...overrides,
});

/** Mocks global fetch with a queue of JSON responses; returns the mock for assertions. */
export function mockFetch(...responses: Array<{ status?: number; body?: unknown }>) {
  const fn = vi.fn();
  for (const r of responses) {
    fn.mockResolvedValueOnce({
      ok: (r.status ?? 200) < 400,
      status: r.status ?? 200,
      json: async () => r.body,
    });
  }
  vi.stubGlobal('fetch', fn);
  return fn;
}

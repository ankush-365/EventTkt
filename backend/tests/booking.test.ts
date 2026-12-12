import { api, createUser, daysFromNow, makeEvent, prisma, resetDb, seatsOf } from './helpers';

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

describe('POST /api/events/:id/book', () => {
  it('books tickets, decreases seats by that amount, and stores the full booking record', async () => {
    const { user, auth } = await createUser();
    const event = await makeEvent({ seatsAvailable: 10, priceCents: 49999 });
    const before = Date.now();

    const res = await api().post(`/api/events/${event.id}/book`).set(auth).send({ tickets: 3 });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      id: expect.any(String),
      userId: user.id,
      eventId: event.id,
      tickets: 3,
      totalPrice: 1499.97,
      status: 'CONFIRMED',
      cancelledAt: null,
    });
    expect(new Date(res.body.bookedAt).getTime()).toBeGreaterThanOrEqual(before - 1000);
    expect(res.body.event.seatsAvailable).toBe(7);
    expect(await seatsOf(event.id)).toBe(7);

    const stored = await prisma.booking.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(stored).toMatchObject({ userId: user.id, eventId: event.id, tickets: 3, totalPriceCents: 149997, status: 'CONFIRMED' });
  });

  it('allows booking exactly all remaining seats', async () => {
    const { auth } = await createUser();
    const event = await makeEvent({ seatsAvailable: 4 });
    const res = await api().post(`/api/events/${event.id}/book`).set(auth).send({ tickets: 4 });
    expect(res.status).toBe(201);
    expect(await seatsOf(event.id)).toBe(0);
  });

  describe('ticket count validation (seats must not change on rejection)', () => {
    it.each([
      ['zero', 0, /at least 1/],
      ['negative', -2, /at least 1/],
      ['a decimal', 1.5, /whole number/],
      ['a string', '2', /must be a number/],
      ['null', null, /must be a number/],
      ['missing', undefined, /tickets is required/],
    ])('rejects %s with 400', async (_label, tickets, message) => {
      const { auth } = await createUser();
      const event = await makeEvent({ seatsAvailable: 10 });

      const res = await api().post(`/api/events/${event.id}/book`).set(auth).send({ tickets });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(message);
      expect(await seatsOf(event.id)).toBe(10);
      expect(await prisma.booking.count()).toBe(0);
    });

    it('rejects more tickets than seats available with 409 and a clear message', async () => {
      const { auth } = await createUser();
      const event = await makeEvent({ seatsAvailable: 3 });

      const res = await api().post(`/api/events/${event.id}/book`).set(auth).send({ tickets: 4 });

      expect(res.status).toBe(409);
      expect(res.body.error).toBe('Not enough seats: requested 4, but only 3 available');
      expect(await seatsOf(event.id)).toBe(3);
      expect(await prisma.booking.count()).toBe(0);
    });

    it('rejects booking a sold-out event', async () => {
      const { auth } = await createUser();
      const event = await makeEvent({ seatsAvailable: 0 });
      const res = await api().post(`/api/events/${event.id}/book`).set(auth).send({ tickets: 1 });
      expect(res.status).toBe(409);
      expect(res.body.error).toBe('This event is sold out');
      expect(await seatsOf(event.id)).toBe(0);
    });
  });

  it('rejects booking an event that has already started', async () => {
    const { auth } = await createUser();
    const event = await makeEvent({ dateTime: daysFromNow(-1), seatsAvailable: 10 });

    const res = await api().post(`/api/events/${event.id}/book`).set(auth).send({ tickets: 1 });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/already started/);
    expect(await seatsOf(event.id)).toBe(10);
  });

  it('returns 404 for an unknown event', async () => {
    const { auth } = await createUser();
    const res = await api().post('/api/events/no-such-event/book').set(auth).send({ tickets: 1 });
    expect(res.status).toBe(404);
  });

  it('requires authentication', async () => {
    const event = await makeEvent();
    const res = await api().post(`/api/events/${event.id}/book`).send({ tickets: 1 });
    expect(res.status).toBe(401);
  });

  it('never oversells and never errors under a burst of concurrent requests', async () => {
    const event = await makeEvent({ seatsAvailable: 10 });
    const users = await Promise.all(Array.from({ length: 30 }, () => createUser()));

    const results = await Promise.all(
      users.map(({ auth }) => api().post(`/api/events/${event.id}/book`).set(auth).send({ tickets: 1 })),
    );

    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(10);
    expect(statuses.filter((s) => s === 409)).toHaveLength(20); // clean "sold out", never a 500
    expect(await seatsOf(event.id)).toBe(0);
    expect(await prisma.booking.count()).toBe(10);
  });

  it('keeps the price paid even if the event price changes later', async () => {
    const { auth } = await createUser();
    const event = await makeEvent({ priceCents: 10000 });
    const booking = await api().post(`/api/events/${event.id}/book`).set(auth).send({ tickets: 2 });

    await prisma.event.update({ where: { id: event.id }, data: { priceCents: 99900 } });

    const mine = await api().get('/api/bookings/me').set(auth);
    expect(mine.body.find((b: { id: string }) => b.id === booking.body.id).totalPrice).toBe(200);
  });
});

describe('GET /api/bookings/me', () => {
  it("returns only the logged-in user's bookings, newest first, with event details", async () => {
    const me = await createUser();
    const other = await createUser();
    const e1 = await makeEvent({ name: 'First' });
    const e2 = await makeEvent({ name: 'Second' });

    await api().post(`/api/events/${e1.id}/book`).set(me.auth).send({ tickets: 1 });
    await new Promise((r) => setTimeout(r, 5)); // make bookedAt strictly increasing
    await api().post(`/api/events/${e2.id}/book`).set(me.auth).send({ tickets: 2 });
    await api().post(`/api/events/${e1.id}/book`).set(other.auth).send({ tickets: 1 });

    const res = await api().get('/api/bookings/me').set(me.auth);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body.map((b: { event: { name: string } }) => b.event.name)).toEqual(['Second', 'First']);
    expect(res.body.every((b: { userId: string }) => b.userId === me.user.id)).toBe(true);
  });

  it('returns an empty list for a user with no bookings', async () => {
    const { auth } = await createUser();
    const res = await api().get('/api/bookings/me').set(auth);
    expect(res.body).toEqual([]);
  });

  it('requires authentication', async () => {
    expect((await api().get('/api/bookings/me')).status).toBe(401);
  });
});

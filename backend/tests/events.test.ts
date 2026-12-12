import { api, createAdmin, createUser, daysFromNow, eventPayload, makeEvent, prisma, resetDb } from './helpers';

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

describe('POST /api/events (admin only)', () => {
  it('lets an admin create an event with all required fields', async () => {
    const { auth } = await createAdmin();
    const payload = eventPayload({ code: 'jazz-01' });

    const res = await api().post('/api/events').set(auth).send(payload);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      id: expect.any(String),
      code: 'JAZZ-01', // normalised
      name: 'Jazz Night',
      venue: 'Blue Note Club',
      category: 'CONCERT',
      dateTime: payload.dateTime,
      price: 499.99,
      seatsAvailable: 120,
    });
  });

  it('stores the price exactly as integer cents, avoiding float errors (0.29 * 100 = 28.999…)', async () => {
    const { auth } = await createAdmin();
    const res = await api().post('/api/events').set(auth).send(eventPayload({ price: 0.29 }));
    const row = await prisma.event.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(row.priceCents).toBe(29);
    expect(res.body.price).toBe(0.29);
  });

  it('rejects a regular user with 403', async () => {
    const { auth } = await createUser();
    const res = await api().post('/api/events').set(auth).send(eventPayload());
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('Admin access required');
  });

  it('rejects an unauthenticated request with 401', async () => {
    const res = await api().post('/api/events').send(eventPayload());
    expect(res.status).toBe(401);
  });

  describe('unique event code', () => {
    it('rejects a duplicate code with 409 and a clear error', async () => {
      const { auth } = await createAdmin();
      await api().post('/api/events').set(auth).send(eventPayload({ code: 'ROCK-1' }));

      const res = await api().post('/api/events').set(auth).send(eventPayload({ code: 'ROCK-1' }));

      expect(res.status).toBe(409);
      expect(res.body.error).toBe("Event code 'ROCK-1' already exists");
      expect(await prisma.event.count()).toBe(1);
    });

    it('treats codes case-insensitively and ignores surrounding spaces', async () => {
      const { auth } = await createAdmin();
      await api().post('/api/events').set(auth).send(eventPayload({ code: 'ROCK-1' }));
      const res = await api().post('/api/events').set(auth).send(eventPayload({ code: '  rock-1 ' }));
      expect(res.status).toBe(409);
    });
  });

  it.each([
    ['missing code', { code: undefined }, /code/],
    ['empty name', { name: '  ' }, /name/],
    ['missing venue', { venue: undefined }, /venue/],
    ['unknown category', { category: 'opera' }, /category must be one of/],
    ['invalid date', { dateTime: 'not-a-date' }, /dateTime/],
    ['negative price', { price: -5 }, /price cannot be negative/],
    ['price with 3 decimals', { price: 10.123 }, /2 decimal places/],
    ['non-integer seats', { seatsAvailable: 10.5 }, /whole number/],
    ['negative seats', { seatsAvailable: -1 }, /cannot be negative/],
  ])('rejects %s with 400', async (_label, override, message) => {
    const { auth } = await createAdmin();
    const res = await api().post('/api/events').set(auth).send(eventPayload(override));
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(message);
  });

  it('rejects an event dated in the past', async () => {
    const { auth } = await createAdmin();
    const res = await api()
      .post('/api/events')
      .set(auth)
      .send(eventPayload({ dateTime: daysFromNow(-1).toISOString() }));
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/must be in the future/);
  });

  it('accepts all four categories, case-insensitively', async () => {
    const { auth } = await createAdmin();
    for (const category of ['concert', 'Conference', 'SPORTS', 'theatre']) {
      const res = await api().post('/api/events').set(auth).send(eventPayload({ category }));
      expect(res.status).toBe(201);
    }
  });
});

describe('GET /api/events', () => {
  it('lists only upcoming events, soonest first', async () => {
    const { auth } = await createUser();
    const later = await makeEvent({ name: 'Later', dateTime: daysFromNow(20) });
    const sooner = await makeEvent({ name: 'Sooner', dateTime: daysFromNow(2) });
    await makeEvent({ name: 'Past', dateTime: daysFromNow(-1) });

    const res = await api().get('/api/events').set(auth);

    expect(res.status).toBe(200);
    expect(res.body.map((e: { id: string }) => e.id)).toEqual([sooner.id, later.id]);
  });

  it('includes sold-out upcoming events (so the UI can show them as sold out)', async () => {
    const { auth } = await createUser();
    await makeEvent({ seatsAvailable: 0 });
    const res = await api().get('/api/events').set(auth);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].seatsAvailable).toBe(0);
  });
});

describe('PUT /api/events/:id (admin only)', () => {
  it('updates the given fields and leaves others unchanged', async () => {
    const { auth } = await createAdmin();
    const event = await makeEvent({ name: 'Old name', venue: 'Old venue' });

    const res = await api().put(`/api/events/${event.id}`).set(auth).send({ name: 'New name', price: 250 });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ name: 'New name', venue: 'Old venue', price: 250, code: event.code });
  });

  it('rejects changing the code to one that another event uses (409)', async () => {
    const { auth } = await createAdmin();
    await makeEvent({ code: 'TAKEN' });
    const event = await makeEvent({ code: 'MINE' });

    const res = await api().put(`/api/events/${event.id}`).set(auth).send({ code: 'taken' });

    expect(res.status).toBe(409);
    expect(res.body.error).toBe("Event code 'TAKEN' already exists");
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).code).toBe('MINE');
  });

  it('allows an update that keeps the event’s own code', async () => {
    const { auth } = await createAdmin();
    const event = await makeEvent({ code: 'MINE' });
    const res = await api().put(`/api/events/${event.id}`).set(auth).send({ code: 'MINE', name: 'Renamed' });
    expect(res.status).toBe(200);
  });

  it('rejects an empty update body with 400', async () => {
    const { auth } = await createAdmin();
    const event = await makeEvent();
    const res = await api().put(`/api/events/${event.id}`).set(auth).send({});
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/at least one field/);
  });

  it('rejects moving an event into the past', async () => {
    const { auth } = await createAdmin();
    const event = await makeEvent();
    const res = await api()
      .put(`/api/events/${event.id}`)
      .set(auth)
      .send({ dateTime: daysFromNow(-2).toISOString() });
    expect(res.status).toBe(400);
  });

  it('returns 404 for an unknown event', async () => {
    const { auth } = await createAdmin();
    const res = await api().put('/api/events/does-not-exist').set(auth).send({ name: 'x' });
    expect(res.status).toBe(404);
  });

  it('rejects a regular user with 403', async () => {
    const { auth } = await createUser();
    const event = await makeEvent();
    const res = await api().put(`/api/events/${event.id}`).set(auth).send({ name: 'Hacked' });
    expect(res.status).toBe(403);
  });
});

describe('DELETE /api/events/:id (admin only)', () => {
  it('deletes the event and its bookings', async () => {
    const { auth } = await createAdmin();
    const { user } = await createUser();
    const event = await makeEvent();
    await prisma.booking.create({ data: { userId: user.id, eventId: event.id, tickets: 1, totalPriceCents: 100 } });

    const res = await api().delete(`/api/events/${event.id}`).set(auth);

    expect(res.status).toBe(204);
    expect(await prisma.event.count()).toBe(0);
    expect(await prisma.booking.count()).toBe(0);
  });

  it('returns 404 for an unknown event', async () => {
    const { auth } = await createAdmin();
    const res = await api().delete('/api/events/does-not-exist').set(auth);
    expect(res.status).toBe(404);
  });

  it('rejects a regular user with 403', async () => {
    const { auth } = await createUser();
    const event = await makeEvent();
    const res = await api().delete(`/api/events/${event.id}`).set(auth);
    expect(res.status).toBe(403);
    expect(await prisma.event.count()).toBe(1);
  });
});

describe('POST /api/events/:id/add-seats (admin only)', () => {
  it('increases seats available by the given amount', async () => {
    const { auth } = await createAdmin();
    const event = await makeEvent({ seatsAvailable: 10 });

    const res = await api().post(`/api/events/${event.id}/add-seats`).set(auth).send({ seats: 50 });

    expect(res.status).toBe(200);
    expect(res.body.seatsAvailable).toBe(60);
  });

  it.each([[0], [-5], [2.5], ['10'], [null]])('rejects seats = %p with 400', async (seats) => {
    const { auth } = await createAdmin();
    const event = await makeEvent({ seatsAvailable: 10 });
    const res = await api().post(`/api/events/${event.id}/add-seats`).set(auth).send({ seats });
    expect(res.status).toBe(400);
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).seatsAvailable).toBe(10);
  });

  it('returns 404 for an unknown event', async () => {
    const { auth } = await createAdmin();
    const res = await api().post('/api/events/nope/add-seats').set(auth).send({ seats: 5 });
    expect(res.status).toBe(404);
  });

  it('rejects a regular user with 403', async () => {
    const { auth } = await createUser();
    const event = await makeEvent();
    const res = await api().post(`/api/events/${event.id}/add-seats`).set(auth).send({ seats: 5 });
    expect(res.status).toBe(403);
  });
});

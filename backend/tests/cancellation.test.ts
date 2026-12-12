import { api, createUser, daysFromNow, makeEvent, prisma, resetDb, seatsOf } from './helpers';

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

/** Books `tickets` through the API and returns the owner + booking. */
async function bookingFixture(tickets = 2, seats = 10) {
  const owner = await createUser();
  const event = await makeEvent({ seatsAvailable: seats });
  const res = await api().post(`/api/events/${event.id}/book`).set(owner.auth).send({ tickets });
  return { owner, event, booking: res.body };
}

describe('POST /api/bookings/:id/cancel', () => {
  it('cancels the booking and returns its tickets to the seats available', async () => {
    const { owner, event, booking } = await bookingFixture(3, 10);
    expect(await seatsOf(event.id)).toBe(7);

    const res = await api().post(`/api/bookings/${booking.id}/cancel`).set(owner.auth);

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('CANCELLED');
    expect(res.body.cancelledAt).toEqual(expect.any(String));
    expect(await seatsOf(event.id)).toBe(10);
  });

  it('keeps the cancelled booking on record (it is marked, not deleted)', async () => {
    const { owner, booking } = await bookingFixture();
    await api().post(`/api/bookings/${booking.id}/cancel`).set(owner.auth);

    const mine = await api().get('/api/bookings/me').set(owner.auth);
    expect(mine.body).toHaveLength(1);
    expect(mine.body[0].status).toBe('CANCELLED');
  });

  it('cannot be cancelled twice, and seats are only returned once', async () => {
    const { owner, event, booking } = await bookingFixture(2, 10);
    await api().post(`/api/bookings/${booking.id}/cancel`).set(owner.auth);

    const res = await api().post(`/api/bookings/${booking.id}/cancel`).set(owner.auth);

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('This booking is already cancelled');
    expect(await seatsOf(event.id)).toBe(10);
  });

  it('can only be cancelled by the user who made it (403)', async () => {
    const { event, booking } = await bookingFixture(2, 10);
    const stranger = await createUser();

    const res = await api().post(`/api/bookings/${booking.id}/cancel`).set(stranger.auth);

    expect(res.status).toBe(403);
    expect(res.body.error).toBe('You can only cancel your own bookings');
    expect(await seatsOf(event.id)).toBe(8);
  });

  it('is not allowed even for an admin who did not make the booking', async () => {
    const { booking } = await bookingFixture();
    const admin = await createUser('ADMIN');
    const res = await api().post(`/api/bookings/${booking.id}/cancel`).set(admin.auth);
    expect(res.status).toBe(403);
  });

  it('cannot be cancelled once the event has started', async () => {
    const { owner, event, booking } = await bookingFixture(2, 10);
    await prisma.event.update({ where: { id: event.id }, data: { dateTime: daysFromNow(-0.01) } });

    const res = await api().post(`/api/bookings/${booking.id}/cancel`).set(owner.auth);

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/already started/);
    expect(await seatsOf(event.id)).toBe(8);
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe('CONFIRMED');
  });

  it('returns 404 for an unknown booking', async () => {
    const { auth } = await createUser();
    const res = await api().post('/api/bookings/no-such-booking/cancel').set(auth);
    expect(res.status).toBe(404);
  });

  it('requires authentication', async () => {
    const { booking } = await bookingFixture();
    expect((await api().post(`/api/bookings/${booking.id}/cancel`)).status).toBe(401);
  });

  it('returns seats exactly once even under concurrent cancel requests', async () => {
    const { owner, event, booking } = await bookingFixture(4, 10);

    const results = await Promise.all(
      Array.from({ length: 4 }, () => api().post(`/api/bookings/${booking.id}/cancel`).set(owner.auth)),
    );

    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(3);
    expect(await seatsOf(event.id)).toBe(10);
  });
});

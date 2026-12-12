import { api, createUser, daysFromNow, makeEvent, prisma, resetDb } from './helpers';

let auth: { Authorization: string };

beforeEach(async () => {
  await resetDb();
  ({ auth } = await createUser());
  await makeEvent({ code: 'A', name: 'Rock Fest', venue: 'City Stadium', category: 'CONCERT', priceCents: 150000, dateTime: daysFromNow(5) });
  await makeEvent({ code: 'B', name: 'Tech Summit', venue: 'Convention Centre', category: 'CONFERENCE', priceCents: 500000, dateTime: daysFromNow(15) });
  await makeEvent({ code: 'C', name: 'Football Final', venue: 'City Stadium', category: 'SPORTS', priceCents: 80000, dateTime: daysFromNow(25) });
  await makeEvent({ code: 'D', name: 'Hamlet', venue: 'Royal Theatre', category: 'THEATRE', priceCents: 30000, dateTime: daysFromNow(35) });
  await makeEvent({ code: 'E', name: 'Old Rock Show', venue: 'City Stadium', category: 'CONCERT', priceCents: 1000, dateTime: daysFromNow(-3) });
});
afterAll(() => prisma.$disconnect());

const searchCodes = async (query: Record<string, string>) => {
  const res = await api().get('/api/events/search').query(query).set(auth);
  expect(res.status).toBe(200);
  return res.body.map((e: { code: string }) => e.code);
};

describe('GET /api/events/search', () => {
  it('matches part of the name, case-insensitively', async () => {
    expect(await searchCodes({ name: 'rock' })).toEqual(['A']); // past "Old Rock Show" excluded
  });

  it('filters by venue', async () => {
    expect(await searchCodes({ venue: 'stadium' })).toEqual(['A', 'C']);
  });

  it('filters by category (any case)', async () => {
    expect(await searchCodes({ category: 'sports' })).toEqual(['C']);
  });

  it('filters by an inclusive date range', async () => {
    expect(await searchCodes({ dateFrom: daysFromNow(10).toISOString(), dateTo: daysFromNow(30).toISOString() })).toEqual(['B', 'C']);
  });

  it('filters by an inclusive price range (in major units)', async () => {
    expect(await searchCodes({ minPrice: '800', maxPrice: '1500' })).toEqual(['A', 'C']);
  });

  it('supports an open-ended price range', async () => {
    expect(await searchCodes({ maxPrice: '300' })).toEqual(['D']);
  });

  it('combines several filters with AND', async () => {
    expect(await searchCodes({ venue: 'stadium', category: 'concert' })).toEqual(['A']);
  });

  it('returns all upcoming events when no filters are given (empty values are ignored)', async () => {
    expect(await searchCodes({ name: '', venue: '' })).toEqual(['A', 'B', 'C', 'D']);
  });

  it('returns an empty list when nothing matches', async () => {
    expect(await searchCodes({ name: 'nothing-like-this' })).toEqual([]);
  });

  it.each([
    [{ category: 'opera' }, /category/],
    [{ minPrice: 'cheap' }, /minPrice/],
    [{ dateFrom: 'yesterday-ish' }, /dateFrom/],
    [{ minPrice: '100', maxPrice: '50' }, /minPrice must not exceed maxPrice/],
    [{ dateFrom: daysFromNow(10).toISOString(), dateTo: daysFromNow(5).toISOString() }, /dateFrom must be before dateTo/],
  ])('rejects invalid filters %j with 400', async (query, message) => {
    const res = await api().get('/api/events/search').query(query).set(auth);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(message);
  });

  it('requires authentication', async () => {
    const res = await api().get('/api/events/search');
    expect(res.status).toBe(401);
  });
});

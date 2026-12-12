import { api, createUser, prisma, resetDb } from './helpers';

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

describe('POST /api/auth/register', () => {
  const body = { name: 'Asha', email: 'Asha@Example.com', password: 'secret123' };

  it('creates a user and returns a token without exposing the password hash', async () => {
    const res = await api().post('/api/auth/register').send(body);

    expect(res.status).toBe(201);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user).toEqual({ id: expect.any(String), name: 'Asha', email: 'asha@example.com', role: 'USER' });
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
  });

  it('stores a hashed password, never the plain text', async () => {
    await api().post('/api/auth/register').send(body);
    const user = await prisma.user.findUniqueOrThrow({ where: { email: 'asha@example.com' } });
    expect(user.passwordHash).not.toBe('secret123');
  });

  it('always creates a regular USER even if the client asks to be ADMIN', async () => {
    const res = await api().post('/api/auth/register').send({ ...body, role: 'ADMIN' });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('USER');
  });

  it('rejects a duplicate email (case-insensitive) with 409', async () => {
    await api().post('/api/auth/register').send(body);
    const res = await api().post('/api/auth/register').send({ ...body, email: 'ASHA@example.com' });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/already exists/i);
  });

  it.each([
    [{ ...body, email: 'not-an-email' }, /email/i],
    [{ ...body, password: '123' }, /password/i],
    [{ ...body, name: '' }, /name/i],
    [{}, /name|email|password/i],
  ])('rejects invalid input %j with 400', async (payload, message) => {
    const res = await api().post('/api/auth/register').send(payload);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(message);
  });
});

describe('POST /api/auth/login', () => {
  beforeEach(async () => {
    await api().post('/api/auth/register').send({ name: 'Ravi', email: 'ravi@example.com', password: 'secret123' });
  });

  it('returns a token for valid credentials', async () => {
    const res = await api().post('/api/auth/login').send({ email: 'ravi@example.com', password: 'secret123' });
    expect(res.status).toBe(200);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user.email).toBe('ravi@example.com');
  });

  it('returns a token that can access protected endpoints', async () => {
    const login = await api().post('/api/auth/login').send({ email: 'ravi@example.com', password: 'secret123' });
    const res = await api().get('/api/events').set('Authorization', `Bearer ${login.body.token}`);
    expect(res.status).toBe(200);
  });

  it('rejects a wrong password with 401', async () => {
    const res = await api().post('/api/auth/login').send({ email: 'ravi@example.com', password: 'wrong-pass' });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Invalid email or password');
  });

  it('rejects an unknown email with the same 401 message', async () => {
    const res = await api().post('/api/auth/login').send({ email: 'nobody@example.com', password: 'secret123' });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Invalid email or password');
  });

  it('rejects a missing password with 400', async () => {
    const res = await api().post('/api/auth/login').send({ email: 'ravi@example.com' });
    expect(res.status).toBe(400);
  });
});

describe('protected endpoints', () => {
  it('reject requests without a token (401)', async () => {
    const res = await api().get('/api/events');
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Authentication required');
  });

  it('reject an invalid token (401)', async () => {
    const res = await api().get('/api/events').set('Authorization', 'Bearer not.a.real.token');
    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/invalid or expired/i);
  });

  it('reject a non-Bearer authorization header (401)', async () => {
    const { token } = await createUser();
    const res = await api().get('/api/events').set('Authorization', token);
    expect(res.status).toBe(401);
  });
});

describe('general API behaviour', () => {
  it('returns 400 for a malformed JSON body', async () => {
    const res = await api()
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": ');
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/valid JSON/);
  });

  it('returns a JSON 404 for unknown routes', async () => {
    const res = await api().get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/route not found/i);
  });

  it('exposes a public health check', async () => {
    const res = await api().get('/api/health');
    expect(res.status).toBe(200);
  });
});

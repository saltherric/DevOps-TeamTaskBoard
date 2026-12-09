jest.mock('../src/lib/prisma', () => ({
  user: { findUnique: jest.fn(), create: jest.fn() },
  team: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn(), delete: jest.fn() },
  teamMember: { findUnique: jest.fn(), findMany: jest.fn(), create: jest.fn() },
}));

const request = require('supertest');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const prisma = require('../src/lib/prisma');
const app = require('../src/app');
const config = require('../src/config');

const token = (user = { id: 1, email: 'a@x.io', name: 'Alice' }) =>
  jwt.sign({ sub: String(user.id), email: user.email, name: user.name }, config.jwtSecret);
const auth = (t = token()) => ({ Authorization: `Bearer ${t}` });

beforeEach(() => jest.resetAllMocks());

describe('open endpoints', () => {
  test('GET /health', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', service: 'user-service' });
  });

  test('GET /metrics exposes http metrics', async () => {
    await request(app).get('/health');
    const res = await request(app).get('/metrics');
    expect(res.status).toBe(200);
    expect(res.text).toContain('http_requests_total');
    expect(res.text).toContain('http_request_duration_seconds');
  });

  test('echoes X-Request-Id', async () => {
    const res = await request(app).get('/health').set('X-Request-Id', 'abc-123');
    expect(res.headers['x-request-id']).toBe('abc-123');
  });
});

describe('POST /auth/register', () => {
  test('creates a user and returns a token without the hash', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockImplementation(async ({ data }) => ({ id: 1, createdAt: new Date(), ...data }));
    const res = await request(app)
      .post('/auth/register')
      .send({ name: 'Alice', email: 'Alice@X.io', password: 'secret1' });
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ id: 1, name: 'Alice', email: 'alice@x.io' });
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(jwt.verify(res.body.token, config.jwtSecret).sub).toBe('1');
    const saved = prisma.user.create.mock.calls[0][0].data;
    expect(saved.passwordHash).not.toBe('secret1');
    expect(await bcrypt.compare('secret1', saved.passwordHash)).toBe(true);
  });

  test('400 on bad input', async () => {
    const res = await request(app).post('/auth/register').send({ name: 'A', email: 'nope', password: '1' });
    expect(res.status).toBe(400);
  });

  test('409 on duplicate email', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 1 });
    const res = await request(app)
      .post('/auth/register')
      .send({ name: 'A', email: 'a@x.io', password: 'secret1' });
    expect(res.status).toBe(409);
  });
});

describe('POST /auth/login', () => {
  test('returns a JWT for valid credentials', async () => {
    const passwordHash = await bcrypt.hash('secret1', 4);
    prisma.user.findUnique.mockResolvedValue({ id: 2, name: 'Bob', email: 'b@x.io', passwordHash });
    const res = await request(app).post('/auth/login').send({ email: 'b@x.io', password: 'secret1' });
    expect(res.status).toBe(200);
    expect(jwt.verify(res.body.token, config.jwtSecret).sub).toBe('2');
  });

  test('401 for wrong password', async () => {
    const passwordHash = await bcrypt.hash('secret1', 4);
    prisma.user.findUnique.mockResolvedValue({ id: 2, email: 'b@x.io', passwordHash });
    const res = await request(app).post('/auth/login').send({ email: 'b@x.io', password: 'wrong' });
    expect(res.status).toBe(401);
  });
});

describe('GET /users/:id', () => {
  test('401 without token', async () => {
    expect((await request(app).get('/users/1')).status).toBe(401);
  });

  test('401 with invalid token', async () => {
    expect((await request(app).get('/users/1').set(auth('bad.token'))).status).toBe(401);
  });

  test('returns public profile', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 1, name: 'Alice', email: 'a@x.io', passwordHash: 'h' });
    const res = await request(app).get('/users/1').set(auth());
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: 1, name: 'Alice' });
    expect(res.body.passwordHash).toBeUndefined();
  });

  test('404 when missing', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    expect((await request(app).get('/users/9').set(auth())).status).toBe(404);
  });

  test('accepts a service token', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 1, name: 'Alice', email: 'a@x.io' });
    const svc = jwt.sign({ service: 'notification-service' }, config.jwtSecret);
    expect((await request(app).get('/users/1').set(auth(svc))).status).toBe(200);
  });
});

describe('teams', () => {
  test('POST /teams makes the creator lead', async () => {
    prisma.team.create.mockImplementation(async ({ data }) => ({ id: 5, ...data }));
    const res = await request(app).post('/teams').set(auth()).send({ name: 'Core' });
    expect(res.status).toBe(201);
    expect(prisma.team.create.mock.calls[0][0].data).toMatchObject({
      name: 'Core',
      ownerId: 1,
      members: { create: { userId: 1, role: 'lead' } },
    });
  });

  test('POST /teams/:id/members adds a member when requester is lead', async () => {
    prisma.team.findUnique.mockResolvedValue({ id: 5 });
    prisma.teamMember.findUnique
      .mockResolvedValueOnce({ teamId: 5, userId: 1, role: 'lead' })
      .mockResolvedValueOnce(null);
    prisma.user.findUnique.mockResolvedValue({ id: 2 });
    prisma.teamMember.create.mockImplementation(async ({ data }) => data);
    const res = await request(app).post('/teams/5/members').set(auth()).send({ userId: 2 });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ teamId: 5, userId: 2, role: 'member' });
  });

  test('POST /teams/:id/members is 403 for non-leads', async () => {
    prisma.team.findUnique.mockResolvedValue({ id: 5 });
    prisma.teamMember.findUnique.mockResolvedValue({ teamId: 5, userId: 1, role: 'member' });
    const res = await request(app).post('/teams/5/members').set(auth()).send({ userId: 2 });
    expect(res.status).toBe(403);
  });

  test('GET /teams/:id/members/:userId returns membership', async () => {
    prisma.teamMember.findUnique.mockResolvedValue({ teamId: 5, userId: 2, role: 'member' });
    const res = await request(app).get('/teams/5/members/2').set(auth());
    expect(res.status).toBe(200);
    expect(res.body.role).toBe('member');
  });

  test('GET /teams/:id/members/:userId is 404 for non-members', async () => {
    prisma.teamMember.findUnique.mockResolvedValue(null);
    expect((await request(app).get('/teams/5/members/3').set(auth())).status).toBe(404);
  });

  test('400 on non-numeric id', async () => {
    expect((await request(app).get('/teams/abc/members/2').set(auth())).status).toBe(400);
  });

  test('POST /teams/:id/members adds a member by email', async () => {
    prisma.team.findUnique.mockResolvedValue({ id: 5 });
    prisma.teamMember.findUnique
      .mockResolvedValueOnce({ teamId: 5, userId: 1, role: 'lead' })
      .mockResolvedValueOnce(null);
    prisma.user.findUnique.mockResolvedValue({ id: 2, email: 'b@x.io' });
    prisma.teamMember.create.mockImplementation(async ({ data }) => data);
    const res = await request(app).post('/teams/5/members').set(auth()).send({ email: ' B@X.io ' });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ teamId: 5, userId: 2, role: 'member' });
    expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { email: 'b@x.io' } });
  });

  test('POST /teams/:id/members is 404 for an unknown email', async () => {
    prisma.team.findUnique.mockResolvedValue({ id: 5 });
    prisma.teamMember.findUnique.mockResolvedValueOnce({ teamId: 5, userId: 1, role: 'lead' });
    prisma.user.findUnique.mockResolvedValue(null);
    const res = await request(app).post('/teams/5/members').set(auth()).send({ email: 'nobody@x.io' });
    expect(res.status).toBe(404);
    expect(prisma.teamMember.create).not.toHaveBeenCalled();
  });

  test('POST /teams/:id/members is 400 without userId or email', async () => {
    const res = await request(app).post('/teams/5/members').set(auth()).send({});
    expect(res.status).toBe(400);
  });

  test('GET /teams lists the teams of the caller with their role', async () => {
    const createdAt = new Date('2026-12-01T00:00:00Z');
    prisma.teamMember.findMany.mockResolvedValue([
      { teamId: 7, userId: 1, role: 'member', team: { id: 7, name: 'Ops', ownerId: 3, createdAt } },
      { teamId: 5, userId: 1, role: 'lead', team: { id: 5, name: 'Core', ownerId: 1, createdAt } },
    ]);
    const res = await request(app).get('/teams').set(auth());
    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      { id: 7, name: 'Ops', ownerId: 3, createdAt: createdAt.toISOString(), role: 'member' },
      { id: 5, name: 'Core', ownerId: 1, createdAt: createdAt.toISOString(), role: 'lead' },
    ]);
    expect(prisma.teamMember.findMany.mock.calls[0][0].where).toEqual({ userId: 1 });
  });

  test('GET /teams requires a JWT', async () => {
    expect((await request(app).get('/teams')).status).toBe(401);
  });

  test('GET /teams/:id/members lists members without password hashes', async () => {
    prisma.team.findUnique.mockResolvedValue({ id: 5 });
    prisma.teamMember.findUnique.mockResolvedValue({ teamId: 5, userId: 1, role: 'lead' });
    prisma.teamMember.findMany.mockResolvedValue([
      { teamId: 5, userId: 1, role: 'lead', user: { id: 1, name: 'Alice', email: 'a@x.io', passwordHash: 'h' } },
      { teamId: 5, userId: 2, role: 'member', user: { id: 2, name: 'Bob', email: 'b@x.io', passwordHash: 'h' } },
    ]);
    const res = await request(app).get('/teams/5/members').set(auth());
    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      { userId: 1, name: 'Alice', email: 'a@x.io', role: 'lead' },
      { userId: 2, name: 'Bob', email: 'b@x.io', role: 'member' },
    ]);
  });

  test('GET /teams/:id/members is 403 for non-members', async () => {
    prisma.team.findUnique.mockResolvedValue({ id: 5 });
    prisma.teamMember.findUnique.mockResolvedValue(null);
    expect((await request(app).get('/teams/5/members').set(auth())).status).toBe(403);
    expect(prisma.teamMember.findMany).not.toHaveBeenCalled();
  });

  test('GET /teams/:id/members is 404 for an unknown team', async () => {
    prisma.team.findUnique.mockResolvedValue(null);
    expect((await request(app).get('/teams/99/members').set(auth())).status).toBe(404);
  });

  test('PATCH /teams/:id renames the team for a lead', async () => {
    prisma.team.findUnique.mockResolvedValue({ id: 5, name: 'Core' });
    prisma.teamMember.findUnique.mockResolvedValue({ teamId: 5, userId: 1, role: 'lead' });
    prisma.team.update.mockImplementation(async ({ where, data }) => ({ id: where.id, ...data }));
    const res = await request(app).patch('/teams/5').set(auth()).send({ name: '  Platform  ' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: 5, name: 'Platform' });
  });

  test('PATCH /teams/:id is 403 for a plain member', async () => {
    prisma.team.findUnique.mockResolvedValue({ id: 5 });
    prisma.teamMember.findUnique.mockResolvedValue({ teamId: 5, userId: 1, role: 'member' });
    expect((await request(app).patch('/teams/5').set(auth()).send({ name: 'X' })).status).toBe(403);
    expect(prisma.team.update).not.toHaveBeenCalled();
  });

  test('PATCH /teams/:id is 400 with an empty name', async () => {
    expect((await request(app).patch('/teams/5').set(auth()).send({ name: ' ' })).status).toBe(400);
  });

  test('DELETE /teams/:id deletes the team for a lead', async () => {
    prisma.team.findUnique.mockResolvedValue({ id: 5 });
    prisma.teamMember.findUnique.mockResolvedValue({ teamId: 5, userId: 1, role: 'lead' });
    prisma.team.delete.mockResolvedValue({ id: 5 });
    expect((await request(app).delete('/teams/5').set(auth())).status).toBe(204);
    expect(prisma.team.delete).toHaveBeenCalledWith({ where: { id: 5 } });
  });

  test('DELETE /teams/:id is 404 for an unknown team', async () => {
    prisma.team.findUnique.mockResolvedValue(null);
    expect((await request(app).delete('/teams/99').set(auth())).status).toBe(404);
  });
});

jest.mock('axios');
jest.mock('../src/lib/prisma', () => ({
  task: { findUnique: jest.fn(), findMany: jest.fn(), create: jest.fn(), update: jest.fn(), delete: jest.fn() },
}));

const request = require('supertest');
const jwt = require('jsonwebtoken');
const axios = require('axios');
const prisma = require('../src/lib/prisma');
const logger = require('../src/lib/logger');
const app = require('../src/app');
const config = require('../src/config');

const token = jwt.sign({ sub: '1', email: 'a@x.io', name: 'Alice' }, config.jwtSecret);
const auth = { Authorization: `Bearer ${token}` };
const task = { id: 7, teamId: 5, title: 'Write report', assigneeId: null, status: 'todo' };

const member = (teamId, userId) => ({ data: { teamId, userId, role: 'member' } });
const notFound = () => Object.assign(new Error('404'), { response: { status: 404 } });
const connRefused = () => Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED', config: {} });

// Membership: users 1 and 2 are in team 5; everyone else is not.
function membersOfTeam5() {
  axios.get.mockImplementation(async (url) => {
    const m = url.match(/teams\/(\d+)\/members\/(\d+)$/);
    if (m && m[1] === '5' && ['1', '2'].includes(m[2])) return member(5, Number(m[2]));
    throw notFound();
  });
}

beforeEach(() => {
  jest.resetAllMocks();
  prisma.task.update.mockImplementation(async ({ where, data }) => ({ ...task, id: where.id, ...data }));
});

test('GET /health', async () => {
  const res = await request(app).get('/health');
  expect(res.body).toEqual({ status: 'ok', service: 'task-service' });
});

test('401 without token', async () => {
  expect((await request(app).get('/tasks?teamId=5')).status).toBe(401);
});

describe('POST /tasks', () => {
  test('creates a task for a team member', async () => {
    membersOfTeam5();
    prisma.task.create.mockImplementation(async ({ data }) => ({ id: 7, ...data }));
    const res = await request(app).post('/tasks').set(auth).send({ teamId: 5, title: 'Write report' });
    expect(res.status).toBe(201);
    expect(prisma.task.create.mock.calls[0][0].data).toMatchObject({ teamId: 5, title: 'Write report', createdBy: 1 });
  });

  test('forwards Authorization and X-Request-Id to user-service', async () => {
    membersOfTeam5();
    prisma.task.create.mockResolvedValue(task);
    await request(app).post('/tasks').set(auth).set('X-Request-Id', 'req-42').send({ teamId: 5, title: 'x' });
    const { headers } = axios.get.mock.calls[0][1];
    expect(headers).toEqual({ 'X-Request-Id': 'req-42', Authorization: `Bearer ${token}` });
  });

  test('403 when creator is not a team member', async () => {
    membersOfTeam5();
    const res = await request(app).post('/tasks').set(auth).send({ teamId: 9, title: 'x' });
    expect(res.status).toBe(403);
    expect(prisma.task.create).not.toHaveBeenCalled();
  });

  test('400 on missing title', async () => {
    expect((await request(app).post('/tasks').set(auth).send({ teamId: 5 })).status).toBe(400);
  });

  test('with assigneeId it assigns and notifies', async () => {
    membersOfTeam5();
    prisma.task.create.mockResolvedValue(task);
    axios.post.mockResolvedValue({ data: { id: 1 } });
    const res = await request(app).post('/tasks').set(auth).send({ teamId: 5, title: 'x', assigneeId: 2 });
    expect(res.status).toBe(201);
    expect(res.body.assigneeId).toBe(2);
    expect(axios.post).toHaveBeenCalledTimes(1);
  });
});

describe('GET /tasks', () => {
  test('lists tasks filtered by status', async () => {
    membersOfTeam5();
    prisma.task.findMany.mockResolvedValue([task]);
    const res = await request(app).get('/tasks?teamId=5&status=todo').set(auth);
    expect(res.status).toBe(200);
    expect(prisma.task.findMany.mock.calls[0][0].where).toEqual({ teamId: 5, status: 'todo' });
  });

  test('400 on bad status', async () => {
    expect((await request(app).get('/tasks?teamId=5&status=nope').set(auth)).status).toBe(400);
  });

  test('GET /tasks/:id returns 404 when missing', async () => {
    prisma.task.findUnique.mockResolvedValue(null);
    expect((await request(app).get('/tasks/99').set(auth)).status).toBe(404);
  });
});

describe('GET /tasks/due-soon', () => {
  test('is routed before /:id and queries unfinished tasks in the window', async () => {
    prisma.task.findMany.mockResolvedValue([]);
    const res = await request(app).get('/tasks/due-soon?hours=2').set(auth);
    expect(res.status).toBe(200);
    expect(prisma.task.findUnique).not.toHaveBeenCalled();
    const { where } = prisma.task.findMany.mock.calls[0][0];
    expect(where.status).toEqual({ not: 'done' });
    const windowMs = where.dueDate.lte - where.dueDate.gte;
    expect(windowMs).toBe(2 * 3600 * 1000);
  });

  test('accepts a service token', async () => {
    prisma.task.findMany.mockResolvedValue([]);
    const svc = jwt.sign({ service: 'notification-service' }, config.jwtSecret);
    expect((await request(app).get('/tasks/due-soon').set('Authorization', `Bearer ${svc}`)).status).toBe(200);
  });
});

describe('PATCH /tasks/:id/assign', () => {
  test('checks membership, saves, and posts an assigned notification', async () => {
    membersOfTeam5();
    prisma.task.findUnique.mockResolvedValue(task);
    axios.post.mockResolvedValue({ data: { id: 1 } });
    const res = await request(app).patch('/tasks/7/assign').set(auth).send({ assigneeId: 2 });
    expect(res.status).toBe(200);
    expect(res.body.assigneeId).toBe(2);
    const [url, body] = axios.post.mock.calls[0];
    expect(url).toBe(`${config.notificationServiceUrl}/notifications`);
    expect(body).toMatchObject({ userId: 2, taskId: 7, type: 'assigned' });
  });

  test('403 when assignee is not a member', async () => {
    membersOfTeam5();
    prisma.task.findUnique.mockResolvedValue(task);
    const res = await request(app).patch('/tasks/7/assign').set(auth).send({ assigneeId: 3 });
    expect(res.status).toBe(403);
    expect(prisma.task.update).not.toHaveBeenCalled();
  });

  test('503 and an error log naming user-service when it is down', async () => {
    prisma.task.findUnique.mockResolvedValue(task);
    axios.get.mockRejectedValue(connRefused());
    const errorSpy = jest.spyOn(logger, 'child').mockReturnValue({ info: jest.fn(), warn: jest.fn(), error: jest.fn() });
    const res = await request(app).patch('/tasks/7/assign').set(auth).send({ assigneeId: 2 });
    expect(res.status).toBe(503);
    expect(res.body.error).toBe('user-service unavailable');
    const childLog = errorSpy.mock.results[0].value;
    expect(childLog.error).toHaveBeenCalledWith('dependency failed', expect.objectContaining({ target: 'user-service' }));
    expect(childLog.error).toHaveBeenCalledTimes(1);
    errorSpy.mockRestore();
  });

  test('503 and rollback when notification-service is down', async () => {
    membersOfTeam5();
    prisma.task.findUnique.mockResolvedValue(task);
    axios.post.mockRejectedValue(connRefused());
    const res = await request(app).patch('/tasks/7/assign').set(auth).send({ assigneeId: 2 });
    expect(res.status).toBe(503);
    expect(res.body.error).toBe('notification-service unavailable');
    expect(prisma.task.update).toHaveBeenLastCalledWith({ where: { id: 7 }, data: { assigneeId: null } });
  });
});

describe('PATCH /tasks/:id/status and DELETE', () => {
  test('updates status', async () => {
    membersOfTeam5();
    prisma.task.findUnique.mockResolvedValue(task);
    const res = await request(app).patch('/tasks/7/status').set(auth).send({ status: 'done' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('done');
  });

  test('400 on invalid status', async () => {
    expect((await request(app).patch('/tasks/7/status').set(auth).send({ status: 'later' })).status).toBe(400);
  });

  test('deletes a task', async () => {
    membersOfTeam5();
    prisma.task.findUnique.mockResolvedValue(task);
    prisma.task.delete.mockResolvedValue(task);
    expect((await request(app).delete('/tasks/7').set(auth)).status).toBe(204);
  });
});

describe('PATCH /tasks/:id', () => {
  test('updates title, description and due date', async () => {
    membersOfTeam5();
    prisma.task.findUnique.mockResolvedValue(task);
    const res = await request(app)
      .patch('/tasks/7')
      .set(auth)
      .send({ title: ' Final report ', description: '', dueDate: '2026-12-20T10:00:00.000Z' });
    expect(res.status).toBe(200);
    expect(prisma.task.update).toHaveBeenCalledWith({
      where: { id: 7 },
      data: { title: 'Final report', description: null, dueDate: new Date('2026-12-20T10:00:00.000Z') },
    });
    expect(res.body.title).toBe('Final report');
  });

  test('400 on an empty title', async () => {
    expect((await request(app).patch('/tasks/7').set(auth).send({ title: '  ' })).status).toBe(400);
  });

  test('400 when nothing is sent', async () => {
    expect((await request(app).patch('/tasks/7').set(auth).send({})).status).toBe(400);
  });

  test('403 for someone outside the team', async () => {
    membersOfTeam5();
    prisma.task.findUnique.mockResolvedValue({ ...task, teamId: 6 });
    expect((await request(app).patch('/tasks/7').set(auth).send({ title: 'New' })).status).toBe(403);
    expect(prisma.task.update).not.toHaveBeenCalled();
  });
});

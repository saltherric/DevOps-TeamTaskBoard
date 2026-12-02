jest.mock('axios');
jest.mock('../src/lib/prisma', () => ({
  notification: { create: jest.fn(), findMany: jest.fn(), findFirst: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
}));

const request = require('supertest');
const jwt = require('jsonwebtoken');
const axios = require('axios');
const prisma = require('../src/lib/prisma');
const app = require('../src/app');
const config = require('../src/config');
const { register } = require('../src/lib/metrics');

const tokenFor = (id) => jwt.sign({ sub: String(id), email: `u${id}@x.io`, name: `U${id}` }, config.jwtSecret);
const auth = (id = 2) => ({ Authorization: `Bearer ${tokenFor(id)}` });
const connRefused = () => Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED', config: {} });

const dueTasks = [
  { id: 7, title: 'Write report', assigneeId: 2, dueDate: '2026-12-02T10:00:00.000Z' },
  { id: 8, title: 'Slides', assigneeId: 3, dueDate: '2026-12-02T11:00:00.000Z' },
];

async function remindersSent() {
  const metric = await register.getSingleMetricAsString('reminders_sent_total');
  return Number(metric.trim().split('\n').pop().split(' ').pop());
}

beforeEach(() => {
  jest.resetAllMocks();
  prisma.notification.create.mockImplementation(async ({ data }) => ({ id: 1, isRead: false, ...data }));
});

test('GET /health', async () => {
  expect((await request(app).get('/health')).body).toEqual({ status: 'ok', service: 'notification-service' });
});

test('GET /metrics includes reminders_sent_total', async () => {
  expect((await request(app).get('/metrics')).text).toContain('reminders_sent_total');
});

describe('POST /notifications', () => {
  test('creates an assigned notification', async () => {
    const res = await request(app)
      .post('/notifications')
      .set(auth(1))
      .send({ userId: 2, taskId: 7, type: 'assigned', message: 'You were assigned' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ userId: 2, taskId: 7, type: 'assigned', isRead: false });
  });

  test('401 without token', async () => {
    expect((await request(app).post('/notifications').send({})).status).toBe(401);
  });

  test('400 on bad type', async () => {
    const res = await request(app)
      .post('/notifications')
      .set(auth(1))
      .send({ userId: 2, taskId: 7, type: 'spam', message: 'x' });
    expect(res.status).toBe(400);
  });
});

describe('reading notifications', () => {
  test('GET /users/:id/notifications returns own notifications', async () => {
    prisma.notification.findMany.mockResolvedValue([{ id: 1, userId: 2 }]);
    const res = await request(app).get('/users/2/notifications').set(auth(2));
    expect(res.status).toBe(200);
    expect(prisma.notification.findMany.mock.calls[0][0].where).toEqual({ userId: 2 });
  });

  test('403 for someone else\'s notifications', async () => {
    expect((await request(app).get('/users/2/notifications').set(auth(1))).status).toBe(403);
  });

  test('PATCH /notifications/:id/read marks as read', async () => {
    prisma.notification.findUnique.mockResolvedValue({ id: 4, userId: 2, isRead: false });
    prisma.notification.update.mockResolvedValue({ id: 4, userId: 2, isRead: true });
    const res = await request(app).patch('/notifications/4/read').set(auth(2));
    expect(res.status).toBe(200);
    expect(res.body.isRead).toBe(true);
  });

  test('PATCH /notifications/:id/read is 404 when missing', async () => {
    prisma.notification.findUnique.mockResolvedValue(null);
    expect((await request(app).patch('/notifications/4/read').set(auth(2))).status).toBe(404);
  });
});

describe('reminder job', () => {
  function mockServices() {
    axios.get.mockImplementation(async (url) => {
      if (url.endsWith('/tasks/due-soon')) return { data: dueTasks };
      const m = url.match(/users\/(\d+)$/);
      if (m) return { data: { id: Number(m[1]), name: m[1] === '2' ? 'Bob' : 'Cara' } };
      throw new Error(`unexpected ${url}`);
    });
  }

  test('creates one reminder per due task and counts them', async () => {
    mockServices();
    prisma.notification.findFirst.mockResolvedValue(null);
    const before = await remindersSent();
    const res = await request(app).post('/jobs/reminders/run').set(auth(1));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ checked: 2, sent: 2, skipped: 0 });
    const data = prisma.notification.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ userId: 2, taskId: 7, type: 'reminder' });
    expect(data.message).toContain('Bob');
    expect(await remindersSent()).toBe(before + 2);
  });

  test('skips tasks that already have a reminder (dedupe)', async () => {
    mockServices();
    prisma.notification.findFirst.mockImplementation(async ({ where }) => (where.taskId === 7 ? { id: 9 } : null));
    const res = await request(app).post('/jobs/reminders/run').set(auth(1));
    expect(res.body).toEqual({ checked: 2, sent: 1, skipped: 1 });
    expect(prisma.notification.create).toHaveBeenCalledTimes(1);
    expect(prisma.notification.create.mock.calls[0][0].data.taskId).toBe(8);
  });

  test('calls other services with a service token and the request id', async () => {
    mockServices();
    prisma.notification.findFirst.mockResolvedValue({ id: 9 });
    await request(app).post('/jobs/reminders/run').set(auth(1)).set('X-Request-Id', 'job-1');
    const [url, opts] = axios.get.mock.calls[0];
    expect(url).toBe(`${config.taskServiceUrl}/tasks/due-soon`);
    expect(opts.params).toEqual({ hours: 24 });
    expect(opts.headers['X-Request-Id']).toBe('job-1');
    const svc = jwt.verify(opts.headers.Authorization.split(' ')[1], config.jwtSecret);
    expect(svc.service).toBe('notification-service');
  });

  test('503 when task-service is down', async () => {
    axios.get.mockRejectedValue(connRefused());
    const res = await request(app).post('/jobs/reminders/run').set(auth(1));
    expect(res.status).toBe(503);
    expect(res.body.error).toBe('task-service unavailable');
  });
});

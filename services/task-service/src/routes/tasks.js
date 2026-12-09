const express = require('express');
const prisma = require('../lib/prisma');
const { getMembership, createNotification } = require('../lib/clients');
const { HttpError, asyncHandler, parseId } = require('../lib/errors');

const router = express.Router();
const STATUSES = ['todo', 'doing', 'done'];

function currentUserId(req) {
  if (!req.user || !req.user.id) throw new HttpError(403, 'user token required');
  return req.user.id;
}

async function requireMember(req, teamId, userId, message = 'not a member of this team') {
  const membership = await getMembership(req, teamId, userId);
  if (!membership) throw new HttpError(403, message);
  return membership;
}

function parseDueDate(value) {
  if (value === undefined || value === null) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new HttpError(400, 'dueDate must be an ISO date');
  return date;
}

async function loadTask(id) {
  const task = await prisma.task.findUnique({ where: { id } });
  if (!task) throw new HttpError(404, 'task not found');
  return task;
}

// Saves the assignee, then notifies them. If the notification call fails, the assignment is rolled back.
async function assignAndNotify(req, task, assigneeId) {
  const updated = await prisma.task.update({ where: { id: task.id }, data: { assigneeId } });
  try {
    await createNotification(req, {
      userId: assigneeId,
      taskId: task.id,
      type: 'assigned',
      message: `You were assigned to "${task.title}"`,
    });
  } catch (err) {
    await prisma.task.update({ where: { id: task.id }, data: { assigneeId: task.assigneeId } });
    throw err;
  }
  req.log.info('task assigned', { taskId: task.id, assigneeId });
  return updated;
}

// Unfinished tasks due within the next N hours. Used by notification-service. Defined before /:id.
router.get(
  '/due-soon',
  asyncHandler(async (req, res) => {
    const hours = req.query.hours === undefined ? 24 : Number(req.query.hours);
    if (!Number.isFinite(hours) || hours <= 0 || hours > 24 * 30) {
      throw new HttpError(400, 'hours must be a positive number');
    }
    const now = new Date();
    const until = new Date(now.getTime() + hours * 3600 * 1000);
    const tasks = await prisma.task.findMany({
      where: { status: { not: 'done' }, assigneeId: { not: null }, dueDate: { gte: now, lte: until } },
      orderBy: { dueDate: 'asc' },
    });
    res.json(tasks);
  }),
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const userId = currentUserId(req);
    const { teamId, title, description, assigneeId, dueDate } = req.body || {};
    const team = parseId(teamId, 'teamId');
    if (typeof title !== 'string' || !title.trim()) throw new HttpError(400, 'title is required');
    if (description !== undefined && description !== null && typeof description !== 'string') {
      throw new HttpError(400, 'description must be a string');
    }
    const assignee = assigneeId === undefined || assigneeId === null ? null : parseId(assigneeId, 'assigneeId');
    const due = parseDueDate(dueDate);

    await requireMember(req, team, userId);
    if (assignee) await requireMember(req, team, assignee, 'assignee is not a member of this team');

    let task = await prisma.task.create({
      data: { teamId: team, title: title.trim(), description: description || null, dueDate: due, createdBy: userId },
    });
    req.log.info('task created', { taskId: task.id, teamId: team });
    if (assignee) task = await assignAndNotify(req, task, assignee);
    res.status(201).json(task);
  }),
);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const userId = currentUserId(req);
    const teamId = parseId(req.query.teamId, 'teamId');
    const { status } = req.query;
    if (status !== undefined && !STATUSES.includes(status)) {
      throw new HttpError(400, `status must be one of ${STATUSES.join(', ')}`);
    }
    await requireMember(req, teamId, userId);
    const tasks = await prisma.task.findMany({
      where: { teamId, ...(status ? { status } : {}) },
      orderBy: { createdAt: 'asc' },
    });
    res.json(tasks);
  }),
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = currentUserId(req);
    const task = await loadTask(parseId(req.params.id));
    await requireMember(req, task.teamId, userId);
    res.json(task);
  }),
);

// Edit title, description and/or due date. Fields left out stay as they are; null clears description or due date.
router.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = currentUserId(req);
    const id = parseId(req.params.id);
    const { title, description, dueDate } = req.body || {};
    const data = {};
    if (title !== undefined) {
      if (typeof title !== 'string' || !title.trim()) throw new HttpError(400, 'title cannot be empty');
      data.title = title.trim();
    }
    if (description !== undefined) {
      if (description !== null && typeof description !== 'string') {
        throw new HttpError(400, 'description must be a string');
      }
      data.description = description ? description.trim() || null : null;
    }
    if (dueDate !== undefined) data.dueDate = parseDueDate(dueDate);
    if (!Object.keys(data).length) throw new HttpError(400, 'nothing to update');

    const task = await loadTask(id);
    await requireMember(req, task.teamId, userId);
    const updated = await prisma.task.update({ where: { id }, data });
    req.log.info('task updated', { taskId: id, fields: Object.keys(data) });
    res.json(updated);
  }),
);

router.patch(
  '/:id/assign',
  asyncHandler(async (req, res) => {
    const userId = currentUserId(req);
    const id = parseId(req.params.id);
    const assigneeId = parseId((req.body || {}).assigneeId, 'assigneeId');
    const task = await loadTask(id);
    await requireMember(req, task.teamId, userId);
    await requireMember(req, task.teamId, assigneeId, 'assignee is not a member of this team');
    res.json(await assignAndNotify(req, task, assigneeId));
  }),
);

router.patch(
  '/:id/status',
  asyncHandler(async (req, res) => {
    const userId = currentUserId(req);
    const id = parseId(req.params.id);
    const { status } = req.body || {};
    if (!STATUSES.includes(status)) throw new HttpError(400, `status must be one of ${STATUSES.join(', ')}`);
    const task = await loadTask(id);
    await requireMember(req, task.teamId, userId);
    const updated = await prisma.task.update({ where: { id }, data: { status } });
    req.log.info('task status changed', { taskId: id, from: task.status, to: status });
    res.json(updated);
  }),
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = currentUserId(req);
    const id = parseId(req.params.id);
    const task = await loadTask(id);
    await requireMember(req, task.teamId, userId);
    await prisma.task.delete({ where: { id } });
    req.log.info('task deleted', { taskId: id });
    res.status(204).end();
  }),
);

module.exports = router;

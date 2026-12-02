const express = require('express');
const prisma = require('../lib/prisma');
const { HttpError, asyncHandler, parseId } = require('../lib/errors');
const { runReminders } = require('../jobs/reminders');

const router = express.Router();
const TYPES = ['assigned', 'reminder', 'status'];

// A user may only touch their own notifications; service tokens may act for anyone.
function assertSelfOrService(req, userId) {
  if (req.user.service) return;
  if (req.user.id !== userId) throw new HttpError(403, 'cannot access another user\'s notifications');
}

// Called by task-service after an assign.
router.post(
  '/notifications',
  asyncHandler(async (req, res) => {
    const { userId, taskId, type, message } = req.body || {};
    const data = {
      userId: parseId(userId, 'userId'),
      taskId: parseId(taskId, 'taskId'),
      type,
      message,
    };
    if (!TYPES.includes(type)) throw new HttpError(400, `type must be one of ${TYPES.join(', ')}`);
    if (typeof message !== 'string' || !message.trim()) throw new HttpError(400, 'message is required');
    const notification = await prisma.notification.create({ data });
    req.log.info('notification created', { notificationId: notification.id, userId: data.userId, type });
    res.status(201).json(notification);
  }),
);

router.get(
  '/users/:id/notifications',
  asyncHandler(async (req, res) => {
    const userId = parseId(req.params.id);
    assertSelfOrService(req, userId);
    const where = { userId };
    if (req.query.unread === 'true') where.isRead = false;
    const notifications = await prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' } });
    res.json(notifications);
  }),
);

router.patch(
  '/notifications/:id/read',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const notification = await prisma.notification.findUnique({ where: { id } });
    if (!notification) throw new HttpError(404, 'notification not found');
    assertSelfOrService(req, notification.userId);
    const updated = await prisma.notification.update({ where: { id }, data: { isRead: true } });
    res.json(updated);
  }),
);

// Run the reminder job now (for the demo). Same code path as the hourly cron.
router.post(
  '/jobs/reminders/run',
  asyncHandler(async (req, res) => {
    const result = await runReminders({ requestId: req.requestId, log: req.log });
    res.json(result);
  }),
);

module.exports = router;

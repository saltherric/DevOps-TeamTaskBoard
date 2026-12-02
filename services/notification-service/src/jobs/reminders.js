const prisma = require('../lib/prisma');
const config = require('../config');
const { getDueSoonTasks, getUser } = require('../lib/clients');
const { remindersSentTotal } = require('../lib/metrics');

let running = false;

// One reminder per due-soon task, skipping tasks that already have one.
// Returns { checked, sent, skipped }. Throws a 503 HttpError if task-service or user-service is down.
async function runReminders(ctx) {
  if (running) {
    ctx.log.warn('reminder job already running, skipped');
    return { checked: 0, sent: 0, skipped: 0, alreadyRunning: true };
  }
  running = true;
  try {
    const tasks = await getDueSoonTasks(ctx, config.reminderWindowHours);
    let sent = 0;
    let skipped = 0;
    for (const task of tasks) {
      const existing = await prisma.notification.findFirst({ where: { taskId: task.id, type: 'reminder' } });
      if (existing) {
        skipped += 1;
        continue;
      }
      const user = await getUser(ctx, task.assigneeId);
      const name = user ? user.name : `user ${task.assigneeId}`;
      await prisma.notification.create({
        data: {
          userId: task.assigneeId,
          taskId: task.id,
          type: 'reminder',
          message: `Hi ${name}, "${task.title}" is due at ${new Date(task.dueDate).toISOString()}`,
        },
      });
      remindersSentTotal.inc();
      sent += 1;
    }
    const result = { checked: tasks.length, sent, skipped };
    ctx.log.info('reminder job finished', result);
    return result;
  } finally {
    running = false;
  }
}

module.exports = { runReminders };

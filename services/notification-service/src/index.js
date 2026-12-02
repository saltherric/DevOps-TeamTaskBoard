const cron = require('node-cron');
const { v4: uuidv4 } = require('uuid');
const app = require('./app');
const config = require('./config');
const logger = require('./lib/logger');
const prisma = require('./lib/prisma');
const { runReminders } = require('./jobs/reminders');

const server = app.listen(config.port, () => {
  logger.info(`${config.serviceName} listening`, { port: config.port });
});

// Hourly reminder job (default "0 * * * *"). Each run gets its own request id for tracing.
const job = cron.schedule(config.reminderCron, async () => {
  const requestId = uuidv4();
  const log = logger.child({ requestId });
  try {
    await runReminders({ requestId, log });
  } catch (err) {
    log.error('reminder job failed', { error: err.message });
  }
});
logger.info('reminder job scheduled', { cron: config.reminderCron });

function shutdown(signal) {
  logger.info('shutting down', { signal });
  job.stop();
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

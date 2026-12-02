const nodeEnv = process.env.NODE_ENV || 'development';

module.exports = {
  serviceName: 'notification-service',
  nodeEnv,
  port: Number(process.env.PORT || 3003),
  logLevel: process.env.LOG_LEVEL || 'info',
  jwtSecret: process.env.JWT_SECRET || (nodeEnv === 'production' ? undefined : 'dev-secret'),
  userServiceUrl: process.env.USER_SERVICE_URL || 'http://localhost:3001',
  taskServiceUrl: process.env.TASK_SERVICE_URL || 'http://localhost:3002',
  httpTimeoutMs: Number(process.env.HTTP_TIMEOUT_MS || 3000),
  reminderCron: process.env.REMINDER_CRON || '0 * * * *',
  reminderWindowHours: Number(process.env.REMINDER_WINDOW_HOURS || 24),
};

if (!module.exports.jwtSecret) {
  throw new Error('JWT_SECRET must be set in production');
}

const nodeEnv = process.env.NODE_ENV || 'development';

module.exports = {
  serviceName: 'task-service',
  nodeEnv,
  port: Number(process.env.PORT || 3002),
  logLevel: process.env.LOG_LEVEL || 'info',
  jwtSecret: process.env.JWT_SECRET || (nodeEnv === 'production' ? undefined : 'dev-secret'),
  userServiceUrl: process.env.USER_SERVICE_URL || 'http://localhost:3001',
  notificationServiceUrl: process.env.NOTIFICATION_SERVICE_URL || 'http://localhost:3003',
  httpTimeoutMs: Number(process.env.HTTP_TIMEOUT_MS || 3000),
};

if (!module.exports.jwtSecret) {
  throw new Error('JWT_SECRET must be set in production');
}

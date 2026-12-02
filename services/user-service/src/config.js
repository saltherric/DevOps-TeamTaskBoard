const nodeEnv = process.env.NODE_ENV || 'development';

module.exports = {
  serviceName: 'user-service',
  nodeEnv,
  port: Number(process.env.PORT || 3001),
  logLevel: process.env.LOG_LEVEL || 'info',
  jwtSecret: process.env.JWT_SECRET || (nodeEnv === 'production' ? undefined : 'dev-secret'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS || 10),
};

if (!module.exports.jwtSecret) {
  throw new Error('JWT_SECRET must be set in production');
}

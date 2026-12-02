const winston = require('winston');
const config = require('../config');

// JSON logs with fixed fields: service, level, requestId, message.
const logger = winston.createLogger({
  level: config.logLevel,
  defaultMeta: { service: config.serviceName },
  format: winston.format.combine(winston.format.timestamp(), winston.format.json()),
  transports: [new winston.transports.Console({ silent: config.nodeEnv === 'test' })],
});

module.exports = logger;

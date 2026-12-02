const { v4: uuidv4 } = require('uuid');
const logger = require('../lib/logger');

// Reuses the caller's X-Request-Id or creates one, and gives each request a child logger carrying it.
function requestId(req, res, next) {
  const id = req.get('X-Request-Id') || uuidv4();
  req.requestId = id;
  req.log = logger.child({ requestId: id });
  res.set('X-Request-Id', id);
  const start = Date.now();
  res.on('finish', () => {
    req.log.info('request completed', {
      method: req.method,
      path: req.originalUrl,
      status: res.statusCode,
      durationMs: Date.now() - start,
    });
  });
  next();
}

module.exports = requestId;

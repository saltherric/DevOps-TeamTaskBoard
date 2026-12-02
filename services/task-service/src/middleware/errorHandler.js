const logger = require('../lib/logger');

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const log = req.log || logger;
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'invalid JSON body' });
  }
  const status = err.status || 500;
  if (err.logged) {
    // dependency failures were already logged once with the target service
  } else if (status >= 500) {
    log.error(err.message || 'internal error', { status, stack: err.stack, ...(err.details || {}) });
  } else {
    log.warn(err.message, { status });
  }
  return res.status(status).json({ error: status >= 500 && !err.status ? 'internal error' : err.message });
}

function notFound(req, res) {
  res.status(404).json({ error: 'route not found' });
}

module.exports = { errorHandler, notFound };

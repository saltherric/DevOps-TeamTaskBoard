const client = require('prom-client');
const config = require('../config');

const register = new client.Registry();
register.setDefaultLabels({ service: config.serviceName });
client.collectDefaultMetrics({ register });

const httpRequestsTotal = new client.Counter({
  name: 'http_requests_total',
  help: 'Total HTTP requests',
  labelNames: ['method', 'route', 'status'],
  registers: [register],
});

const httpRequestDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [register],
});

// Records every request. Uses the matched route pattern (e.g. /users/:id) so labels stay low-cardinality.
function metricsMiddleware(req, res, next) {
  const end = httpRequestDuration.startTimer();
  res.on('finish', () => {
    const route = req.route ? `${req.baseUrl}${req.route.path}`.replace(/(.)\/$/, '$1') : 'unmatched';
    const labels = { method: req.method, route, status: String(res.statusCode) };
    httpRequestsTotal.inc(labels);
    end(labels);
  });
  next();
}

const remindersSentTotal = new client.Counter({
  name: 'reminders_sent_total',
  help: 'Reminder notifications created by the reminder job',
  registers: [register],
});

module.exports = { client, register, metricsMiddleware, remindersSentTotal };

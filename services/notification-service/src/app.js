const express = require('express');
const config = require('./config');
const requestId = require('./middleware/requestId');
const requireAuth = require('./middleware/auth');
const { errorHandler, notFound } = require('./middleware/errorHandler');
const { register, metricsMiddleware } = require('./lib/metrics');
const notificationsRouter = require('./routes/notifications');

const app = express();
app.disable('x-powered-by');
app.use(express.json());
app.use(requestId);
app.use(metricsMiddleware);

// Open endpoints
app.get('/health', (req, res) => res.json({ status: 'ok', service: config.serviceName }));
app.get('/metrics', async (req, res) => {
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
});

// JWT-protected endpoints
app.use(requireAuth, notificationsRouter);

app.use(notFound);
app.use(errorHandler);

module.exports = app;

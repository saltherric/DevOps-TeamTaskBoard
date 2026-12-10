const express = require('express');
const config = require('./config');
const requestId = require('./middleware/requestId');
const requireAuth = require('./middleware/auth');
const { errorHandler, notFound } = require('./middleware/errorHandler');
const { register, metricsMiddleware } = require('./lib/metrics');
const { router: authRouter } = require('./routes/auth');
const usersRouter = require('./routes/users');
const teamsRouter = require('./routes/teams');

const app = express();
app.disable('x-powered-by');
app.use(express.json());
app.use(requestId);
app.use(metricsMiddleware);

// Open endpoints
app.get('/health', (req, res) => res.json({ status: 'broken', service: config.serviceName }));
app.get('/metrics', async (req, res) => {
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
});
app.use('/auth', authRouter);

// JWT-protected endpoints
app.use('/users', requireAuth, usersRouter);
app.use('/teams', requireAuth, teamsRouter);

app.use(notFound);
app.use(errorHandler);

module.exports = app;

const axios = require('axios');
const jwt = require('jsonwebtoken');
const config = require('../config');
const { HttpError } = require('./errors');

// The reminder job has no user, so it calls other services with a short-lived service JWT.
function serviceToken() {
  return jwt.sign({ service: config.serviceName }, config.jwtSecret, { expiresIn: '5m' });
}

function headers(requestId) {
  return { 'X-Request-Id': requestId, Authorization: `Bearer ${serviceToken()}` };
}

function dependencyFailed(log, target, err) {
  log.error('dependency failed', {
    target,
    url: err.config && err.config.url,
    reason: err.code || (err.response && `HTTP ${err.response.status}`) || err.message,
  });
  const httpErr = new HttpError(503, `${target} unavailable`);
  httpErr.logged = true; // already logged above; the error handler must not log it again
  return httpErr;
}

// Notification -> Task: unfinished, assigned tasks due within `hours`.
async function getDueSoonTasks({ requestId, log }, hours) {
  try {
    const res = await axios.get(`${config.taskServiceUrl}/tasks/due-soon`, {
      params: { hours },
      headers: headers(requestId),
      timeout: config.httpTimeoutMs,
    });
    return res.data;
  } catch (err) {
    throw dependencyFailed(log, 'task-service', err);
  }
}

// Notification -> User: public profile (for the assignee's name).
async function getUser({ requestId, log }, userId) {
  try {
    const res = await axios.get(`${config.userServiceUrl}/users/${userId}`, {
      headers: headers(requestId),
      timeout: config.httpTimeoutMs,
    });
    return res.data;
  } catch (err) {
    if (err.response && err.response.status === 404) return null;
    throw dependencyFailed(log, 'user-service', err);
  }
}

module.exports = { getDueSoonTasks, getUser };

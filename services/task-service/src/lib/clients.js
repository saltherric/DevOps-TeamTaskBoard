const axios = require('axios');
const config = require('../config');
const { HttpError } = require('./errors');

// Headers forwarded on every internal call: the request id (for tracing) and the caller's JWT.
function forwardHeaders(req) {
  const headers = { 'X-Request-Id': req.requestId };
  const authz = req.get('Authorization');
  if (authz) headers.Authorization = authz;
  return headers;
}

// Turns a failed internal call into a 503 and logs it at error level, naming the target service.
function dependencyFailed(req, target, err) {
  req.log.error('dependency failed', {
    target,
    url: err.config && err.config.url,
    reason: err.code || (err.response && `HTTP ${err.response.status}`) || err.message,
  });
  const httpErr = new HttpError(503, `${target} unavailable`);
  httpErr.logged = true; // already logged above; the error handler must not log it again
  return httpErr;
}

// Task -> User: is userId a member of teamId? Returns the membership or null.
async function getMembership(req, teamId, userId) {
  try {
    const res = await axios.get(`${config.userServiceUrl}/teams/${teamId}/members/${userId}`, {
      headers: forwardHeaders(req),
      timeout: config.httpTimeoutMs,
    });
    return res.data;
  } catch (err) {
    if (err.response && err.response.status === 404) return null;
    throw dependencyFailed(req, 'user-service', err);
  }
}

// Task -> Notification: create a notification (e.g. after an assign).
async function createNotification(req, body) {
  try {
    const res = await axios.post(`${config.notificationServiceUrl}/notifications`, body, {
      headers: forwardHeaders(req),
      timeout: config.httpTimeoutMs,
    });
    return res.data;
  } catch (err) {
    throw dependencyFailed(req, 'notification-service', err);
  }
}

module.exports = { getMembership, createNotification };

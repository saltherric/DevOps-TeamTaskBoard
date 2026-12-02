const jwt = require('jsonwebtoken');
const config = require('../config');
const { HttpError } = require('../lib/errors');

// Requires "Authorization: Bearer <jwt>". Sets req.user = { id, email, name } or { service } for service tokens.
function requireAuth(req, res, next) {
  const header = req.get('Authorization') || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return next(new HttpError(401, 'missing bearer token'));
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    req.user = payload.service
      ? { service: payload.service }
      : { id: Number(payload.sub), email: payload.email, name: payload.name };
    return next();
  } catch (err) {
    return next(new HttpError(401, 'invalid or expired token'));
  }
}

module.exports = requireAuth;

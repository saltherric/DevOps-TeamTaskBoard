const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const prisma = require('../lib/prisma');
const config = require('../config');
const { HttpError, asyncHandler } = require('../lib/errors');

const router = express.Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, createdAt: u.createdAt });

function signToken(user) {
  return jwt.sign({ sub: String(user.id), email: user.email, name: user.name }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });
}

router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const { name, email, password } = req.body || {};
    if (typeof name !== 'string' || !name.trim()) throw new HttpError(400, 'name is required');
    if (typeof email !== 'string' || !EMAIL_RE.test(email)) throw new HttpError(400, 'valid email is required');
    if (typeof password !== 'string' || password.length < 6) {
      throw new HttpError(400, 'password must be at least 6 characters');
    }
    const normalized = email.trim().toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email: normalized } });
    if (existing) throw new HttpError(409, 'email already registered');

    const passwordHash = await bcrypt.hash(password, config.bcryptRounds);
    const user = await prisma.user.create({ data: { name: name.trim(), email: normalized, passwordHash } });
    req.log.info('user registered', { userId: user.id });
    res.status(201).json({ user: publicUser(user), token: signToken(user) });
  }),
);

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      throw new HttpError(400, 'email and password are required');
    }
    const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    const ok = user && (await bcrypt.compare(password, user.passwordHash));
    if (!ok) throw new HttpError(401, 'invalid email or password');
    res.json({ user: publicUser(user), token: signToken(user) });
  }),
);

module.exports = { router, publicUser };

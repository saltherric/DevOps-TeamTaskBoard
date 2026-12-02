const express = require('express');
const prisma = require('../lib/prisma');
const { HttpError, asyncHandler, parseId } = require('../lib/errors');
const { publicUser } = require('./auth');

const router = express.Router();

// Public profile: never returns the password hash.
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) throw new HttpError(404, 'user not found');
    res.json(publicUser(user));
  }),
);

module.exports = router;

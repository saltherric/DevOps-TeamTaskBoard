const express = require('express');
const prisma = require('../lib/prisma');
const { HttpError, asyncHandler, parseId } = require('../lib/errors');

const router = express.Router();

function requireUser(req) {
  if (!req.user || !req.user.id) throw new HttpError(403, 'user token required');
  return req.user.id;
}

// Create a team; the creator becomes its lead.
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const userId = requireUser(req);
    const { name } = req.body || {};
    if (typeof name !== 'string' || !name.trim()) throw new HttpError(400, 'name is required');
    const team = await prisma.team.create({
      data: { name: name.trim(), ownerId: userId, members: { create: { userId, role: 'lead' } } },
      include: { members: true },
    });
    req.log.info('team created', { teamId: team.id, userId });
    res.status(201).json(team);
  }),
);

// Add a member. Only a lead of the team may do this.
router.post(
  '/:id/members',
  asyncHandler(async (req, res) => {
    const requesterId = requireUser(req);
    const teamId = parseId(req.params.id);
    const { userId, role = 'member' } = req.body || {};
    const newUserId = parseId(userId, 'userId');
    if (!['lead', 'member'].includes(role)) throw new HttpError(400, 'role must be lead or member');

    const team = await prisma.team.findUnique({ where: { id: teamId } });
    if (!team) throw new HttpError(404, 'team not found');
    const requester = await prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId, userId: requesterId } },
    });
    if (!requester || requester.role !== 'lead') throw new HttpError(403, 'only a team lead can add members');

    const user = await prisma.user.findUnique({ where: { id: newUserId } });
    if (!user) throw new HttpError(404, 'user not found');
    const existing = await prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId, userId: newUserId } },
    });
    if (existing) throw new HttpError(409, 'user is already a member');

    const member = await prisma.teamMember.create({ data: { teamId, userId: newUserId, role } });
    req.log.info('member added', { teamId, userId: newUserId, role });
    res.status(201).json(member);
  }),
);

// Membership check used by task-service. 200 with role, or 404 if not a member.
router.get(
  '/:id/members/:userId',
  asyncHandler(async (req, res) => {
    const teamId = parseId(req.params.id);
    const userId = parseId(req.params.userId, 'userId');
    const member = await prisma.teamMember.findUnique({ where: { teamId_userId: { teamId, userId } } });
    if (!member) throw new HttpError(404, 'not a member of this team');
    res.json(member);
  }),
);

module.exports = router;

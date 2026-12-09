const express = require('express');
const prisma = require('../lib/prisma');
const { HttpError, asyncHandler, parseId } = require('../lib/errors');

const router = express.Router();

function requireUser(req) {
  if (!req.user || !req.user.id) throw new HttpError(403, 'user token required');
  return req.user.id;
}

async function requireLead(teamId, userId, action) {
  const team = await prisma.team.findUnique({ where: { id: teamId } });
  if (!team) throw new HttpError(404, 'team not found');
  const member = await prisma.teamMember.findUnique({ where: { teamId_userId: { teamId, userId } } });
  if (!member || member.role !== 'lead') throw new HttpError(403, `only a team lead can ${action}`);
  return team;
}

// Teams the caller belongs to, with the caller's role in each (newest first).
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const userId = requireUser(req);
    const memberships = await prisma.teamMember.findMany({
      where: { userId },
      include: { team: true },
      orderBy: { teamId: 'desc' },
    });
    res.json(memberships.map(({ team, role }) => ({ ...team, role })));
  }),
);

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

router.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = requireUser(req);
    const teamId = parseId(req.params.id);
    const { name } = req.body || {};
    if (typeof name !== 'string' || !name.trim()) throw new HttpError(400, 'name is required');
    await requireLead(teamId, userId, 'rename the team');
    const team = await prisma.team.update({ where: { id: teamId }, data: { name: name.trim() } });
    req.log.info('team renamed', { teamId, userId });
    res.json(team);
  }),
);

// Memberships go with the team (onDelete: Cascade). Tasks live in task-service and are removed by the client first.
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = requireUser(req);
    const teamId = parseId(req.params.id);
    await requireLead(teamId, userId, 'delete the team');
    await prisma.team.delete({ where: { id: teamId } });
    req.log.info('team deleted', { teamId, userId });
    res.status(204).end();
  }),
);

// Members of a team with their public profile. Only members of the team may list it.
router.get(
  '/:id/members',
  asyncHandler(async (req, res) => {
    const requesterId = requireUser(req);
    const teamId = parseId(req.params.id);
    const team = await prisma.team.findUnique({ where: { id: teamId } });
    if (!team) throw new HttpError(404, 'team not found');
    const requester = await prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId, userId: requesterId } },
    });
    if (!requester) throw new HttpError(403, 'not a member of this team');

    const members = await prisma.teamMember.findMany({
      where: { teamId },
      include: { user: true },
      orderBy: { userId: 'asc' },
    });
    res.json(members.map(({ user, role }) => ({ userId: user.id, name: user.name, email: user.email, role })));
  }),
);

// Add a member by userId or by email. Only a lead of the team may do this.
router.post(
  '/:id/members',
  asyncHandler(async (req, res) => {
    const requesterId = requireUser(req);
    const teamId = parseId(req.params.id);
    const { userId, email, role = 'member' } = req.body || {};
    let newUserId;
    if (userId !== undefined) newUserId = parseId(userId, 'userId');
    else if (typeof email !== 'string' || !email.trim()) throw new HttpError(400, 'userId or email is required');
    if (!['lead', 'member'].includes(role)) throw new HttpError(400, 'role must be lead or member');

    const team = await prisma.team.findUnique({ where: { id: teamId } });
    if (!team) throw new HttpError(404, 'team not found');
    const requester = await prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId, userId: requesterId } },
    });
    if (!requester || requester.role !== 'lead') throw new HttpError(403, 'only a team lead can add members');

    const user = await prisma.user.findUnique({
      where: newUserId ? { id: newUserId } : { email: email.trim().toLowerCase() },
    });
    if (!user) throw new HttpError(404, 'user not found');
    newUserId = user.id;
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

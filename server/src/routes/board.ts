import { Router } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { Board } from '../models/Board.js';
import { requireAuth } from '../authMiddleware.js';

const router = Router();
router.use(requireAuth); // every route below needs a login

const validId = /^[a-f0-9]{24}$/;

const createSchema = z.object({
  name: z.string().trim().min(1).max(80),
  defaultRole: z.enum(['editor', 'viewer']).default('editor'),
});

// create a board; you become the owner
router.post('/', async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid input' });
    return;
  }

  const userId = new Types.ObjectId(res.locals.userId as string);
  const board = await Board.create({
    name: parsed.data.name,
    ownerId: userId,
    defaultRole: parsed.data.defaultRole,
    members: [{ userId, role: 'owner' }],
  });

  res.status(201).json({ id: board._id.toString(), name: board.name, role: 'owner' });
});

// list the boards you belong to
router.get('/', async (_req, res) => {
  const userId = res.locals.userId as string;
  const boards = await Board.find({ 'members.userId': new Types.ObjectId(userId) }).sort({
    updatedAt: -1,
  });

  res.json(
    boards.map((b) => ({
      id: b._id.toString(),
      name: b.name,
      role: b.members.find((m) => m.userId.toString() === userId)?.role,
    }))
  );
});

// open a board link: become a member with the board's default role
router.post('/:id/join', async (req, res) => {
  const id = String(req.params.id);
  if (!validId.test(id)) {
    res.status(404).json({ error: 'Board not found' });
    return;
  }

  const userId = new Types.ObjectId(res.locals.userId as string);
  const board = await Board.findById(id);
  if (!board) {
    res.status(404).json({ error: 'Board not found' });
    return;
  }

  // add you only if you are not a member yet (one atomic step)
  await Board.updateOne(
    { _id: id, 'members.userId': { $ne: userId } },
    { $push: { members: { userId, role: board.defaultRole } } }
  );

  const fresh = await Board.findById(id);
  const role = fresh?.members.find((m) => m.userId.toString() === userId.toString())?.role;

  res.json({ id, name: board.name, role });
});

export default router;
import bcrypt from 'bcryptjs';
import express from 'express';
import mongoose from 'mongoose';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { Attempt } from '../models/Attempt.js';
import { User } from '../models/User.js';

const router = express.Router();

function badRequest(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

function isValidObjectId(value) {
  return typeof value === 'string' && mongoose.isValidObjectId(value);
}

function toPublicPlayer(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    teamNumber: user.teamNumber ?? null,
    createdAt: user.createdAt
  };
}

function normalizeName(name) {
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 80) {
    throw badRequest('Enter a valid name (up to 80 characters).');
  }
  return name.trim();
}

function normalizeEmail(email) {
  if (
    typeof email !== 'string' ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
    email.trim().length > 254
  ) {
    throw badRequest('Enter a valid email address.');
  }
  return email.trim().toLowerCase();
}

function normalizeTeamNumber(teamNumber) {
  const raw =
    typeof teamNumber === 'number' || typeof teamNumber === 'string' ? String(teamNumber).trim() : '';
  if (!raw) return null; // explicit clear / no-team
  if (!/^[1-9]\d{0,3}$/.test(raw)) {
    throw badRequest('Team number must be a whole number from 1 to 9999, or left blank for no team.');
  }
  return Number(raw);
}

async function claimTeamSlot(userId, teamNumber) {
  // Try slot 0 then 1. The unique partial index on teamSlot makes this safe
  // against concurrent edits/registrations.
  for (const slot of [0, 1]) {
    try {
      const updated = await User.findOneAndUpdate(
        { _id: userId, role: { $ne: 'admin' } },
        { $set: { teamNumber, teamSlot: `${teamNumber}:${slot}` } },
        { new: true }
      ).select('_id');
      if (updated) return { ok: true };
      return { ok: false, notFound: true };
    } catch (error) {
      if (error?.code === 11000 && (error.keyPattern?.teamSlot || error.keyValue?.teamSlot)) {
        continue;
      }
      throw error;
    }
  }
  return { ok: false, full: true };
}

async function clearTeam(userId) {
  const updated = await User.findOneAndUpdate(
    { _id: userId, role: { $ne: 'admin' } },
    { $unset: { teamNumber: 1, teamSlot: 1 } },
    { new: true }
  ).select('_id');
  if (!updated) return { ok: false, notFound: true };
  return { ok: true };
}

router.use(requireAuth, requireRole('admin'));

router.get('/players', async (req, res, next) => {
  try {
    const players = await User.find({ role: 'player' })
      .select('name email role teamNumber createdAt')
      .sort({ createdAt: -1 })
      .lean();

    const ids = players.map((p) => p._id);
    const attemptCounts = await Attempt.aggregate([
      { $match: { user: { $in: ids } } },
      { $group: { _id: '$user', totalAttempts: { $sum: 1 } } }
    ]);
    const countByUser = new Map(attemptCounts.map((row) => [String(row._id), row.totalAttempts]));

    res.json({
      players: players.map((player) => ({
        ...toPublicPlayer(player),
        totalAttempts: countByUser.get(String(player._id)) ?? 0
      }))
    });
  } catch (error) {
    next(error);
  }
});

router.get('/players/:id', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Player not found.' });
    }

    const player = await User.findById(req.params.id)
      .select('name email role teamNumber createdAt')
      .lean();
    if (!player || player.role === 'admin') {
      return res.status(404).json({ message: 'Player not found.' });
    }

    const [teammate, attempts] = await Promise.all([
      player.teamNumber == null
        ? null
        : User.findOne({
            role: 'player',
            teamNumber: player.teamNumber,
            _id: { $ne: player._id }
          })
            .select('name')
            .lean(),
      Attempt.find({ user: player._id })
        .select('quizTitle score maxScore percentage timeTakenSeconds submittedAt quiz')
        .populate('quiz', 'title')
        .sort({ submittedAt: -1 })
        .lean()
    ]);

    const scores = attempts
      .map((a) => Number(a.percentage))
      .filter((v) => Number.isFinite(v));
    const bestScore = scores.length ? Math.max(...scores) : 0;
    const averageScore = scores.length
      ? Number((scores.reduce((sum, v) => sum + v, 0) / scores.length).toFixed(2))
      : 0;

    res.json({
      player: {
        ...toPublicPlayer(player),
        teammateName: teammate?.name ?? null,
        totalAttempts: attempts.length,
        bestScore,
        averageScore,
        attempts: attempts.map((attempt) => ({
          _id: String(attempt._id),
          quizTitle: attempt.quiz?.title || attempt.quizTitle || 'Unknown Quiz',
          score: attempt.score ?? 0,
          maxScore: attempt.maxScore ?? 0,
          percentage: attempt.percentage ?? 0,
          timeTakenSeconds: attempt.timeTakenSeconds ?? 0,
          submittedAt: attempt.submittedAt
        }))
      }
    });
  } catch (error) {
    next(error);
  }
});

router.put('/players/:id', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Player not found.' });
    }

    const existing = await User.findById(req.params.id).select('+teamSlot name email role teamNumber teamSlot createdAt');
    if (!existing || existing.role === 'admin') {
      return res.status(404).json({ message: 'Player not found.' });
    }

    const { name, email, teamNumber, password } = req.body ?? {};
    const nextName = normalizeName(name);
    const nextEmail = normalizeEmail(email);
    const nextTeamNumber = normalizeTeamNumber(teamNumber);

    let nextPassword = null;
    if (password !== undefined && password !== '') {
      if (typeof password !== 'string' || password.length < 6 || Buffer.byteLength(password, 'utf8') > 72) {
        throw badRequest('Password must be between 6 and 72 characters.');
      }
      nextPassword = password;
    }

    const emailOwner = await User.findOne({ email: nextEmail, _id: { $ne: existing._id } }).select('_id').lean();
    if (emailOwner) {
      return res.status(409).json({ message: 'User already exists.' });
    }

    const previousTeamNumber = existing.teamNumber ?? null;
    const previousTeamSlot = existing.teamSlot ?? null;
    const teamChanged = previousTeamNumber !== nextTeamNumber;

    if (teamChanged) {
      if (nextTeamNumber == null) {
        const cleared = await clearTeam(existing._id);
        if (!cleared.ok) {
          return res.status(404).json({ message: 'Player not found.' });
        }
      } else {
        const claim = await claimTeamSlot(existing._id, nextTeamNumber);
        if (claim.full) {
          return res.status(409).json({ message: `Team ${nextTeamNumber} already has two players.` });
        }
        if (!claim.ok) {
          return res.status(404).json({ message: 'Player not found.' });
        }
      }
    } else if (nextTeamNumber != null && previousTeamSlot == null) {
      // Legacy player without slot: assign a free slot in same team.
      const claim = await claimTeamSlot(existing._id, nextTeamNumber);
      if (claim.full) {
        return res.status(409).json({ message: `Team ${nextTeamNumber} already has two players.` });
      }
      if (!claim.ok) {
        return res.status(404).json({ message: 'Player not found.' });
      }
    }

    // Save name/email/password (and keep team/slot). Password is hashed by pre-save hook.
    const toSave = await User.findById(existing._id).select('+teamSlot name email role teamNumber teamSlot createdAt password');
    if (!toSave || toSave.role === 'admin') {
      if (teamChanged) {
        if (previousTeamNumber == null) {
          await User.updateOne({ _id: existing._id }, { $unset: { teamNumber: 1, teamSlot: 1 } });
        } else {
          await User.updateOne({ _id: existing._id }, { $set: { teamNumber: previousTeamNumber, teamSlot: previousTeamSlot } });
        }
      }
      return res.status(404).json({ message: 'Player not found.' });
    }
    toSave.name = nextName;
    toSave.email = nextEmail;
    if (nextPassword) {
      toSave.password = nextPassword;
    }
    // If team didn't change but legacy slot was just assigned, claimTeamSlot already set it.

    try {
      await toSave.save();
    } catch (error) {
      // Roll back team slot move if profile save fails.
      if (teamChanged) {
        if (previousTeamNumber == null) {
          await User.updateOne({ _id: existing._id }, { $unset: { teamNumber: 1, teamSlot: 1 } });
        } else {
          await User.updateOne({ _id: existing._id }, { $set: { teamNumber: previousTeamNumber, teamSlot: previousTeamSlot } });
        }
      }
      if (error?.code === 11000) {
        const isTeam = error.keyPattern?.teamSlot || error.keyValue?.teamSlot;
        if (isTeam) return res.status(409).json({ message: `Team ${nextTeamNumber ?? ''} already has two players.`.trim() });
        return res.status(409).json({ message: 'User already exists.' });
      }
      throw error;
    }

    const refreshed = await User.findById(existing._id).select('name email role teamNumber createdAt').lean();
    return res.json({ message: 'Player updated.', player: toPublicPlayer(refreshed) });
  } catch (error) {
    if (error?.statusCode) {
      return res.status(error.statusCode).json({ message: error.message });
    }
    if (error?.code === 11000) {
      const isTeam = error.keyPattern?.teamSlot || error.keyValue?.teamSlot;
      if (isTeam) {
        const team = req.body?.teamNumber;
        return res.status(409).json({ message: `Team ${team} already has two players.` });
      }
      return res.status(409).json({ message: 'User already exists.' });
    }
    next(error);
  }
});

router.delete('/players/:id', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Player not found.' });
    }

    const player = await User.findById(req.params.id).select('name email role teamNumber');
    if (!player || player.role === 'admin') {
      return res.status(404).json({ message: 'Player not found.' });
    }

    const [attemptResult] = await Promise.all([
      Attempt.deleteMany({ user: player._id }),
      User.deleteOne({ _id: player._id })
    ]);

    res.json({
      message: 'Player removed.',
      deletedAttempts: attemptResult.deletedCount ?? 0,
      player: {
        id: String(player._id),
        name: player.name,
        email: player.email,
        teamNumber: player.teamNumber ?? null
      }
    });
  } catch (error) {
    next(error);
  }
});

export default router;

import express from 'express';
import { User } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { generateToken } from '../utils/token.js';
import { getOrCreateAppSettings } from '../models/AppSetting.js';

const router = express.Router();

function toPublicUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    teamNumber: user.teamNumber
  };
}

router.post('/register', async (req, res, next) => {
  try {
    const { name, email, password, teamNumber } = req.body ?? {};

    if (
      typeof name !== 'string' ||
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      !name.trim() ||
      name.trim().length > 80 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      email.trim().length > 254 ||
      password.length < 6 ||
      Buffer.byteLength(password, 'utf8') > 72
    ) {
      return res.status(400).json({
        message:
          'Enter a name (up to 80 characters), a valid email, and a password between 6 and 72 characters.'
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(409).json({ message: 'User already exists.' });
    }

    const settings = await getOrCreateAppSettings();
    const teamModeEnabled = settings.teamModeEnabled !== false;

    let user = null;

    if (!teamModeEnabled) {
      // Team mode OFF: register without a team number (ignore any sent value).
      user = await User.create({
        name: name.trim(),
        email: normalizedEmail,
        password
      });
    } else {
      const rawTeamNumber =
        typeof teamNumber === 'number' || typeof teamNumber === 'string' ? String(teamNumber).trim() : '';
      if (!/^[1-9]\d{0,3}$/.test(rawTeamNumber)) {
        return res.status(400).json({ message: 'Enter a team number between 1 and 9999.' });
      }
      const parsedTeamNumber = Number(rawTeamNumber);

      // Claim one of the two unique team slots. The unique index on teamSlot is
      // the atomic guard: concurrent registrations can never claim the same
      // slot, so a full team is rejected even when requests arrive together.
      for (const slot of [0, 1]) {
        try {
          user = await User.create({
            name: name.trim(),
            email: normalizedEmail,
            password,
            teamNumber: parsedTeamNumber,
            teamSlot: `${parsedTeamNumber}:${slot}`
          });
          break;
        } catch (error) {
          if (error.code !== 11000) {
            throw error;
          }
          if (error.keyPattern?.email || error.keyValue?.email) {
            return res.status(409).json({ message: 'User already exists.' });
          }
          if (!error.keyPattern?.teamSlot && !error.keyValue?.teamSlot) {
            throw error;
          }
        }
      }

      if (!user) {
        return res.status(409).json({ message: `Team ${parsedTeamNumber} already has two players.` });
      }
    }

    const token = generateToken(user);

    res.status(201).json({
      token,
      user: toPublicUser(user)
    });
  } catch (error) {
    if (error.code === 11000 && (error.keyPattern?.email || error.keyValue?.email)) {
      return res.status(409).json({ message: 'User already exists.' });
    }
    next(error);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body ?? {};

    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    if (email.length > 254 || Buffer.byteLength(password, 'utf8') > 72) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() });
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const token = generateToken(user);

    res.json({
      token,
      user: toPublicUser(user)
    });
  } catch (error) {
    next(error);
  }
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: toPublicUser(req.user) });
});

export default router;

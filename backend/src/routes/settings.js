import express from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { getOrCreateAppSettings } from '../models/AppSetting.js';

const router = express.Router();

function toPublicSettings(settings) {
  return {
    teamModeEnabled: settings.teamModeEnabled !== false,
    adminScoreOnLeaderboardEnabled: settings.adminScoreOnLeaderboardEnabled === true
  };
}

// Public: frontend needs this to know whether to show/require team number.
router.get('/public', async (req, res, next) => {
  try {
    const settings = await getOrCreateAppSettings();
    res.json({ settings: toPublicSettings(settings) });
  } catch (error) {
    next(error);
  }
});

// Admin-only: change setting.
router.put('/', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const { teamModeEnabled, adminScoreOnLeaderboardEnabled } = req.body ?? {};

    if (teamModeEnabled !== undefined && typeof teamModeEnabled !== 'boolean') {
      return res.status(400).json({ message: 'teamModeEnabled must be true or false.' });
    }
    if (
      adminScoreOnLeaderboardEnabled !== undefined &&
      typeof adminScoreOnLeaderboardEnabled !== 'boolean'
    ) {
      return res.status(400).json({ message: 'adminScoreOnLeaderboardEnabled must be true or false.' });
    }
    if (teamModeEnabled === undefined && adminScoreOnLeaderboardEnabled === undefined) {
      return res.status(400).json({ message: 'Provide a setting to update.' });
    }

    const settings = await getOrCreateAppSettings();
    if (typeof teamModeEnabled === 'boolean') {
      settings.teamModeEnabled = teamModeEnabled;
    }
    if (typeof adminScoreOnLeaderboardEnabled === 'boolean') {
      settings.adminScoreOnLeaderboardEnabled = adminScoreOnLeaderboardEnabled;
    }
    await settings.save();

    const changedTeamMode = typeof teamModeEnabled === 'boolean';
    const message = changedTeamMode
      ? `Team mode ${settings.teamModeEnabled ? 'enabled' : 'disabled'}.`
      : `Admin score on leaderboard ${settings.adminScoreOnLeaderboardEnabled ? 'enabled' : 'disabled'}.`;

    res.json({
      message,
      settings: toPublicSettings(settings)
    });
  } catch (error) {
    next(error);
  }
});

export default router;

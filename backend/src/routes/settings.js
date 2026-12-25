import express from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { getOrCreateAppSettings } from '../models/AppSetting.js';

const router = express.Router();

function toPublicSettings(settings) {
  return { teamModeEnabled: settings.teamModeEnabled !== false };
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
    const { teamModeEnabled } = req.body ?? {};
    if (typeof teamModeEnabled !== 'boolean') {
      return res.status(400).json({ message: 'teamModeEnabled must be true or false.' });
    }

    const settings = await getOrCreateAppSettings();
    settings.teamModeEnabled = teamModeEnabled;
    await settings.save();

    res.json({
      message: `Team mode ${settings.teamModeEnabled ? 'enabled' : 'disabled'}.`,
      settings: toPublicSettings(settings)
    });
  } catch (error) {
    next(error);
  }
});

export default router;

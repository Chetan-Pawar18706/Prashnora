import mongoose from 'mongoose';

const appSettingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'global' },
    teamModeEnabled: { type: Boolean, default: true },
    // Backward-compatible default: existing admin scores remain visible until turned off.
    adminScoreOnLeaderboardEnabled: { type: Boolean, default: true }
  },
  { timestamps: true }
);

export const AppSetting = mongoose.model('AppSetting', appSettingSchema);

export async function getOrCreateAppSettings() {
  // Atomic upsert avoids duplicate-key races on first initialization.
  return AppSetting.findOneAndUpdate(
    { key: 'global' },
    {
      $setOnInsert: {
        key: 'global',
        teamModeEnabled: true,
        adminScoreOnLeaderboardEnabled: true
      }
    },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
}

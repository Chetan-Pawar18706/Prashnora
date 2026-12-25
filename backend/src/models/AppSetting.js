import mongoose from 'mongoose';

const appSettingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'global' },
    teamModeEnabled: { type: Boolean, default: true }
  },
  { timestamps: true }
);

export const AppSetting = mongoose.model('AppSetting', appSettingSchema);

export async function getOrCreateAppSettings() {
  let settings = await AppSetting.findOne({ key: 'global' });
  if (!settings) {
    settings = await AppSetting.create({ key: 'global', teamModeEnabled: true });
  }
  return settings;
}

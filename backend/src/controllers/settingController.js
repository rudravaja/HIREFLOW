import { Setting } from '../models/Setting.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { recordActivity } from '../services/activityLogService.js';
import { isEmailConfigured } from '../services/emailService.js';
import { isCloudinaryConfigured } from '../config/cloudinary.js';

export const getSettings = asyncHandler(async (req, res) => {
  let settings = await Setting.findOne({ key: 'global' }).lean();
  if (!settings) {
    settings = await Setting.create({ key: 'global' });
  }
  return sendSuccess(res, {
    data: {
      settings,
      integrations: {
        emailConfigured: isEmailConfigured,
        cloudinaryConfigured: isCloudinaryConfigured,
      },
    },
  });
});

export const updateSettings = asyncHandler(async (req, res) => {
  const updated = await Setting.findOneAndUpdate(
    { key: 'global' },
    { $set: req.body },
    { new: true, upsert: true }
  ).lean();

  await recordActivity({
    actor: req.user,
    action: 'SETTINGS_UPDATED',
    entityType: 'Setting',
    entityId: updated._id,
    newValue: req.body,
  });

  return sendSuccess(res, {
    message: 'System settings updated',
    data: updated,
  });
});

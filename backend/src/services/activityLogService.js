import { ActivityLog } from '../models/ActivityLog.js';

export const recordActivity = async (
  {
    actor,
    action,
    entityType,
    entityId,
    oldValue = null,
    newValue = null,
    metadata = {},
  },
  session = null
) => {
  try {
    const doc = {
      actorId: actor._id,
      actorName: actor.name,
      action,
      entityType,
      entityId,
      oldValue,
      newValue,
      metadata,
    };
    if (session) {
      await ActivityLog.create([doc], { session });
    } else {
      await ActivityLog.create(doc);
    }
  } catch (err) {
    // Activity logging should not crash primary business flow if non-transactional
    console.error('Failed to record activity log:', err.message);
  }
};

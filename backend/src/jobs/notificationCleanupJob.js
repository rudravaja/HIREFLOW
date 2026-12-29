import crypto from 'crypto';
import { Notification } from '../models/Notification.js';
import { SchedulingLock } from '../models/SchedulingLock.js';
import { env } from '../config/env.js';

export const CLEANUP_LOCK_ID = 'job:notification_cleanup';
const DEFAULT_LOCK_LEASE_MS = 15 * 60 * 1000; // 15 minutes
const DAY_MS = 24 * 60 * 60 * 1000;

const logCleanupEvent = (level, event, details = {}) => {
  const payload = {
    job: 'notification_cleanup',
    event,
    timestamp: new Date().toISOString(),
    ...details,
  };
  const line = JSON.stringify(payload);
  if (level === 'error') {
    console.error(line);
  } else {
    console.log(line);
  }
};

export const acquireCleanupLock = async ({
  lockId = CLEANUP_LOCK_ID,
  owner = crypto.randomUUID(),
  leaseMs = DEFAULT_LOCK_LEASE_MS,
  now = new Date(),
} = {}) => {
  const lockedUntil = new Date(now.getTime() + leaseMs);
  try {
    const acquired = await SchedulingLock.findOneAndUpdate(
      {
        _id: lockId,
        $or: [{ lockedUntil: { $lte: now } }, { owner }],
      },
      { $set: { owner, lockedUntil } },
      { upsert: true, new: true }
    );
    if (acquired && acquired.owner === owner) {
      return { acquired: true, owner, lockedUntil };
    }
    return { acquired: false, owner: null };
  } catch (err) {
    // Duplicate key error means another instance concurrently inserted an active lock
    if (err?.code === 11000) {
      return { acquired: false, owner: null };
    }
    throw err;
  }
};

export const releaseCleanupLock = async ({ lockId = CLEANUP_LOCK_ID, owner } = {}) => {
  if (!owner) return false;
  try {
    const res = await SchedulingLock.deleteOne({ _id: lockId, owner });
    return res.deletedCount > 0;
  } catch (err) {
    logCleanupEvent('error', 'lock_release_failed', { error: err.message });
    return false;
  }
};

const getTimezoneParts = (date, timeZone) => {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    weekday: 'short',
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const map = {};
  for (const p of parts) {
    map[p.type] = p.value;
  }
  const dayNames = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const hour = Number(map.hour) === 24 ? 0 : Number(map.hour);
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour,
    minute: Number(map.minute),
    dayOfWeek: dayNames[map.weekday],
    minuteKey: `${map.year}-${map.month}-${map.day}-${hour}-${map.minute}`,
  };
};

const matchesCronField = (field, value, min, max) => {
  const expr = String(field || '*').trim();
  if (expr === '*') return true;

  for (const part of expr.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;

    if (trimmed.includes('/')) {
      const [rangePart, stepStr] = trimmed.split('/');
      const step = Number(stepStr);
      if (!Number.isInteger(step) || step <= 0) continue;
      if (rangePart === '*') {
        if ((value - min) % step === 0) return true;
      } else if (rangePart.includes('-')) {
        const [start, end] = rangePart.split('-').map(Number);
        if (value >= start && value <= end && (value - start) % step === 0) return true;
      }
      continue;
    }

    if (trimmed.includes('-')) {
      const [start, end] = trimmed.split('-').map(Number);
      if (value >= start && value <= end) return true;
      continue;
    }

    const num = Number(trimmed);
    if (Number.isInteger(num) && num >= min && num <= max && num === value) {
      return true;
    }
  }
  return false;
};

export const matchesCronInTimezone = (date, cronExpr = '0 2 * * *', timeZone = 'Asia/Kolkata') => {
  const fields = String(cronExpr || '').trim().split(/\s+/);
  if (fields.length !== 5) return false;
  const [minF, hourF, domF, monF, dowF] = fields;
  const parts = getTimezoneParts(date, timeZone);
  return (
    matchesCronField(minF, parts.minute, 0, 59) &&
    matchesCronField(hourF, parts.hour, 0, 23) &&
    matchesCronField(domF, parts.day, 1, 31) &&
    matchesCronField(monF, parts.month, 1, 12) &&
    matchesCronField(dowF, parts.dayOfWeek, 0, 6)
  );
};

export const runNotificationCleanup = async ({
  now = new Date(),
  retentionDays = env.notificationCleanup.retentionDays,
  batchSize = env.notificationCleanup.batchSize,
  timezone = env.notificationCleanup.timezone,
  leaseMs = DEFAULT_LOCK_LEASE_MS,
  lockId = CLEANUP_LOCK_ID,
  owner = crypto.randomUUID(),
  onBeforeBatchDelete = null, // Optional hook for testing partial failures / race conditions
} = {}) => {
  const startedAt = Date.now();
  const safeRetentionDays = Math.max(1, Number(retentionDays) || 90);
  const safeBatchSize = Math.min(5000, Math.max(1, Number(batchSize) || 500));
  const cutoffDate = new Date(now.getTime() - safeRetentionDays * DAY_MS);

  const eligibilityFilter = {
    isRead: true,
    readAt: { $type: 'date', $lte: cutoffDate },
    isImportant: { $ne: true },
  };

  let lock;
  try {
    lock = await acquireCleanupLock({ lockId, owner, leaseMs, now });
  } catch (err) {
    logCleanupEvent('error', 'lock_acquire_failed', {
      timezone,
      error: err.message,
    });
    return {
      status: 'error',
      skipped: false,
      deletedCount: 0,
      batchesProcessed: 0,
      error: err.message,
    };
  }

  if (!lock.acquired) {
    logCleanupEvent('info', 'skipped_lock_held', { timezone });
    return {
      status: 'skipped',
      reason: 'lock_held',
      skipped: true,
      deletedCount: 0,
      batchesProcessed: 0,
    };
  }

  logCleanupEvent('info', 'started', {
    timezone,
    retentionDays: safeRetentionDays,
    batchSize: safeBatchSize,
    cutoffDate: cutoffDate.toISOString(),
  });

  let eligibleCount = 0;
  let skippedMissingReadAtCount = 0;
  let skippedImportantCount = 0;
  let deletedCount = 0;
  let batchesProcessed = 0;
  let status = 'completed';
  let errorMessage = null;

  try {
    [eligibleCount, skippedMissingReadAtCount, skippedImportantCount] = await Promise.all([
      Notification.countDocuments(eligibilityFilter),
      Notification.countDocuments({
        isRead: true,
        $or: [{ readAt: null }, { readAt: { $exists: false } }, { readAt: { $not: { $type: 'date' } } }],
      }),
      Notification.countDocuments({
        isRead: true,
        isImportant: true,
        readAt: { $type: 'date', $lte: cutoffDate },
      }),
    ]);

    // Track failed/skipped IDs only indirectly; loop stops immediately if any batch errors
    while (true) {
      const batchDocs = await Notification.find(eligibilityFilter)
        .select('_id')
        .sort({ readAt: 1, _id: 1 })
        .limit(safeBatchSize)
        .lean();

      if (!batchDocs.length) break;

      const ids = batchDocs.map((d) => d._id);
      if (typeof onBeforeBatchDelete === 'function') {
        await onBeforeBatchDelete({ batchNumber: batchesProcessed + 1, ids });
      }

      // Recheck all eligibility rules at delete time so newly unread/important docs are never removed
      const deleteRes = await Notification.deleteMany({
        _id: { $in: ids },
        ...eligibilityFilter,
      });

      deletedCount += deleteRes.deletedCount || 0;
      batchesProcessed += 1;

      if (deleteRes.deletedCount === 0) {
        // Avoid spinning if docs concurrently became ineligible between find and delete
        break;
      }
      if (batchDocs.length < safeBatchSize) {
        break;
      }
    }
  } catch (err) {
    status = 'failed';
    errorMessage = err.message;
    logCleanupEvent('error', 'batch_failed', {
      timezone,
      batchesProcessed,
      deletedCount,
      error: err.message,
    });
  } finally {
    await releaseCleanupLock({ lockId, owner });
  }

  const durationMs = Date.now() - startedAt;
  logCleanupEvent(status === 'failed' ? 'error' : 'info', 'finished', {
    status,
    timezone,
    eligibleCount,
    deletedCount,
    batchesProcessed,
    skippedMissingReadAtCount,
    skippedImportantCount,
    durationMs,
    ...(errorMessage ? { error: errorMessage } : {}),
  });

  return {
    status,
    skipped: false,
    timezone,
    retentionDays: safeRetentionDays,
    cutoffDate: cutoffDate.toISOString(),
    eligibleCount,
    deletedCount,
    batchesProcessed,
    skippedMissingReadAtCount,
    skippedImportantCount,
    durationMs,
    ...(errorMessage ? { error: errorMessage } : {}),
  };
};

let cleanupSchedulerTimer = null;
let lastTriggeredMinuteKey = null;

export const startNotificationCleanupScheduler = () => {
  if (!env.notificationCleanup.enabled) {
    logCleanupEvent('info', 'scheduler_disabled');
    return null;
  }
  if (cleanupSchedulerTimer) {
    return cleanupSchedulerTimer;
  }

  const { cron, timezone } = env.notificationCleanup;
  logCleanupEvent('info', 'scheduler_registered', { cron, timezone });

  cleanupSchedulerTimer = setInterval(() => {
    const now = new Date();
    if (!matchesCronInTimezone(now, cron, timezone)) return;

    const { minuteKey } = getTimezoneParts(now, timezone);
    if (lastTriggeredMinuteKey === minuteKey) return;
    lastTriggeredMinuteKey = minuteKey;

    runNotificationCleanup({ now }).catch((err) => {
      logCleanupEvent('error', 'scheduled_run_error', { error: err.message });
    });
  }, 60 * 1000);

  cleanupSchedulerTimer.unref();
  return cleanupSchedulerTimer;
};

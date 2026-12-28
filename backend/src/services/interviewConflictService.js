import crypto from 'crypto';
import mongoose from 'mongoose';
import { Interview } from '../models/Interview.js';
import { SchedulingLock } from '../models/SchedulingLock.js';
import { AppError } from '../utils/AppError.js';

// Only active 'scheduled' interviews block time slots; 'completed' and 'cancelled' do not.
export const ACTIVE_CONFLICT_STATUSES = ['scheduled'];

const DEFAULT_TIMEZONE = 'Asia/Kolkata';
const LOCK_LEASE_MS = 15_000;
const LOCK_WAIT_TIMEOUT_MS = 8_000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const resolveTimeZone = (tz) => {
  if (!tz || typeof tz !== 'string') return DEFAULT_TIMEZONE;
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz });
    return tz;
  } catch {
    return DEFAULT_TIMEZONE;
  }
};

export const formatConflictTime = (dateInput, timeZone = DEFAULT_TIMEZONE) => {
  const tz = resolveTimeZone(timeZone);
  return new Date(dateInput).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: tz,
  });
};

export const formatConflictRange = (startInput, endInput, timeZone = DEFAULT_TIMEZONE) =>
  `${formatConflictTime(startInput, timeZone)} to ${formatConflictTime(endInput, timeZone)}`;

export const buildConflictLockKeys = ({ interviewerIds = [], candidateIds = [] }) => {
  const keys = new Set();
  for (const id of interviewerIds) {
    if (id) keys.add(`interviewer:${String(id)}`);
  }
  for (const id of candidateIds) {
    if (id) keys.add(`candidate:${String(id)}`);
  }
  // Lexicographic ordering prevents deadlocks when multiple resources are locked concurrently.
  return Array.from(keys).sort();
};

const acquireSingleLock = async (key, owner) => {
  const deadline = Date.now() + LOCK_WAIT_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const now = new Date();
    const lockedUntil = new Date(now.getTime() + LOCK_LEASE_MS);
    try {
      const acquired = await SchedulingLock.findOneAndUpdate(
        {
          _id: key,
          $or: [{ lockedUntil: { $lte: now } }, { owner }],
        },
        { $set: { owner, lockedUntil } },
        { upsert: true, new: true }
      ).lean();
      if (acquired && acquired.owner === owner) return true;
    } catch (err) {
      // E11000 duplicate key means another request currently holds an unexpired lock for this resource.
      if (err?.code !== 11000) throw err;
    }
    await sleep(20 + Math.floor(Math.random() * 30));
  }
  throw new AppError('Scheduling system is busy verifying availability. Please try again.', 503);
};

export const withSchedulingLocks = async (keys, fn) => {
  const sortedKeys = Array.from(new Set(keys.filter(Boolean))).sort();
  if (!sortedKeys.length) return fn();

  const owner = crypto.randomUUID();
  const acquiredKeys = [];
  try {
    for (const key of sortedKeys) {
      await acquireSingleLock(key, owner);
      acquiredKeys.push(key);
    }
    return await fn();
  } finally {
    if (acquiredKeys.length > 0) {
      await SchedulingLock.deleteMany({ _id: { $in: acquiredKeys }, owner }).catch((err) => {
        console.error('Failed to release scheduling lock:', err.message);
      });
    }
  }
};

const serializeConflict = (doc, timeZone) => ({
  _id: doc._id,
  roundName: doc.customRoundName ? `${doc.roundName} (${doc.customRoundName})` : doc.roundName,
  status: doc.status,
  scheduledAt: doc.scheduledAt,
  endAt: doc.endAt,
  timeRange: formatConflictRange(doc.scheduledAt, doc.endAt, timeZone),
  candidate: doc.candidateId
    ? {
        _id: doc.candidateId._id,
        fullName: doc.candidateId.fullName,
        candidateCode: doc.candidateId.candidateCode,
      }
    : null,
  interviewer: doc.interviewerId
    ? {
        _id: doc.interviewerId._id,
        name: doc.interviewerId.name,
      }
    : null,
  jobTitle: doc.jobId?.title || '',
});

/**
 * Checks overlapping interviews using half-open intervals [start, end):
 * Overlap exists iff existing.scheduledAt < newEnd && existing.endAt > newStart.
 * Back-to-back interviews (e.g., 10:00–10:30 and 10:30–11:00) do NOT overlap.
 */
export const detectInterviewConflicts = async ({
  interviewerId,
  candidateId,
  scheduledAt,
  endAt,
  excludeInterviewId,
  interviewerName,
  timeZone = DEFAULT_TIMEZONE,
}) => {
  const start = new Date(scheduledAt);
  const end = new Date(endAt);
  const baseFilter = {
    status: { $in: ACTIVE_CONFLICT_STATUSES },
    scheduledAt: { $lt: end },
    endAt: { $gt: start },
  };

  if (excludeInterviewId && mongoose.Types.ObjectId.isValid(excludeInterviewId)) {
    baseFilter._id = { $ne: excludeInterviewId };
  }

  const queries = [];
  if (interviewerId && mongoose.Types.ObjectId.isValid(interviewerId)) {
    queries.push(
      Interview.find({ ...baseFilter, interviewerId })
        .populate('candidateId', 'fullName candidateCode')
        .populate('interviewerId', 'name')
        .populate('jobId', 'title')
        .sort({ scheduledAt: 1 })
        .lean()
    );
  } else {
    queries.push(Promise.resolve([]));
  }

  if (candidateId && mongoose.Types.ObjectId.isValid(candidateId)) {
    queries.push(
      Interview.find({ ...baseFilter, candidateId })
        .populate('candidateId', 'fullName candidateCode')
        .populate('interviewerId', 'name')
        .populate('jobId', 'title')
        .sort({ scheduledAt: 1 })
        .lean()
    );
  } else {
    queries.push(Promise.resolve([]));
  }

  const [rawInterviewerConflicts, rawCandidateConflicts] = await Promise.all(queries);

  const interviewerConflicts = rawInterviewerConflicts.map((c) => serializeConflict(c, timeZone));
  const candidateConflicts = rawCandidateConflicts.map((c) => serializeConflict(c, timeZone));

  const hasInterviewerConflict = interviewerConflicts.length > 0;
  const hasCandidateConflict = candidateConflicts.length > 0;

  let conflictType = 'none';
  let message = '';

  if (hasInterviewerConflict && hasCandidateConflict) {
    conflictType = 'both';
    message =
      'Scheduling conflict detected. The selected interviewer and candidate already have overlapping interviews.';
  } else if (hasInterviewerConflict) {
    conflictType = 'interviewer';
    const first = interviewerConflicts[0];
    const name = interviewerName || first.interviewer?.name || 'The selected interviewer';
    message = `${name} is already scheduled for another interview from ${first.timeRange}. Please select another interviewer or time slot.`;
  } else if (hasCandidateConflict) {
    conflictType = 'candidate';
    const first = candidateConflicts[0];
    message = `This candidate already has another interview scheduled from ${first.timeRange}. Please choose a different time.`;
  }

  // Deduplicated union of all conflicting interviews for backwards compatibility
  const seen = new Set();
  const conflicts = [];
  for (const c of [...interviewerConflicts, ...candidateConflicts]) {
    const key = String(c._id);
    if (!seen.has(key)) {
      seen.add(key);
      conflicts.push(c);
    }
  }

  return {
    hasConflict: hasInterviewerConflict || hasCandidateConflict,
    conflictType,
    message,
    interviewerConflicts,
    candidateConflicts,
    conflicts,
  };
};

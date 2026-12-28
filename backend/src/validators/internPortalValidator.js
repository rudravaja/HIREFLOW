import { z } from 'zod';
import { TASK_PRIORITIES, TASK_STATUSES } from '../models/InternTask.js';

const normalizeUrl = (raw) => {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (/^(javascript|data|vbscript):/i.test(s)) return '';
  return `https://${s}`;
};

const stringList = z
  .union([z.array(z.string()), z.string()])
  .optional()
  .transform((val) => {
    if (!val) return [];
    const items = Array.isArray(val)
      ? val.map((s) => String(s).trim())
      : val.split(/[\n,]/).map((s) => s.trim());
    return items.map(normalizeUrl).filter(Boolean);
  });

export const createTaskSchema = z.object({
  title: z.string().trim().min(2, 'Task title is required').max(200),
  description: z.string().trim().min(3, 'Task description is required'),
  instructions: z.string().trim().optional().default(''),
  expectedDeliverables: z.string().trim().optional().default(''),
  category: z.string().trim().optional().default('Development'),
  priority: z.enum(TASK_PRIORITIES).optional().default('Medium'),
  internshipId: z.string().optional(),
  internshipIds: z
    .union([z.array(z.string()), z.string()])
    .optional()
    .transform((val) => {
      if (!val) return [];
      if (Array.isArray(val)) return val.filter(Boolean);
      return val
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }),
  startDate: z.string().min(1, 'Start date is required'),
  dueDate: z.string().min(1, 'Due date is required'),
  estimatedHours: z.coerce.number().min(0.5).max(500).optional().default(4),
  recurrence: z.enum(['None', 'Daily', 'Weekly']).optional().default('None'),
  referenceLinks: stringList,
});

export const updateTaskSchema = z.object({
  title: z.string().trim().min(2).max(200).optional(),
  description: z.string().trim().min(3).optional(),
  instructions: z.string().trim().optional(),
  expectedDeliverables: z.string().trim().optional(),
  category: z.string().trim().optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  status: z.enum(TASK_STATUSES).optional(),
  internshipId: z.string().optional(),
  startDate: z.string().optional(),
  dueDate: z.string().optional(),
  estimatedHours: z.coerce.number().min(0.5).max(500).optional(),
  referenceLinks: stringList,
});

export const internTaskStatusSchema = z.object({
  status: z.enum(['In Progress']),
});

export const taskCommentSchema = z.object({
  message: z.string().trim().min(1, 'Comment is required').max(2000),
  isBlocker: z.boolean().optional().default(false),
});

export const progressUpdateSchema = z.object({
  workCompleted: z.string().trim().min(3, 'Work completed summary is required'),
  progressPercent: z.coerce.number().min(0).max(100),
  timeSpentHours: z.coerce.number().min(0).max(24),
  challengesFaced: z.string().trim().optional().default(''),
  nextSteps: z.string().trim().optional().default(''),
  hasBlocker: z.union([z.boolean(), z.string()]).optional().transform((v) => v === true || v === 'true'),
});

export const submissionSchema = z.object({
  completionDescription: z.string().trim().min(5, 'Completion description is required'),
  workSummary: z.string().trim().optional().default(''),
  githubUrl: z.string().trim().optional().default(''),
  liveUrl: z.string().trim().optional().default(''),
  comments: z.string().trim().optional().default(''),
});

export const reviewSubmissionSchema = z.object({
  decision: z.enum(['Approved', 'Revision Requested']),
  markCompleted: z.boolean().optional().default(true),
  mentorFeedback: z.string().trim().min(2, 'Feedback is required'),
  improvementSuggestions: z.string().trim().optional().default(''),
});

export const dailyLogSchema = z.object({
  reportDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Report date must be YYYY-MM-DD'),
  workSummary: z.string().trim().min(5, 'Work summary is required'),
  tasksWorkedOn: z
    .union([z.array(z.string()), z.string()])
    .optional()
    .transform((val) => {
      if (!val) return [];
      if (Array.isArray(val)) return val.filter(Boolean);
      return val.split(',').map((s) => s.trim()).filter(Boolean);
    }),
  importantTopics: z.string().trim().optional().default(''),
  technologiesUsed: stringList,
  problemsFaced: z.string().trim().optional().default(''),
  solutionsImplemented: z.string().trim().optional().default(''),
  blockers: z.string().trim().optional().default(''),
  newThingsLearned: z.string().trim().optional().default(''),
  learningOutcomes: z.string().trim().optional().default(''),
  timeSpentHours: z.coerce.number().min(0).max(24).optional().default(0),
  tomorrowsPlan: z.string().trim().optional().default(''),
  referenceLinks: stringList,
  status: z.enum(['Draft', 'Submitted']).optional().default('Submitted'),
});

export const reviewDailyLogSchema = z.object({
  status: z.enum(['Reviewed', 'Needs Improvement']).optional().default('Reviewed'),
  mentorComment: z.string().trim().min(2, 'Mentor comment is required'),
});

export const evaluationSchema = z.object({
  internshipId: z.string().min(1, 'Internship ID is required'),
  periodLabel: z.string().trim().min(2, 'Evaluation period is required').max(80),
  qualityScore: z.coerce.number().int().min(1).max(5),
  productivityScore: z.coerce.number().int().min(1).max(5),
  communicationScore: z.coerce.number().int().min(1).max(5),
  learningScore: z.coerce.number().int().min(1).max(5),
  overallScore: z.coerce.number().int().min(1).max(5),
  strengths: z.string().trim().optional().default(''),
  areasForImprovement: z.string().trim().optional().default(''),
  comments: z.string().trim().optional().default(''),
});

import { z } from 'zod';

export const createInterviewSchema = z
  .object({
    candidateId: z.string().min(1, 'Candidate is required'),
    jobId: z.string().optional(),
    interviewerId: z.string().min(1, 'Interviewer is required'),
    roundName: z.enum([
      'HR Round',
      'Technical Round',
      'Practical Round',
      'Managerial Round',
      'Final Round',
      'Custom Round',
    ]),
    customRoundName: z.string().trim().max(100).optional().default(''),
    scheduledAt: z.string().min(1, 'Start date/time is required'),
    endAt: z.string().min(1, 'End date/time is required'),
    meetingPlatform: z.enum(['Google Meet', 'Zoom', 'Microsoft Teams', 'Other']).optional().default('Google Meet'),
    meetingLink: z.string().trim().max(500).optional().default(''),
    notes: z.string().trim().max(2000).optional().default(''),
    timeZone: z.string().trim().max(64).optional(),
  })
  .refine(
    (data) => {
      const start = new Date(data.scheduledAt);
      return !Number.isNaN(start.getTime()) && start > new Date();
    },
    {
      message: 'Please select a future date and time for the meeting.',
      path: ['scheduledAt'],
    }
  )
  .refine((data) => new Date(data.endAt) > new Date(data.scheduledAt), {
    message: 'End time must be after start time',
    path: ['endAt'],
  });

export const updateInterviewSchema = z
  .object({
    candidateId: z.string().optional(),
    jobId: z.string().optional(),
    interviewerId: z.string().optional(),
    roundName: z
      .enum(['HR Round', 'Technical Round', 'Practical Round', 'Managerial Round', 'Final Round', 'Custom Round'])
      .optional(),
    customRoundName: z.string().trim().max(100).optional(),
    scheduledAt: z.string().optional(),
    endAt: z.string().optional(),
    meetingPlatform: z.enum(['Google Meet', 'Zoom', 'Microsoft Teams', 'Other']).optional(),
    meetingLink: z.string().trim().max(500).optional(),
    notes: z.string().trim().max(2000).optional(),
    status: z.enum(['scheduled', 'completed', 'cancelled']).optional(),
    timeZone: z.string().trim().max(64).optional(),
  })
  .refine(
    (data) => {
      if (data.scheduledAt && data.endAt) {
        return new Date(data.endAt) > new Date(data.scheduledAt);
      }
      return true;
    },
    { message: 'End time must be after start time', path: ['endAt'] }
  );

export const submitFeedbackSchema = z.object({
  interviewId: z.string().min(1, 'Interview ID is required'),
  ratings: z.object({
    technicalKnowledge: z.coerce.number().int().min(1).max(5),
    communication: z.coerce.number().int().min(1).max(5),
    problemSolving: z.coerce.number().int().min(1).max(5),
    practicalSkills: z.coerce.number().int().min(1).max(5),
    overallPerformance: z.coerce.number().int().min(1).max(5),
  }),
  recommendation: z.enum(['Strong Hire', 'Hire', 'Hold', 'No Hire']),
  notes: z.string().trim().max(3000).optional().default(''),
});

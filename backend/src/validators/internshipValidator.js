import { z } from 'zod';

export const createInternshipPositionSchema = z.object({
  title: z.string().trim().min(2, 'Position title is required').max(120),
  departmentId: z.string().min(1, 'Department is required'),
  description: z.string().trim().max(500).optional().default(''),
});

export const updateInternshipPositionSchema = createInternshipPositionSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const INTERNSHIP_STATUSES = [
  'Upcoming',
  'Active',
  'On Leave',
  'Completed',
  'Converted to Full-Time',
  'Terminated',
  'Discontinued',
];

export const createInternshipSchema = z
  .object({
    candidateId: z.string().min(1, 'Candidate is required'),
    departmentId: z.string().min(1, 'Department is required'),
    positionId: z.string().min(1, 'Internship position is required'),
    mentorId: z.string().optional().nullable(),
    startDate: z.string().min(1, 'Start date is required'),
    endDate: z.string().min(1, 'End date is required'),
    duration: z.string().trim().max(60).optional().default(''),
    stipend: z.coerce.number().nonnegative().nullable().optional(),
    workMode: z.enum(['Onsite', 'Remote', 'Hybrid']).optional().default('Onsite'),
    status: z.enum(INTERNSHIP_STATUSES).optional().default('Active'),
    notes: z.string().trim().max(2000).optional().default(''),
    createInternAccount: z.boolean().optional().default(true),
    sendWelcomeEmail: z.boolean().optional().default(true),
    enableMentorAccess: z.boolean().optional().default(true),
    mentorPortalRole: z.enum(['mentor', 'guide']).nullable().optional().default(null),
    temporaryPassword: z
      .string()
      .trim()
      .min(8, 'Temporary password must be at least 8 characters')
      .max(64, 'Temporary password is too long')
      .optional()
      .or(z.literal('')),
  })
  .refine((data) => new Date(data.endDate) >= new Date(data.startDate), {
    message: 'End date must be on or after start date',
    path: ['endDate'],
  });

export const createInternAccountSchema = z.object({
  temporaryPassword: z
    .string()
    .trim()
    .min(8, 'Temporary password must be at least 8 characters')
    .max(64, 'Temporary password is too long')
    .optional()
    .or(z.literal('')),
});

export const resendInternCredentialsSchema = z.object({
  temporaryPassword: z
    .string()
    .trim()
    .min(8, 'Temporary password must be at least 8 characters')
    .max(64, 'Temporary password is too long')
    .optional()
    .or(z.literal('')),
});

export const updateInternshipSchema = z.object({
  departmentId: z.string().optional(),
  positionId: z.string().optional(),
  mentorId: z.string().optional().nullable(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  duration: z.string().trim().max(60).optional(),
  stipend: z.coerce.number().nonnegative().nullable().optional(),
  workMode: z.enum(['Onsite', 'Remote', 'Hybrid']).optional(),
  status: z.enum(INTERNSHIP_STATUSES).optional(),
  notes: z.string().trim().max(2000).optional(),
  enableMentorAccess: z.boolean().optional(),
  mentorPortalRole: z.enum(['mentor', 'guide']).optional(),
});

export const assignMentorSchema = z.object({
  mentorId: z.string().nullable().optional(),
});

export const completeInternshipActionSchema = z.object({
  action: z.enum(['complete', 'extend', 'terminate']),
  remarks: z.string().trim().max(1000).optional().default(''),
  newEndDate: z.string().optional(),
  terminationReason: z.string().trim().max(500).optional().default(''),
});

export const convertInternSchema = z.object({
  departmentId: z.string().min(1, 'Department is required'),
  designation: z.string().trim().min(2, 'Designation is required').max(120),
  employmentType: z.enum(['Full-time', 'Part-time', 'Contract']).optional().default('Full-time'),
  joiningDate: z.string().min(1, 'Joining date is required'),
  salary: z.coerce.number().nonnegative().nullable().optional(),
  reportingManagerId: z.string().optional().nullable(),
  offerStatus: z.enum(['Pending', 'Issued', 'Accepted']).optional().default('Issued'),
});

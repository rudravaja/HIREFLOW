import { z } from 'zod';

export const createEmployeeSchema = z.object({
  candidateId: z.string().optional().nullable(),
  internshipId: z.string().optional().nullable(),
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  email: z.string().trim().email('Valid email is required').transform((v) => v.toLowerCase()),
  phone: z.string().trim().max(20).optional().default(''),
  departmentId: z.string().min(1, 'Department is required'),
  designation: z.string().trim().min(2, 'Designation is required').max(120),
  joiningDate: z.string().min(1, 'Joining date is required'),
  employmentType: z.enum(['Full-time', 'Part-time', 'Contract']).optional().default('Full-time'),
  salary: z.coerce.number().nonnegative().nullable().optional(),
  reportingManagerId: z.string().optional().nullable(),
  offerStatus: z.enum(['Pending', 'Issued', 'Accepted']).optional().default('Issued'),
});

export const updateEmployeeSchema = createEmployeeSchema.partial().extend({
  status: z.enum(['Onboarding', 'Active', 'Inactive', 'Terminated']).optional(),
});

export const updateOnboardingTaskSchema = z.object({
  key: z.string().min(1),
  completed: z.boolean().optional(),
  waived: z.boolean().optional(),
  waivedReason: z.string().trim().max(500).optional(),
});

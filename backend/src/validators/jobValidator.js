import { z } from 'zod';

export const createJobSchema = z.object({
  title: z.string().trim().min(2, 'Job title is required').max(150),
  departmentId: z.string().min(1, 'Department is required'),
  description: z.string().trim().min(10, 'Job description is required'),
  responsibilities: z.array(z.string().trim()).optional().default([]),
  requiredSkills: z.array(z.string().trim()).optional().default([]),
  experienceLevel: z.enum(['Fresher', 'Junior', 'Mid-Level', 'Senior', 'Lead']).optional().default('Junior'),
  employmentType: z.enum(['Internship', 'Full-time', 'Part-time', 'Contract']),
  location: z.string().trim().optional().default('Onsite'),
  salaryRange: z
    .object({
      min: z.number().nonnegative().nullable().optional(),
      max: z.number().nonnegative().nullable().optional(),
      currency: z.string().optional().default('INR'),
    })
    .optional(),
  openings: z.coerce.number().int().min(1).optional().default(1),
});

export const updateJobSchema = createJobSchema.partial().extend({
  status: z.enum(['open', 'closed', 'archived']).optional(),
});

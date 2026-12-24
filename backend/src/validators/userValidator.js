import { z } from 'zod';

export const createUserSchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(100),
  email: z.string().trim().email('Valid email is required').transform((v) => v.toLowerCase()),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  role: z.enum(['admin', 'recruiter', 'interviewer', 'guide', 'mentor', 'intern']),
  departmentId: z.string().optional().nullable(),
  designation: z.string().trim().max(100).optional().default(''),
});

export const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  email: z.string().trim().email('Valid email is required').transform((v) => v.toLowerCase()).optional(),
  role: z.enum(['admin', 'recruiter', 'interviewer', 'guide', 'mentor', 'intern']).optional(),
  departmentId: z.string().optional().nullable(),
  designation: z.string().trim().max(100).optional(),
  isActive: z.boolean().optional(),
});

export const resetUserPasswordSchema = z
  .object({
    password: z.string().min(8, 'Password must be at least 8 characters').optional(),
    generateTemporary: z.boolean().optional().default(false),
  })
  .refine((d) => d.generateTemporary || (d.password && d.password.length >= 8), {
    message: 'Provide a password (min 8 chars) or choose to generate a temporary password',
    path: ['password'],
  });

import { z } from 'zod';
import { passwordSchema, optionalPasswordSchema, isValidPassword, PASSWORD_RULE_MESSAGE } from './passwordPolicy.js';

export const ALL_ROLES = ['admin', 'recruiter', 'interviewer', 'guide', 'mentor', 'intern'];
export const STAFF_ROLES = ['admin', 'recruiter', 'interviewer', 'guide', 'mentor'];
export const ASSIGNABLE_STAFF_ROLES = ['recruiter', 'interviewer', 'guide', 'mentor'];

export const createUserSchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(100),
  email: z.string().trim().email('Valid email is required').transform((v) => v.toLowerCase()),
  password: optionalPasswordSchema,
  role: z.enum(ASSIGNABLE_STAFF_ROLES, {
    errorMap: () => ({
      message: 'Only Recruiter, Interviewer, Guide, or Mentor roles can be assigned from User Management.',
    }),
  }),
  roles: z.array(z.enum(ASSIGNABLE_STAFF_ROLES)).min(1).optional(),
  departmentId: z.string().optional().nullable(),
  designation: z.string().trim().max(100).optional().default(''),
});

export const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  email: z.string().trim().email('Valid email is required').transform((v) => v.toLowerCase()).optional(),
  role: z.enum(ALL_ROLES).optional(),
  roles: z.array(z.enum(ALL_ROLES)).min(1).optional(),
  departmentId: z.string().optional().nullable(),
  designation: z.string().trim().max(100).optional(),
  isActive: z.boolean().optional(),
});

export const provisionRoleSchema = z.object({
  email: z.string().trim().email('Valid email is required').transform((v) => v.toLowerCase()),
  name: z.string().trim().max(100).optional().default(''),
  roleToGrant: z.enum(['mentor', 'guide']),
  departmentId: z.string().optional().nullable(),
  designation: z.string().trim().max(100).optional().default(''),
});

export const updateUserRolesSchema = z.object({
  roles: z.array(z.enum(ALL_ROLES)).min(1, 'At least one role is required'),
});

export const resetUserPasswordSchema = z
  .object({
    password: passwordSchema.optional(),
    generateTemporary: z.boolean().optional().default(false),
  })
  .refine((d) => d.generateTemporary || (d.password && isValidPassword(d.password)), {
    message: `Provide a valid password (${PASSWORD_RULE_MESSAGE}) or choose to generate a temporary password`,
    path: ['password'],
  });

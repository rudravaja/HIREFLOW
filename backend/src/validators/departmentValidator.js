import { z } from 'zod';

export const createDepartmentSchema = z.object({
  name: z.string().trim().min(2, 'Department name is required').max(100),
  code: z.string().trim().min(2, 'Department code is required').max(20).transform((v) => v.toUpperCase()),
  description: z.string().trim().max(500).optional().default(''),
  departmentHeadId: z.string().optional().nullable(),
});

export const updateDepartmentSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  code: z.string().trim().min(2).max(20).transform((v) => v.toUpperCase()).optional(),
  description: z.string().trim().max(500).optional(),
  departmentHeadId: z.string().optional().nullable(),
  isActive: z.boolean().optional(),
});

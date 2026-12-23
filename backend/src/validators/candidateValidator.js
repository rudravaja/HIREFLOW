import { z } from 'zod';
import { CANDIDATE_STAGES } from '../models/Candidate.js';

const optionalUrl = z
  .string()
  .trim()
  .optional()
  .default('')
  .refine((v) => !v || /^https?:\/\/.+/i.test(v), 'Must be a valid URL starting with http:// or https://');

export const createCandidateSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  email: z.string().trim().email('Valid email is required').transform((v) => v.toLowerCase()),
  phone: z.string().trim().min(7, 'Phone number is required').max(20),
  alternatePhone: z.string().trim().max(20).optional().default(''),
  gender: z.enum(['', 'Male', 'Female', 'Other', 'Prefer not to say']).optional().default(''),
  location: z.string().trim().max(120).optional().default(''),
  linkedinUrl: optionalUrl,
  portfolioUrl: optionalUrl,
  departmentId: z.string().min(1, 'Department is required'),
  jobId: z.string().min(1, 'Job position is required'),
  experienceLevel: z.enum(['Fresher', 'Junior', 'Mid-Level', 'Senior', 'Lead']).optional().default('Fresher'),
  skills: z
    .union([z.array(z.string().trim()), z.string()])
    .optional()
    .transform((val) => {
      if (!val) return [];
      if (Array.isArray(val)) return val.filter(Boolean);
      return val.split(',').map((s) => s.trim()).filter(Boolean);
    }),
  education: z.string().trim().max(200).optional().default(''),
  coverNote: z.string().trim().max(2000).optional().default(''),
  assignedRecruiterId: z.string().optional().nullable(),
  appliedAt: z.string().optional(),
  notes: z.string().trim().max(2000).optional().default(''),
  stage: z.enum(CANDIDATE_STAGES).optional().default('Applied'),
  sendWelcomeEmail: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((v) => v === true || v === 'true'),
});

export const updateCandidateSchema = createCandidateSchema.partial();

export const updateCandidateStageSchema = z.object({
  stage: z.enum(CANDIDATE_STAGES),
  notes: z.string().trim().max(1000).optional(),
});

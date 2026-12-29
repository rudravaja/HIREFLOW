import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required').transform((v) => v.toLowerCase()),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  portal: z.enum(['main', 'intern_portal']).optional(),
  portalRole: z.enum(['guide', 'mentor', 'intern']).optional(),
});

export const verifyLoginOtpSchema = z.object({
  challengeToken: z.string().trim().min(32, 'Invalid login verification session'),
  otp: z.string().trim().regex(/^\d{6}$/, 'Enter a valid 6-digit verification code'),
});

export const resendLoginOtpSchema = z.object({
  challengeToken: z.string().trim().min(32, 'Invalid login verification session'),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters'),
});

export const updateProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(100)
    .regex(/^[A-Za-z\s]+$/, 'Name can only contain alphabets and spaces')
    .optional(),
  designation: z.string().trim().max(100).optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').transform((v) => v.toLowerCase()),
});

export const verifyForgotPasswordOtpSchema = z.object({
  challengeToken: z.string().trim().min(32, 'Invalid password reset session'),
  otp: z.string().trim().regex(/^\d{6}$/, 'Enter a valid 6-digit verification code'),
});

export const resendForgotPasswordOtpSchema = z.object({
  challengeToken: z.string().trim().min(32, 'Invalid password reset session'),
});

export const resetForgotPasswordSchema = z.object({
  resetToken: z.string().trim().min(32, 'Invalid or expired reset authorization'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters'),
});

export const setPasswordWithTokenSchema = z.object({
  token: z.string().trim().min(32, 'Invalid or expired activation link'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

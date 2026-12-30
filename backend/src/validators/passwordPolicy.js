import { z } from 'zod';

export const PASSWORD_RULE_MESSAGE =
  'Password must be at least 8 characters and include at least one uppercase letter (A-Z), one lowercase letter (a-z), one number (0-9), and one special character (e.g. @, #, $, %, !, &, *).';

export const getPasswordChecks = (value = '') => {
  const s = String(value);
  const minLength = s.length >= 8;
  const hasUpper = /[A-Z]/.test(s);
  const hasLower = /[a-z]/.test(s);
  const hasNumber = /[0-9]/.test(s);
  const hasSpecial = /[^A-Za-z0-9]/.test(s);
  return {
    minLength,
    hasUpper,
    hasLower,
    hasNumber,
    hasSpecial,
    isValid: minLength && hasUpper && hasLower && hasNumber && hasSpecial,
  };
};

export const getPasswordValidationError = (value = '') => {
  const checks = getPasswordChecks(value);
  if (checks.isValid) return null;
  const missing = [];
  if (!checks.minLength) missing.push('at least 8 characters');
  if (!checks.hasUpper) missing.push('one uppercase letter (A-Z)');
  if (!checks.hasLower) missing.push('one lowercase letter (a-z)');
  if (!checks.hasNumber) missing.push('one number (0-9)');
  if (!checks.hasSpecial) missing.push('one special character (e.g. @, #, $, %, !, &, *)');
  return `Password must contain ${missing.join(', ')}.`;
};

export const isValidPassword = (value = '') => getPasswordChecks(value).isValid;

export const passwordSchema = z
  .string()
  .max(64, 'Password is too long (maximum 64 characters)')
  .superRefine((val, ctx) => {
    const err = getPasswordValidationError(val);
    if (err) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: err,
      });
    }
  });

export const optionalPasswordSchema = z
  .string()
  .trim()
  .max(64, 'Password is too long (maximum 64 characters)')
  .superRefine((val, ctx) => {
    if (val === '') return;
    const err = getPasswordValidationError(val);
    if (err) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: err,
      });
    }
  })
  .optional()
  .or(z.literal(''));

export const PASSWORD_RULE_MESSAGE =
  'Password must be at least 8 characters and include at least one uppercase letter (A-Z), one lowercase letter (a-z), one number (0-9), and one special character (e.g. @, #, $, %, !, &, *).';

export const PASSWORD_HINT =
  'Min 8 characters, with uppercase, lowercase, number, and special character.';

export const getPasswordChecks = (value = '') => {
  const s = String(value || '');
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

export const validatePassword = (value = '') => {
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

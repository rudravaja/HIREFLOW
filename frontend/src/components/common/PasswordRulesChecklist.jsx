import { Check, Circle } from 'lucide-react';
import { getPasswordChecks } from '../../utils/passwordPolicy';

export const PasswordRulesChecklist = ({ password = '', optional = false }) => {
  const value = String(password || '');
  if (optional && !value.trim()) {
    return (
      <p className="mt-1.5 text-[11px] text-slate-500 dark:text-[#A1A1AA]">
        Leave empty to auto-generate, or use 8+ characters with uppercase, lowercase, number, and special character.
      </p>
    );
  }

  const { minLength, hasUpper, hasLower, hasNumber, hasSpecial } = getPasswordChecks(value);

  const RuleRow = ({ ok, label }) => (
    <div
      className={`flex items-center gap-1.5 text-[11px] transition-colors ${
        ok
          ? 'text-emerald-600 dark:text-emerald-400'
          : 'text-slate-500 dark:text-[#A1A1AA]'
      }`}
    >
      {ok ? (
        <Check className="h-3 w-3 shrink-0" />
      ) : (
        <Circle className="h-3 w-3 shrink-0 opacity-50" />
      )}
      <span>{label}</span>
    </div>
  );

  return (
    <div className="mt-2 rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2 dark:border-[#27272A] dark:bg-[#18181B]/70">
      <div className="grid grid-cols-1 gap-y-1 sm:grid-cols-2 sm:gap-x-3">
        <RuleRow ok={minLength} label="At least 8 characters" />
        <RuleRow ok={hasUpper} label="One uppercase letter (A-Z)" />
        <RuleRow ok={hasLower} label="One lowercase letter (a-z)" />
        <RuleRow ok={hasNumber} label="One number (0-9)" />
        <RuleRow ok={hasSpecial} label="One special character (@, #, $, !, ...)" />
      </div>
    </div>
  );
};

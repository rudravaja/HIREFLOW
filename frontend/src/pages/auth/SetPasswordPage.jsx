import { useEffect, useState } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Lock, Eye, EyeOff, ShieldCheck, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { validatePassword } from '../../utils/passwordPolicy';
import { PasswordRulesChecklist } from '../../components/common/PasswordRulesChecklist';

export const SetPasswordPage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token') || '';

  const [verifying, setVerifying] = useState(true);
  const [inviteInfo, setInviteInfo] = useState(null);
  const [tokenError, setTokenError] = useState('');

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;
    const verify = async () => {
      if (!token || token.length < 32) {
        if (active) {
          setTokenError('Invalid or missing activation link. Please request a new invitation from HR Admin.');
          setVerifying(false);
        }
        return;
      }
      try {
        const { data } = await api.get(`/auth/verify-activation-token?token=${encodeURIComponent(token)}`);
        if (active) {
          setInviteInfo(data?.data || null);
        }
      } catch (err) {
        if (active) {
          setTokenError(getErrorMessage(err, 'This activation link is invalid or has expired.'));
        }
      } finally {
        if (active) setVerifying(false);
      }
    };
    verify();
    return () => {
      active = false;
    };
  }, [token]);

  const targetLoginPath = (() => {
    const roles = inviteInfo?.roles || [];
    if (roles.includes('mentor')) return '/intern-management/login/mentor';
    if (roles.includes('guide')) return '/intern-management/login/guide';
    if (roles.includes('intern')) return '/intern-management/login/intern';
    return '/admin/login';
  })();

  const handleSubmit = async (e) => {
    e.preventDefault();
    const pwdError = validatePassword(password);
    if (pwdError) {
      toast.error(pwdError);
      return;
    }
    if (password !== confirmPassword) {
      toast.error('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await api.post('/auth/set-password', { token, password });
      setDone(true);
      toast.success('Account activated! You can now sign in.');
      setTimeout(() => navigate(targetLoginPath, { replace: true }), 1800);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to set password.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4 py-12 dark:bg-[#09090B]">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-md">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F1F5F9]">
            Activate Your Account
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-[#A1A1AA]">
            Set your own secure password to start using HireFlow
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm dark:border-[#27272A] dark:bg-[#121215]">
          {verifying ? (
            <div className="flex flex-col items-center gap-3 py-8">
              <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
              <p className="text-xs text-slate-500">Verifying your invitation link...</p>
            </div>
          ) : tokenError ? (
            <div className="space-y-4 text-center">
              <AlertCircle className="mx-auto h-10 w-10 text-rose-500" />
              <p className="text-sm font-medium text-rose-600 dark:text-rose-400">{tokenError}</p>
              <Link
                to="/intern-management"
                className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
              >
                Go to Portal Login
              </Link>
            </div>
          ) : done ? (
            <div className="space-y-4 py-4 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Password Set Successfully!
              </p>
              <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
                Redirecting you to the login page...
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {inviteInfo && (
                <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 p-3 text-xs text-indigo-900 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-200">
                  <p>
                    <strong>Name:</strong> {inviteInfo.name}
                  </p>
                  <p className="mt-0.5">
                    <strong>Email:</strong> {inviteInfo.email}
                  </p>
                  <p className="mt-0.5">
                    <strong>Role(s):</strong>{' '}
                    {(inviteInfo.roles || [])
                      .map((r) => r.charAt(0).toUpperCase() + r.slice(1))
                      .join(', ')}
                  </p>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-zinc-300">
                  New Password <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-10 text-sm text-slate-900 dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <PasswordRulesChecklist password={password} />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-zinc-300">
                  Confirm Password <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                  />
                </div>
                {confirmPassword && password !== confirmPassword && (
                  <p className="mt-1 text-xs text-rose-500">Passwords do not match.</p>
                )}
              </div>

              <button
                type="submit"
                disabled={
                  submitting ||
                  Boolean(validatePassword(password)) ||
                  !confirmPassword ||
                  password !== confirmPassword
                }
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Activating Account...
                  </>
                ) : (
                  'Set Password & Activate Account'
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

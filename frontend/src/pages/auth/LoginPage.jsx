import { useState, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Lock, Mail, ArrowRight, Eye, EyeOff, Loader2, ShieldCheck, Briefcase, UserCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getErrorMessage } from '../../services/api';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

const ROLE_TABS = [
  { key: 'admin', label: 'Admin', icon: ShieldCheck },
  { key: 'recruiter', label: 'Recruiter', icon: Briefcase },
  { key: 'interviewer', label: 'Interviewer', icon: UserCheck },
];

export const LoginPage = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [selectedRole, setSelectedRole] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const submittingRef = useRef(false);

  const {
    register,
    handleSubmit,
    getValues,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(loginSchema),
  });

  const handleSelectRole = (roleKey) => {
    setSelectedRole(roleKey);
    setShowPassword(false);
    reset({ email: '', password: '' });
  };

  const onSubmit = async (values) => {
    if (!selectedRole) {
      toast.error('Please select your role first (Admin, Recruiter, or Interviewer).');
      return;
    }
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const res = await login({ ...values, portal: 'main', mainRole: selectedRole });
      sessionStorage.setItem('hf_main_selected_role', selectedRole);
      if (res?.requiresOtp) {
        const challengePayload = { ...res, selectedRole };
        sessionStorage.setItem('hf_login_otp', JSON.stringify(challengePayload));
        toast.success(`Verification code sent to ${res.maskedEmail}`);
        navigate('/verify-otp', { state: challengePayload, replace: true });
        return;
      }
      if (res?.user) {
        toast.success(`Welcome back, ${res.user.name}`);
        navigate('/admin/dashboard', { replace: true });
      }
    } catch (err) {
      toast.error(getErrorMessage(err, 'Invalid credentials'));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const activeRoleMeta = ROLE_TABS.find((t) => t.key === selectedRole);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4 py-12 dark:bg-[#09090B]">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600 text-lg font-bold text-white shadow-md">
            HF
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F1F5F9]">
            Sign in to HireFlow
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-[#A1A1AA]">
            Select your role below to continue
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm dark:border-[#27272A] dark:bg-[#121215] dark:shadow-2xl dark:shadow-black/40">
          {/* Step 1: Select Role */}
          <div className="mb-5">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Choose Role
            </p>
            <div className="grid grid-cols-3 gap-2">
              {ROLE_TABS.map(({ key, label, icon: Icon }) => {
                const active = selectedRole === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleSelectRole(key)}
                    className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border px-2 py-2.5 text-xs font-semibold transition ${
                      active
                        ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/60 dark:border-[#27272A] dark:bg-[#18181B] dark:text-slate-200 dark:hover:border-indigo-500/50 dark:hover:bg-indigo-500/10'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Enter Email & Password after choosing role */}
          {!selectedRole ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center text-xs text-slate-500 dark:border-[#27272A] dark:bg-[#18181B]/50 dark:text-slate-400">
              Click <strong>Admin</strong>, <strong>Recruiter</strong>, or{' '}
              <strong>Interviewer</strong> above to enter your login ID and password.
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Work Email ({activeRoleMeta?.label})
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    autoFocus
                    placeholder={`Enter ${activeRoleMeta?.label.toLowerCase()} email`}
                    {...register('email')}
                    className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
                  />
                </div>
                {errors.email && (
                  <p className="mt-1 text-xs text-rose-500">{errors.email.message}</p>
                )}
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Password
                  </label>
                  <Link
                    to="/forgot-password"
                    state={{ returnTo: '/admin/login', email: getValues('email') || '' }}
                    className="text-xs font-medium text-indigo-600 transition hover:text-indigo-700 dark:text-[#818CF8] dark:hover:text-indigo-300"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    {...register('password')}
                    className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-10 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-600 dark:hover:text-slate-200"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.password && (
                  <p className="mt-1 text-xs text-rose-500">{errors.password.message}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Signing In...</span>
                  </>
                ) : (
                  <>
                    <span>Sign In as {activeRoleMeta?.label}</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

import { useState, useRef, useEffect } from 'react';
import { useParams, useNavigate, Link, Navigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Shield,
  Users,
  GraduationCap,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowLeft,
  ArrowRight,
  Loader2,
  ShieldCheck,
  RefreshCw,
  Sun,
  Moon,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { getErrorMessage } from '../../services/api';

const ROLE_CONFIG = {
  guide: {
    title: 'Guide Login',
    subtitle: 'Sign in with your Guide or HR Admin account to monitor mentors, interns, and reports.',
    icon: Shield,
    accentBg: 'bg-purple-600',
    redirect: '/intern-management/guide/dashboard',
  },
  mentor: {
    title: 'Mentor Login',
    subtitle: 'Sign in with your Mentor account to assign tasks, review submissions, and rate interns.',
    icon: Users,
    accentBg: 'bg-emerald-600',
    redirect: '/intern-management/mentor/dashboard',
  },
  intern: {
    title: 'Intern Login',
    subtitle: 'Sign in with your Intern account to view tasks, submit deliverables, and write daily logs.',
    icon: GraduationCap,
    accentBg: 'bg-indigo-600',
    redirect: '/intern-management/intern/dashboard',
  },
};

export const InternManagementLoginPage = () => {
  const { portalRole } = useParams();
  const navigate = useNavigate();
  const { login, verifyLoginOtp, resendLoginOtp } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const config = ROLE_CONFIG[portalRole];
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Inline OTP step
  const [challenge, setChallenge] = useState(null);
  const [digits, setDigits] = useState(Array(6).fill(''));
  const [cooldown, setCooldown] = useState(0);
  const [resending, setResending] = useState(false);
  const inputRefs = useRef([]);

  useEffect(() => {
    if (challenge) inputRefs.current[0]?.focus();
  }, [challenge]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => (c > 1 ? c - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  if (!config) {
    return <Navigate to="/intern-management" replace />;
  }

  const Icon = config.icon;

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!email.trim() || password.length < 6) {
      setErrorMsg('Enter a valid email and password (minimum 6 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await login({ email: email.trim(), password, portalRole });
      if (res?.requiresOtp) {
        setChallenge(res);
        setCooldown(res.resendCooldownSeconds || 45);
        toast.success(`Verification code sent to ${res.maskedEmail}`);
        return;
      }
      if (res?.user) {
        if (res.user.role === 'intern' && res.user.mustChangePassword) {
          toast.info('Please set a new password before opening your dashboard.');
          navigate('/intern-management/intern/change-password', { replace: true });
          return;
        }
        toast.success(`Welcome back, ${res.user.name}`);
        navigate(config.redirect, { replace: true });
      }
    } catch (err) {
      const msg = getErrorMessage(err, 'Invalid credentials or unauthorized role');
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleOtpChange = (index, val) => {
    const clean = val.replace(/\D/g, '');
    setErrorMsg('');
    if (!clean) {
      const next = [...digits];
      next[index] = '';
      setDigits(next);
      return;
    }
    if (clean.length > 1) {
      const chars = clean.slice(0, 6).split('');
      const next = Array(6).fill('');
      chars.forEach((c, i) => (next[i] = c));
      setDigits(next);
      inputRefs.current[Math.min(chars.length, 5)]?.focus();
      return;
    }
    const next = [...digits];
    next[index] = clean;
    setDigits(next);
    if (index < 5) inputRefs.current[index + 1]?.focus();
  };

  const handleOtpVerify = async (e) => {
    e.preventDefault();
    const otp = digits.join('');
    if (otp.length !== 6) {
      setErrorMsg('Please enter all 6 digits of your verification code.');
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      const verifiedUser = await verifyLoginOtp({
        challengeToken: challenge.challengeToken,
        otp,
        portal: 'intern_portal',
        portalRole,
      });
      if (verifiedUser.role === 'intern' && verifiedUser.mustChangePassword) {
        toast.info('Please change your temporary password to continue.');
        navigate('/intern-management/intern/change-password', { replace: true });
        return;
      }
      toast.success(`Welcome back, ${verifiedUser.name}`);
      navigate(config.redirect, { replace: true });
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Invalid or expired verification code'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || resending) return;
    setResending(true);
    setErrorMsg('');
    try {
      const next = await resendLoginOtp({
        challengeToken: challenge.challengeToken,
        portal: 'intern_portal',
        portalRole,
      });
      setChallenge(next);
      setCooldown(next.resendCooldownSeconds || 45);
      setDigits(Array(6).fill(''));
      inputRefs.current[0]?.focus();
      toast.success(`New code sent to ${next.maskedEmail}`);
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Failed to resend code'));
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4 py-12 dark:bg-[#09090B]">
      <button
        type="button"
        onClick={(e) => toggleTheme(e)}
        aria-label="Toggle theme"
        className="fixed right-5 top-5 flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-xs transition hover:bg-slate-50 hover:text-slate-900 dark:border-[#27272A] dark:bg-[#121215] dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#F1F5F9]"
      >
        {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <div className={`mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-md ${config.accentBg}`}>
            <Icon className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F1F5F9]">{config.title}</h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-[#A1A1AA]">{config.subtitle}</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm dark:border-[#27272A] dark:bg-[#121215]">
          {errorMsg && (
            <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              {errorMsg}
            </div>
          )}

          {!challenge ? (
            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-zinc-300">Registered Email</label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">Password</label>
                  <Link
                    to="/forgot-password"
                    state={{ returnTo: `/intern-management/login/${portalRole}`, email }}
                    className="text-xs font-medium text-indigo-600 transition hover:text-indigo-700 dark:text-[#818CF8] dark:hover:text-indigo-300"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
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
              </div>

              <button
                type="submit"
                disabled={submitting}
                className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium text-white transition disabled:opacity-60 ${config.accentBg}`}
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Authenticating...
                  </>
                ) : (
                  <>
                    Sign In <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleOtpVerify} className="space-y-4">
              <div className="text-center">
                <ShieldCheck className="mx-auto h-8 w-8 text-indigo-500" />
                <p className="mt-2 text-xs text-slate-600 dark:text-zinc-400">
                  Enter the 6-digit verification code sent to <strong>{challenge.maskedEmail}</strong>
                </p>
              </div>
              <div className="flex justify-center gap-2">
                {digits.map((d, idx) => (
                  <input
                    key={idx}
                    ref={(el) => (inputRefs.current[idx] = el)}
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={d}
                    onChange={(e) => handleOtpChange(idx, e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Backspace' && !digits[idx] && idx > 0) {
                        inputRefs.current[idx - 1]?.focus();
                      }
                    }}
                    className="h-11 w-10 rounded-lg border border-slate-200 bg-white text-center text-base font-bold text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                  />
                ))}
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Verify & Open Dashboard'}
              </button>
              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setChallenge(null);
                    setDigits(Array(6).fill(''));
                  }}
                  className="text-slate-500 hover:underline"
                >
                  Change email
                </button>
                <button
                  type="button"
                  disabled={cooldown > 0 || resending}
                  onClick={handleResend}
                  className="inline-flex items-center gap-1 font-medium text-indigo-600 disabled:text-slate-400 dark:text-indigo-400"
                >
                  <RefreshCw className="h-3 w-3" /> {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend OTP'}
                </button>
              </div>
            </form>
          )}

          <div className="mt-5 border-t border-slate-100 pt-4 text-center dark:border-[#27272A]">
            <Link
              to="/intern-management"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-indigo-600 dark:text-zinc-400"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Role Selection
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

import { useState, useRef, useEffect } from 'react';
import { useLocation, useNavigate, Navigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ShieldCheck, ArrowLeft, Loader2, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getErrorMessage } from '../../services/api';

const OTP_LENGTH = 6;

const readStoredChallenge = () => {
  try {
    const raw = sessionStorage.getItem('hf_login_otp');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const getDashboardForUser = (u) => {
  if (!u) return '/admin/login';
  if (u.portal === 'intern_portal') {
    if (u.role === 'mentor') return '/intern-management/mentor/dashboard';
    if (u.role === 'intern') return '/intern-management/intern/dashboard';
    if (u.role === 'guide') return '/intern-management/guide/dashboard';
    return '/intern-management';
  }
  return '/admin/dashboard';
};

export const VerifyOtpPage = () => {
  const { getPortalUser, isPortalLoading, verifyLoginOtp, resendLoginOtp } = useAuth();
  const mainUser = getPortalUser('main');
  const mainLoading = isPortalLoading('main');
  const location = useLocation();
  const navigate = useNavigate();

  const [challenge, setChallenge] = useState(() => location.state || readStoredChallenge());
  const [digits, setDigits] = useState(Array(OTP_LENGTH).fill(''));
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [cooldown, setCooldown] = useState(() => challenge?.resendCooldownSeconds || 45);

  const inputRefs = useRef([]);
  const verifiedRef = useRef(false);

  useEffect(() => {
    inputRefs.current[0]?.focus();
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const mainRoles = Array.isArray(mainUser?.roles) && mainUser.roles.length > 0 ? mainUser.roles : [mainUser?.role];
  if (
    !verifiedRef.current &&
    !mainLoading &&
    mainUser &&
    mainRoles.some((r) => ['admin', 'recruiter', 'interviewer'].includes(r)) &&
    (!challenge?.portal || challenge.portal === 'main')
  ) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  if (!challenge?.challengeToken) {
    return <Navigate to="/admin/login" replace />;
  }

  const otpValue = digits.join('');

  const handleChange = (index, val) => {
    const clean = val.replace(/\D/g, '');
    setErrorMsg('');

    if (!clean) {
      const next = [...digits];
      next[index] = '';
      setDigits(next);
      return;
    }

    if (clean.length > 1) {
      const chars = clean.slice(0, OTP_LENGTH).split('');
      const next = Array(OTP_LENGTH).fill('');
      chars.forEach((ch, idx) => {
        next[idx] = ch;
      });
      setDigits(next);
      const focusIdx = Math.min(chars.length, OTP_LENGTH - 1);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...digits];
    next[index] = clean;
    setDigits(next);
    if (index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace') {
      if (digits[index]) {
        const next = [...digits];
        next[index] = '';
        setDigits(next);
      } else if (index > 0) {
        const next = [...digits];
        next[index - 1] = '';
        setDigits(next);
        inputRefs.current[index - 1]?.focus();
      }
      e.preventDefault();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasted = (e.clipboardData.getData('text') || '').replace(/\D/g, '').slice(0, OTP_LENGTH);
    if (!pasted) return;
    setErrorMsg('');
    const next = Array(OTP_LENGTH).fill('');
    pasted.split('').forEach((ch, i) => {
      next[i] = ch;
    });
    setDigits(next);
    const focusIdx = Math.min(pasted.length - 1, OTP_LENGTH - 1);
    inputRefs.current[Math.max(0, focusIdx)]?.focus();
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    if (otpValue.length !== OTP_LENGTH) {
      setErrorMsg('Please enter all 6 digits of your verification code.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      verifiedRef.current = true;
      const verifiedUser = await verifyLoginOtp({
        challengeToken: challenge.challengeToken,
        otp: otpValue,
        portal: challenge.portal || 'main',
        portalRole: challenge.selectedRole || undefined,
      });
      if (challenge?.selectedRole) {
        sessionStorage.setItem('hf_main_selected_role', challenge.selectedRole);
      }
      sessionStorage.removeItem('hf_login_otp');
      toast.success(`Welcome back, ${verifiedUser.name}`);
      const target = getDashboardForUser(verifiedUser);
      navigate(target, { replace: true });
    } catch (err) {
      verifiedRef.current = false;
      const msg = getErrorMessage(err, 'Invalid or expired verification code');
      setErrorMsg(msg);
      if (err?.response?.status === 401 || err?.response?.status === 429) {
        if (/sign in again/i.test(msg)) {
          sessionStorage.removeItem('hf_login_otp');
        }
      }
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
        portal: challenge.portal || 'main',
      });
      setChallenge(next);
      sessionStorage.setItem('hf_login_otp', JSON.stringify(next));
      setCooldown(next.resendCooldownSeconds || 45);
      setDigits(Array(OTP_LENGTH).fill(''));
      inputRefs.current[0]?.focus();
      toast.success(`A new verification code was sent to ${next.maskedEmail}`);
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to resend verification code');
      setErrorMsg(msg);
      if (err?.response?.status === 401) {
        sessionStorage.removeItem('hf_login_otp');
        navigate('/login', { replace: true });
      }
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4 py-12 dark:bg-[#09090B]">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-md dark:bg-[#818CF8] dark:text-[#09090B]">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-[#F1F5F9]">
            Two-Step Verification
          </h1>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-[#A1A1AA]">
            Enter the 6-digit code sent to{' '}
            <span className="font-medium text-slate-800 dark:text-[#F1F5F9]">
              {challenge.maskedEmail}
            </span>
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm dark:border-[#27272A] dark:bg-[#121215] dark:shadow-2xl dark:shadow-black/40">
          <form onSubmit={handleVerify} className="space-y-5">
            <div>
              <label className="mb-3 block text-center text-xs font-medium text-slate-600 dark:text-[#A1A1AA]">
                6-Digit Verification Code (expires in 5 minutes)
              </label>
              <div className="flex justify-center gap-2 sm:gap-2.5" onPaste={handlePaste}>
                {digits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      inputRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handleChange(idx, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(idx, e)}
                    aria-label={`OTP digit ${idx + 1}`}
                    className="h-12 w-11 rounded-xl border border-slate-200 bg-white text-center font-mono text-lg font-semibold text-slate-900 tabular-nums transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:focus:border-[#818CF8] sm:h-13 sm:w-12"
                  />
                ))}
              </div>
              {errorMsg && (
                <p className="mt-3 text-center text-xs font-medium text-rose-500">{errorMsg}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting || otpValue.length !== OTP_LENGTH}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{submitting ? 'Verifying...' : 'Verify OTP & Sign In'}</span>
            </button>
          </form>

          <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-xs dark:border-[#27272A]">
            <button
              type="button"
              onClick={() => {
                sessionStorage.removeItem('hf_login_otp');
                navigate('/login', { replace: true });
              }}
              className="inline-flex items-center gap-1.5 font-medium text-slate-500 transition hover:text-slate-800 dark:text-[#A1A1AA] dark:hover:text-[#F1F5F9]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Sign In</span>
            </button>

            <button
              type="button"
              onClick={handleResend}
              disabled={cooldown > 0 || resending}
              className="inline-flex items-center gap-1.5 font-medium text-indigo-600 transition hover:underline disabled:cursor-not-allowed disabled:opacity-50 dark:text-[#818CF8]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${resending ? 'animate-spin' : ''}`} />
              <span>
                {resending
                  ? 'Sending...'
                  : cooldown > 0
                    ? `Resend in ${cooldown}s`
                    : 'Resend OTP'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

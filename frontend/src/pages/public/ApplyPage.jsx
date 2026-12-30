import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  ArrowLeft,
  Briefcase,
  GraduationCap,
  MapPin,
  Building2,
  UploadCloud,
  CheckCircle2,
  Sun,
  Moon,
  FileText,
  ShieldCheck,
  Loader2,
  MailCheck,
  AlertCircle,
} from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useTheme } from '../../context/ThemeContext';
import { useParticleAnimation } from '../../hooks/useParticleAnimation';
import { Select } from '../../components/common/Select';
import { ResumeDropzone } from '../../components/common/ResumeDropzone';

const applySchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name is required')
    .regex(/^[A-Za-z\s]+$/, 'Full name can only contain letters and spaces'),
  email: z.string().trim().email('Valid email address is required'),
  phone: z
    .string()
    .trim()
    .regex(/^\d{10}$/, 'Mobile number must be exactly 10 digits'),
  location: z.string().trim().min(2, 'Current location is required'),
  education: z.string().trim().min(2, 'Highest education is required'),
  college: z.string().trim().max(200).optional(),
  skills: z.string().trim().min(2, 'Please list your key skills'),
  experienceLevel: z.enum(['Fresher', 'Junior', 'Mid-Level', 'Senior', 'Lead']).optional(),
  availability: z.string().trim().max(120).optional(),
  coverNote: z.string().trim().max(2000).optional(),
  website: z.string().optional(),
});

export const ApplyPage = () => {
  const { jobId } = useParams();
  const { theme, toggleTheme } = useTheme();
  const { triggerParticles, isAnimating: isSuccessAnimating, ParticleOverlay } = useParticleAnimation();
  const [resumeFile, setResumeFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [confirmation, setConfirmation] = useState(null);

  const [emailCheck, setEmailCheck] = useState({
    checking: false,
    valid: false,
    message: '',
    checkedEmail: '',
  });
  const [otpStage, setOtpStage] = useState('idle'); // 'idle' | 'sending' | 'sent' | 'verifying' | 'verified'
  const [verifiedEmail, setVerifiedEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpError, setOtpError] = useState('');
  const [cooldown, setCooldown] = useState(0);

  const { data: job, isLoading, isError } = useQuery({
    queryKey: ['public-job', jobId],
    queryFn: async () => (await api.get(`/public/jobs/${jobId}`)).data.data,
  });

  const draftKey = `hf_apply_draft_${jobId}`;

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(applySchema),
    defaultValues: (() => {
      try {
        const saved = sessionStorage.getItem(draftKey);
        if (saved) {
          const parsed = JSON.parse(saved);
          return {
            experienceLevel: 'Fresher',
            availability: 'Immediate',
            ...parsed,
          };
        }
      } catch {
        // ignore invalid stored draft
      }
      return {
        experienceLevel: 'Fresher',
        availability: 'Immediate',
      };
    })(),
  });

  // Persist application form draft across page refreshes
  useEffect(() => {
    const subscription = watch((values) => {
      try {
        const { website, ...draft } = values;
        sessionStorage.setItem(draftKey, JSON.stringify(draft));
      } catch {
        // ignore storage quota errors
      }
    });
    return () => subscription.unsubscribe();
  }, [watch, draftKey]);

  const watchEmail = (watch('email') || '').trim().toLowerCase();
  const isEmailVerified = otpStage === 'verified' && Boolean(watchEmail) && verifiedEmail === watchEmail;

  // Cooldown timer for Resend OTP
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  // Invalidate verification if user changes email after verifying or sending OTP
  useEffect(() => {
    if (verifiedEmail && watchEmail !== verifiedEmail) {
      setVerifiedEmail('');
      setOtpStage('idle');
      setOtpCode('');
      setOtpError('');
    } else if (otpStage === 'sent' && emailCheck.checkedEmail && watchEmail !== emailCheck.checkedEmail) {
      setOtpStage('idle');
      setOtpCode('');
      setOtpError('');
    }
  }, [watchEmail, verifiedEmail, otpStage, emailCheck.checkedEmail]);

  // Real-time debounced email format + DNS MX validation
  useEffect(() => {
    if (!watchEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(watchEmail)) {
      setEmailCheck({ checking: false, valid: false, message: '', checkedEmail: '' });
      return;
    }
    let cancelled = false;
    setEmailCheck((prev) => ({ ...prev, checking: true, message: '' }));
    const timer = setTimeout(async () => {
      try {
        const res = await api.post('/email-verification/validate', { email: watchEmail });
        if (cancelled) return;
        const data = res.data.data;
        setEmailCheck({
          checking: false,
          valid: Boolean(data.valid),
          message: data.message || '',
          checkedEmail: watchEmail,
        });
      } catch (err) {
        if (cancelled) return;
        setEmailCheck({
          checking: false,
          valid: false,
          message: getErrorMessage(err, 'Unable to validate email domain'),
          checkedEmail: watchEmail,
        });
      }
    }, 450);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [watchEmail]);

  const handleSendOtp = async (isResend = false) => {
    if (!watchEmail || !emailCheck.valid) return;
    setOtpError('');
    setOtpStage('sending');
    try {
      const endpoint = isResend ? '/email-verification/resend-otp' : '/email-verification/send-otp';
      const res = await api.post(endpoint, { email: watchEmail });
      setOtpStage('sent');
      setCooldown(res.data?.data?.resendCooldownSeconds || 60);
      setOtpCode('');
      toast.success(isResend ? 'New verification code sent' : 'Verification code sent to your email');
    } catch (err) {
      setOtpStage(isResend ? 'sent' : 'idle');
      const msg = getErrorMessage(err, 'Failed to send verification code');
      setOtpError(msg);
      toast.error(msg);
    }
  };

  const handleVerifyOtp = async () => {
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setOtpError('Please enter the 6-digit verification code.');
      return;
    }
    setOtpError('');
    setOtpStage('verifying');
    try {
      await api.post('/email-verification/verify-otp', {
        email: watchEmail,
        otp: otpCode.trim(),
      });
      setOtpStage('verified');
      setVerifiedEmail(watchEmail);
      setOtpCode('');
      toast.success('Email verified successfully!');
    } catch (err) {
      setOtpStage('sent');
      setOtpError(getErrorMessage(err, 'Invalid or expired verification code'));
    }
  };

  const submitMutation = useMutation({
    mutationFn: async (values) => {
      if (!resumeFile) {
        throw new Error('Please upload your resume in PDF format');
      }
      const formData = new FormData();
      formData.append('jobId', job._id);
      formData.append('fullName', values.fullName);
      formData.append('email', values.email);
      formData.append('phone', values.phone);
      formData.append('location', values.location);
      formData.append('education', values.education);
      formData.append('college', values.college || '');
      formData.append('skills', values.skills);
      formData.append(
        'experienceLevel',
        job.employmentType === 'Internship' ? 'Fresher' : values.experienceLevel || 'Fresher'
      );
      formData.append('availability', values.availability || '');
      formData.append('coverNote', values.coverNote || '');
      formData.append('website', values.website || '');
      formData.append('resume', resumeFile);

      return (
        await api.post('/public/apply', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
      ).data;
    },
    onSuccess: (res) => {
      try {
        sessionStorage.removeItem(draftKey);
      } catch {
        // ignore
      }
      reset({
        fullName: '',
        email: '',
        phone: '',
        location: '',
        education: '',
        college: '',
        skills: '',
        experienceLevel: 'Fresher',
        availability: 'Immediate',
        coverNote: '',
        website: '',
      });
      setResumeFile(null);
      triggerParticles({
        mode: 'success',
        onMidpoint: () => {
          setConfirmation(res.data);
          toast.success('Application Submitted Successfully!');
        },
      });
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, err.message || 'Failed to submit application'));
    },
  });

  const onSubmit = (values) => {
    if (submitMutation.isPending || isSuccessAnimating) return;
    if (!isEmailVerified) {
      toast.error('Please verify your email address with the 6-digit OTP before submitting.');
      return;
    }
    if (!resumeFile) {
      setFileError('Please upload your PDF resume (max 5 MB)');
      return;
    }
    submitMutation.mutate(values);
  };

  const isInternship = job?.employmentType === 'Internship';

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 dark:bg-[#09090B] dark:text-[#F1F5F9]">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/90 backdrop-blur-md dark:border-[#27272A] dark:bg-[#0E0E11]/90">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link
            to="/careers"
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 transition hover:text-indigo-600 dark:text-[#A1A1AA] dark:hover:text-[#818CF8]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Careers</span>
          </Link>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={(e) => toggleTheme(e)}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 dark:border-[#27272A] dark:bg-[#121215] dark:text-[#A1A1AA] dark:hover:bg-[#18181B]"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <Link
              to="/careers"
              className="flex items-center gap-2"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-xs font-bold text-white">
                HF
              </div>
              <span className="hidden text-sm font-semibold sm:inline">HireFlow</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        {isLoading ? (
          <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-[#27272A] dark:bg-[#121215]" />
        ) : isError || !job ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-[#27272A] dark:bg-[#121215]">
            <Briefcase className="mx-auto h-10 w-10 text-slate-300 dark:text-[#52525B]" />
            <h1 className="mt-3 text-lg font-semibold">Opportunity Not Available</h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-[#A1A1AA]">
              This position may have been closed or is no longer accepting applications.
            </p>
            <Link
              to="/careers"
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              View Open Opportunities
            </Link>
          </div>
        ) : confirmation ? (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="mx-auto max-w-xl rounded-2xl border border-emerald-200/80 bg-white p-8 text-center shadow-sm dark:border-emerald-500/25 dark:bg-[#121215]"
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-500/30 dark:bg-[#34D399]/15 dark:text-[#34D399]">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <h1 className="mt-5 text-2xl font-semibold text-slate-900 dark:text-[#F1F5F9]">
              Application Submitted Successfully!
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-[#A1A1AA]">
              Your application has been received. Our recruitment team will review your application and contact you regarding the next steps.
            </p>
            <p className="mt-3 text-xs text-slate-500 dark:text-[#71717A]">
              Applicant: <strong className="text-slate-800 dark:text-[#F1F5F9]">{confirmation.fullName}</strong> ·{' '}
              <strong className="text-slate-800 dark:text-[#F1F5F9]">{confirmation.jobTitle}</strong> ({confirmation.departmentName})
            </p>

            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                to="/careers"
                className="rounded-lg bg-indigo-600 px-5 py-2.5 text-xs font-medium text-white transition hover:bg-indigo-700"
              >
                Browse More Opportunities
              </Link>
            </div>
          </motion.div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Opportunity Summary */}
            <aside className="space-y-4">
              <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215]">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    isInternship
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-[#34D399]/15 dark:text-[#34D399]'
                      : 'bg-indigo-50 text-indigo-700 dark:bg-[#818CF8]/15 dark:text-[#818CF8]'
                  }`}
                >
                  {isInternship ? (
                    <GraduationCap className="h-3.5 w-3.5" />
                  ) : (
                    <Briefcase className="h-3.5 w-3.5" />
                  )}
                  {isInternship ? 'Internship' : 'Job'} · {job.employmentType}
                </span>

                <h1 className="mt-3 text-xl font-semibold text-slate-900 dark:text-[#F1F5F9]">
                  {job.title}
                </h1>

                <div className="mt-3 space-y-2 text-xs text-slate-600 dark:text-[#A1A1AA]">
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-slate-400" />
                    <span>{job.departmentId?.name}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-slate-400" />
                    <span>{job.location || 'Onsite'}</span>
                  </div>
                </div>

                <p className="mt-4 whitespace-pre-line text-xs leading-relaxed text-slate-600 dark:text-[#A1A1AA]">
                  {job.description}
                </p>

                {job.requiredSkills?.length > 0 && (
                  <div className="mt-4 border-t border-slate-100 pt-4 dark:border-[#27272A]">
                    <p className="mb-2 text-xs font-medium text-slate-700 dark:text-[#F1F5F9]">
                      Required Skills
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {job.requiredSkills.map((s) => (
                        <span
                          key={s}
                          className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-[#18181B] dark:text-[#A1A1AA]"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </aside>

            {/* Application Form */}
            <section className="lg:col-span-2">
              <form
                onSubmit={handleSubmit(onSubmit)}
                className="space-y-4 rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-[#27272A] dark:bg-[#121215]"
              >
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-[#F1F5F9]">
                    Apply for {job.title}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-[#A1A1AA]">
                    Complete the form below. Fields marked with * are required.
                  </p>
                </div>

                {/* Honeypot anti-spam */}
                <input
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  className="hidden"
                  {...register('website')}
                />

                {/* Auto-filled Position Context */}
                <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200/70 bg-slate-50 p-3 text-xs dark:border-[#27272A] dark:bg-[#18181B] sm:grid-cols-3">
                  <div>
                    <span className="text-slate-400 dark:text-[#71717A]">Application Type</span>
                    <p className="mt-0.5 font-medium text-slate-800 dark:text-[#F1F5F9]">
                      {isInternship ? 'Internship' : 'Job'}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-400 dark:text-[#71717A]">Position Applied For</span>
                    <p className="mt-0.5 font-medium text-slate-800 dark:text-[#F1F5F9]">
                      {job.title}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-400 dark:text-[#71717A]">Department</span>
                    <p className="mt-0.5 font-medium text-slate-800 dark:text-[#F1F5F9]">
                      {job.departmentId?.name}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Full Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      {...register('fullName', {
                        onChange: (e) => {
                          e.target.value = e.target.value.replace(/[^A-Za-z\s]/g, '');
                        },
                      })}
                      placeholder="John Doe"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
                    />
                    {errors.fullName && (
                      <p className="mt-1 text-xs text-rose-500">{errors.fullName.message}</p>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Mobile Number <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      {...register('phone')}
                      onInput={(e) => {
                        e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10);
                      }}
                      placeholder="9876543210"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
                    />
                    {errors.phone && (
                      <p className="mt-1 text-xs text-rose-500">{errors.phone.message}</p>
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <div className="mb-1 flex items-center justify-between">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Email Address <span className="text-rose-500">*</span>
                      </label>
                      {isEmailVerified && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-600/15 dark:bg-[#34D399]/10 dark:text-[#34D399] dark:ring-[#34D399]/25">
                          <MailCheck className="h-3 w-3" /> Email Verified
                        </span>
                      )}
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <input
                        type="email"
                        {...register('email')}
                        placeholder="you@example.com"
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
                      />
                      {emailCheck.valid && !isEmailVerified && otpStage !== 'sent' && otpStage !== 'verifying' && (
                        <button
                          type="button"
                          onClick={() => handleSendOtp(false)}
                          disabled={otpStage === 'sending'}
                          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50 dark:bg-[#818CF8] dark:text-[#09090B] dark:hover:bg-indigo-400"
                        >
                          {otpStage === 'sending' ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <ShieldCheck className="h-3.5 w-3.5" />
                          )}
                          <span>{otpStage === 'sending' ? 'Sending...' : 'Send Verification Code'}</span>
                        </button>
                      )}
                    </div>
                    {errors.email && (
                      <p className="mt-1.5 text-xs text-rose-500">{errors.email.message}</p>
                    )}
                    {!errors.email && emailCheck.checking && (
                      <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-[#A1A1AA]">
                        <Loader2 className="h-3 w-3 animate-spin" /> Checking email domain &amp; MX records...
                      </p>
                    )}
                    {!errors.email &&
                      !emailCheck.checking &&
                      emailCheck.message &&
                      !isEmailVerified &&
                      (otpStage === 'idle' || !emailCheck.valid) && (
                        <p
                          className={`mt-1.5 flex items-center gap-1.5 text-xs ${
                            emailCheck.valid
                              ? 'text-emerald-600 dark:text-[#34D399]'
                              : 'text-rose-500'
                          }`}
                        >
                          {!emailCheck.valid && <AlertCircle className="h-3.5 w-3.5 shrink-0" />}
                          <span>{emailCheck.message}</span>
                        </p>
                      )}

                    {/* OTP Input Bar */}
                    {(otpStage === 'sent' || otpStage === 'verifying') && !isEmailVerified && (
                      <div className="mt-2.5 flex flex-col gap-3 rounded-xl border border-indigo-200/80 bg-indigo-50/50 p-3.5 dark:border-[#818CF8]/25 dark:bg-[#818CF8]/10 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-slate-800 dark:text-[#F1F5F9]">
                            Enter the 6-digit verification code sent to{' '}
                            <span className="font-semibold text-indigo-600 dark:text-[#818CF8]">
                              {watchEmail}
                            </span>
                          </p>
                          {otpError && <p className="mt-1 text-xs text-rose-500">{otpError}</p>}
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            value={otpCode}
                            onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                            placeholder="000000"
                            aria-label="6-digit OTP code"
                            className="w-28 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-center font-mono text-sm tracking-widest dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                          />
                          <button
                            type="button"
                            onClick={handleVerifyOtp}
                            disabled={otpStage === 'verifying' || otpCode.length !== 6}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-emerald-700 disabled:opacity-50"
                          >
                            {otpStage === 'verifying' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                            <span>{otpStage === 'verifying' ? 'Verifying...' : 'Verify OTP'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSendOtp(true)}
                            disabled={cooldown > 0 || otpStage === 'sending'}
                            className="whitespace-nowrap px-1 text-xs font-medium text-indigo-600 hover:underline disabled:cursor-not-allowed disabled:opacity-50 dark:text-[#818CF8]"
                          >
                            {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend OTP'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Current Location <span className="text-rose-500">*</span>
                    </label>
                    <input
                      {...register('location')}
                      placeholder="Ahmedabad, India"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
                    />
                    {errors.location && (
                      <p className="mt-1 text-xs text-rose-500">{errors.location.message}</p>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Highest Education <span className="text-rose-500">*</span>
                    </label>
                    <input
                      {...register('education')}
                      placeholder="e.g. B.Tech Computer Engineering"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
                    />
                    {errors.education && (
                      <p className="mt-1 text-xs text-rose-500">{errors.education.message}</p>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                      College / University
                    </label>
                    <input
                      {...register('college')}
                      placeholder="e.g. Gujarat Technological University"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
                    />
                  </div>

                  {!isInternship && (
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Experience
                      </label>
                      <Select
                        value={watch('experienceLevel') || 'Fresher'}
                        onChange={(v) =>
                          setValue('experienceLevel', v, { shouldValidate: true, shouldDirty: true })
                        }
                        options={[
                          { value: 'Fresher', label: 'Fresher' },
                          { value: 'Junior', label: 'Junior (1–2 yrs)' },
                          { value: 'Mid-Level', label: 'Mid-Level (3–5 yrs)' },
                          { value: 'Senior', label: 'Senior (5+ yrs)' },
                          { value: 'Lead', label: 'Lead' },
                        ]}
                      />
                    </div>
                  )}

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                      {isInternship ? 'Internship Availability' : 'Joining Availability'}
                    </label>
                    <Select
                      value={watch('availability') || 'Immediate'}
                      onChange={(v) =>
                        setValue('availability', v, { shouldValidate: true, shouldDirty: true })
                      }
                      options={[
                        'Immediate',
                        'Within 7 Days',
                        '15 Days',
                        '1 Month',
                        '2 Months',
                        '3 Months',
                      ]}
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Skills (comma separated) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    {...register('skills')}
                    placeholder="React, Node.js, MongoDB, Tailwind CSS"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
                  />
                  {errors.skills && (
                    <p className="mt-1 text-xs text-rose-500">{errors.skills.message}</p>
                  )}
                </div>

                <ResumeDropzone
                  file={resumeFile}
                  onFileSelect={setResumeFile}
                  error={fileError}
                  onError={setFileError}
                  label="Resume Upload (PDF only, max 5 MB)"
                  required
                />

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Cover Letter (optional)
                  </label>
                  <textarea
                    rows={3}
                    {...register('coverNote')}
                    placeholder="Briefly share why you're excited about this role..."
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
                  />
                </div>

                <div className="flex flex-col items-end gap-2 pt-2 sm:flex-row sm:items-center sm:justify-between">
                  {!isEmailVerified ? (
                    <p className="text-xs text-amber-600 dark:text-[#FBBF24]">
                      Verify your email with the 6-digit OTP to enable submission.
                    </p>
                  ) : (
                    <span />
                  )}
                  <button
                    type="submit"
                    disabled={submitMutation.isPending || !isEmailVerified}
                    className="rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#818CF8] dark:text-[#09090B] dark:hover:bg-indigo-400"
                  >
                    {submitMutation.isPending ? 'Submitting Application...' : 'Submit Application'}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}
      </main>
      {ParticleOverlay}
    </div>
  );
};

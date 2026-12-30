import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { Setting } from '../models/Setting.js';
import { EmailLog } from '../models/EmailLog.js';
import { notifyRoles } from './notificationService.js';

export const isEmailConfigured = Boolean(
  env.smtp.host && env.smtp.user && env.smtp.pass
);

let transporter = null;
let cachedEmailEnabled = { value: true, expiresAt: 0 };

const getTransporter = () => {
  if (!isEmailConfigured) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      pool: true,
      maxConnections: 3,
      maxMessages: 100,
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.port === 465,
      auth: {
        user: env.smtp.user,
        pass: env.smtp.pass,
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });
  }
  return transporter;
};

const PLACEHOLDER_DOMAINS = new Set([
  'hireflow.local',
  'test.local',
  'example.com',
  'example.org',
  'example.net',
  'localhost',
]);

export const isValidRecipientEmail = (email) => {
  const normalized = String(email ?? '').trim().toLowerCase();
  if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    return false;
  }
  const domain = normalized.split('@')[1];
  if (
    !domain ||
    PLACEHOLDER_DOMAINS.has(domain) ||
    domain.endsWith('.local') ||
    domain.endsWith('.test') ||
    domain.endsWith('.invalid')
  ) {
    return false;
  }
  if (normalized.startsWith('noreply@') || normalized.startsWith('no-reply@')) {
    return false;
  }
  return true;
};

export const resolveMeetingUrl = (_meetingPlatform, meetingLink) => {
  const trimmed = String(meetingLink ?? '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/[^\s]*)?$/i.test(trimmed)) return `https://${trimmed}`;
  return '';
};

export const formatDateTimeIST = (dateInput) => {
  const d = new Date(dateInput);
  return {
    date: d.toLocaleDateString('en-IN', {
      weekday: 'long',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      timeZone: 'Asia/Kolkata',
    }),
    time: d.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Kolkata',
    }),
  };
};

export const formatRangeIST = (startInput, endInput) => {
  const start = formatDateTimeIST(startInput);
  const end = formatDateTimeIST(endInput);
  return {
    dateStr: start.date,
    timeStr: `${start.time} – ${end.time} IST`,
  };
};

const extractEmailAddress = (value = '') => {
  const str = String(value || '').trim();
  const angleMatch = str.match(/<([^>]+)>/);
  return (angleMatch ? angleMatch[1] : str).trim().toLowerCase();
};

const isPlaceholderAddress = (address = '') => {
  const email = extractEmailAddress(address);
  if (!email || !email.includes('@')) return true;
  const domain = email.split('@')[1] || '';
  return (
    PLACEHOLDER_DOMAINS.has(domain) ||
    domain.endsWith('.local') ||
    domain.endsWith('.test') ||
    domain.endsWith('.invalid')
  );
};

const resolveSenderInfo = () => {
  const configuredFrom = String(env.smtp.from || '').trim();
  const smtpUser = String(env.smtp.user || '').trim();
  const fromEmail = extractEmailAddress(configuredFrom);

  // Align From address with authenticated SMTP user if SMTP_FROM is a placeholder domain
  if (isPlaceholderAddress(fromEmail) && smtpUser && !isPlaceholderAddress(smtpUser)) {
    const displayName = configuredFrom.includes('<')
      ? configuredFrom.split('<')[0].trim().replace(/^["']|["']$/g, '') || 'HireFlow'
      : 'HireFlow';
    return {
      from: `"${displayName}" <${smtpUser}>`,
      replyTo: smtpUser,
    };
  }

  return {
    from: configuredFrom || (smtpUser ? `"HireFlow" <${smtpUser}>` : 'HireFlow <noreply@hireflow.local>'),
    replyTo: !isPlaceholderAddress(fromEmail) ? fromEmail : smtpUser || undefined,
  };
};

const htmlToPlainText = (html = '') =>
  String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, '$2 ($1)')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

export const sendEmail = async ({
  to,
  subject,
  html,
  text,
  replyTo,
  eventType = 'SYSTEM',
  entityType = '',
  entityId = null,
  dedupeKey = undefined,
}) => {
  const normalizedTo = String(to ?? '').trim().toLowerCase();

  if (!isValidRecipientEmail(normalizedTo)) {
    return {
      sent: false,
      skipped: true,
      reason: 'INVALID_OR_PLACEHOLDER_EMAIL',
    };
  }

  try {
    const now = Date.now();
    if (now >= cachedEmailEnabled.expiresAt) {
      const setting = await Setting.findOne({ key: 'global' }).select('enableEmailNotifications').lean();
      cachedEmailEnabled = {
        value: setting ? setting.enableEmailNotifications !== false : true,
        expiresAt: now + 30000,
      };
    }
    if (!cachedEmailEnabled.value) {
      return {
        sent: false,
        skipped: true,
        reason: 'EMAIL_NOTIFICATIONS_DISABLED',
      };
    }
  } catch {
    // Proceed if settings lookup fails in minimal test environments
  }

  const client = getTransporter();
  if (!client) {
    return {
      sent: false,
      reason: 'SMTP_NOT_CONFIGURED',
    };
  }

  if (dedupeKey) {
    try {
      const existing = await EmailLog.findOne({ dedupeKey, status: 'sent' }).lean();
      if (existing) {
        return {
          sent: false,
          skipped: true,
          reason: 'DUPLICATE_PREVENTED',
        };
      }
    } catch {
      // Non-fatal
    }
  }

  try {
    const sender = resolveSenderInfo();
    const plainText = text && String(text).trim() ? text : htmlToPlainText(html);
    const refId = dedupeKey || `${eventType}-${entityId || Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

    const info = await client.sendMail({
      from: sender.from,
      replyTo: replyTo || sender.replyTo,
      to: normalizedTo,
      subject: String(subject || '').replace(/\s+/g, ' ').trim(),
      html,
      text: plainText,
      headers: {
        'Auto-Submitted': 'auto-generated',
        'X-Auto-Response-Suppress': 'OOF, AutoReply',
        'X-Entity-Ref-ID': String(refId),
      },
    });

    await EmailLog.findOneAndUpdate(
      dedupeKey ? { dedupeKey } : { _id: new (await import('mongoose')).default.Types.ObjectId() },
      {
        recipient: normalizedTo,
        subject,
        eventType,
        entityType,
        entityId,
        ...(dedupeKey && { dedupeKey }),
        status: 'sent',
        messageId: info.messageId || '',
        error: '',
        sentAt: new Date(),
      },
      { upsert: true, new: true }
    ).catch(() => {});

    return {
      sent: true,
      messageId: info.messageId,
    };
  } catch (err) {
    await EmailLog.create({
      recipient: normalizedTo,
      subject,
      eventType,
      entityType,
      entityId,
      status: 'failed',
      error: err.message,
    }).catch(() => {});

    // Notify Admin via in-app notification on critical email delivery failure
    await notifyRoles({
      roles: ['admin'],
      title: 'Email Delivery Failed',
      message: `Failed to send "${subject}" to ${normalizedTo}: ${err.message}`,
      type: 'system',
      relatedEntity: entityId ? { entityType, entityId } : {},
    });

    return {
      sent: false,
      reason: err.message,
    };
  }
};

const escapeHtml = (str) =>
  String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const detailRow = (label, value, valueHtml = null) => `
  <tr>
    <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;width:38%;vertical-align:top;">${escapeHtml(label)}</td>
    <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:13px;font-weight:600;vertical-align:top;">${valueHtml ?? escapeHtml(value || '—')}</td>
  </tr>
`;

const wrapEmailLayout = ({ badgeLabel, greeting, introHtml, rowsHtml, ctaUrl, ctaLabel, footerNote, bannerHtml = '' }) => `
<!DOCTYPE html>
<html>
  <body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8fafc;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;box-shadow:0 4px 12px rgba(15,23,42,0.05);">
            <tr>
              <td style="background-color:#111827;padding:22px 28px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                  <tr>
                    <td>
                      <span style="display:inline-block;background-color:#4f46e5;color:#ffffff;font-weight:700;font-size:13px;padding:6px 10px;border-radius:8px;letter-spacing:0.5px;">HF</span>
                      <span style="color:#ffffff;font-size:18px;font-weight:700;margin-left:10px;vertical-align:middle;">HireFlow</span>
                    </td>
                    <td align="right" style="color:#94a3b8;font-size:12px;">${escapeHtml(badgeLabel)}</td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <p style="margin:0 0 8px;font-size:16px;font-weight:600;color:#0f172a;">${escapeHtml(greeting)}</p>
                <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#475569;">${introHtml}</p>
                ${bannerHtml}
                ${
                  rowsHtml
                    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e2e8f0;border-radius:12px;border-collapse:separate;overflow:hidden;background-color:#f8fafc;">${rowsHtml}</table>`
                    : ''
                }
                ${
                  ctaUrl && ctaLabel
                    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:24px;">
                        <tr>
                          <td align="center">
                            <a href="${escapeHtml(ctaUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#4f46e5;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 26px;border-radius:10px;">
                              ${escapeHtml(ctaLabel)}
                            </a>
                          </td>
                        </tr>
                      </table>`
                    : ''
                }
              </td>
            </tr>
            <tr>
              <td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 28px;font-size:12px;color:#64748b;">
                ${footerNote}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

/* 1. Candidate Welcome Email (Optional on Creation) */
export const buildOtpVerificationEmail = ({ otp, expiresMinutes = 5 }) => {
  const otpHtml = `
    <div style="margin:22px 0;padding:20px;border-radius:12px;background-color:#f8fafc;border:1px solid #e2e8f0;text-align:center;">
      <p style="margin:0 0 8px 0;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.8px;color:#64748b;">
        Your Verification Code
      </p>
      <div style="font-family:'JetBrains Mono',ui-monospace,monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:#4f46e5;">
        ${escapeHtml(otp)}
      </div>
      <p style="margin:10px 0 0 0;font-size:12px;color:#64748b;">
        This code expires in <strong>${expiresMinutes} minutes</strong>.
      </p>
    </div>
  `;

  const html = wrapEmailLayout({
    badgeLabel: 'Email Verification',
    greeting: 'Verify Your Email Address',
    introHtml: `
      <p style="margin:0 0 12px 0;color:#334155;font-size:14px;line-height:1.6;">
        Use the 6-digit verification code below to verify your email address for your HireFlow application.
      </p>
      ${otpHtml}
      <div style="margin:16px 0 0 0;padding:12px 14px;border-radius:8px;background-color:#fef2f2;border:1px solid #fecaca;color:#991b1b;font-size:12px;line-height:1.5;">
        <strong>Security Notice:</strong> Never share this verification code with anyone. HireFlow staff will never ask for your OTP.
      </div>
    `,
    rowsHtml: '',
    footerNote: 'If you did not request this code, you can safely ignore this email.',
  });

  const text = [
    'HireFlow — Email Verification',
    '',
    `Your 6-digit verification code is: ${otp}`,
    `This code expires in ${expiresMinutes} minutes.`,
    '',
    'Security Notice: Never share this verification code with anyone.',
  ].join('\n');

  return {
    subject: 'HireFlow Email Verification Code',
    html,
    text,
  };
};

export const buildLoginOtpEmail = ({ name, otp, expiresMinutes = 5 }) => {
  const otpHtml = `
    <div style="margin:22px 0;padding:20px;border-radius:12px;background-color:#f8fafc;border:1px solid #e2e8f0;text-align:center;">
      <p style="margin:0 0 8px 0;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.8px;color:#64748b;">
        Login Verification Code
      </p>
      <div style="font-family:'JetBrains Mono',ui-monospace,monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:#4f46e5;">
        ${escapeHtml(otp)}
      </div>
      <p style="margin:10px 0 0 0;font-size:12px;color:#64748b;">
        Valid for <strong>${expiresMinutes} minutes</strong>.
      </p>
    </div>
  `;

  const html = wrapEmailLayout({
    badgeLabel: 'Login Security',
    greeting: `Hello ${escapeHtml(name || 'User')},`,
    introHtml: `
      <p style="margin:0 0 12px 0;color:#334155;font-size:14px;line-height:1.6;">
        We received a sign-in request for your HireFlow account. Enter the 6-digit verification code below to complete your login:
      </p>
      ${otpHtml}
      <div style="margin:16px 0 0 0;padding:12px 14px;border-radius:8px;background-color:#fef2f2;border:1px solid #fecaca;color:#991b1b;font-size:12px;line-height:1.5;">
        <strong>Security Warning:</strong> Never share this verification code with anyone. If you did not attempt to sign in, please change your password immediately.
      </div>
    `,
    rowsHtml: '',
    footerNote: 'This is an automated security email from HireFlow.',
  });

  const text = [
    `Hello ${name || 'User'},`,
    '',
    `Your HireFlow login verification code is: ${otp}`,
    `This code expires in ${expiresMinutes} minutes.`,
    '',
    'Security Warning: Never share this code with anyone.',
  ].join('\n');

  return {
    subject: 'HireFlow – Your Login Verification Code',
    html,
    text,
  };
};

export const buildPasswordResetOtpEmail = ({ name, otp, expiresMinutes = 5 }) => {
  const otpHtml = `
    <div style="margin:22px 0;padding:20px;border-radius:12px;background-color:#f8fafc;border:1px solid #e2e8f0;text-align:center;">
      <p style="margin:0 0 8px 0;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.8px;color:#64748b;">
        Password Reset Code
      </p>
      <div style="font-family:'JetBrains Mono',ui-monospace,monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:#4f46e5;">
        ${escapeHtml(otp)}
      </div>
      <p style="margin:10px 0 0 0;font-size:12px;color:#64748b;">
        Valid for <strong>${expiresMinutes} minutes</strong>.
      </p>
    </div>
  `;

  const html = wrapEmailLayout({
    badgeLabel: 'Password Reset',
    greeting: `Hello ${escapeHtml(name || 'User')},`,
    introHtml: `
      <p style="margin:0 0 12px 0;color:#334155;font-size:14px;line-height:1.6;">
        We received a request to reset your HireFlow account password. Enter the 6-digit verification code below to set a new password:
      </p>
      ${otpHtml}
      <div style="margin:16px 0 0 0;padding:12px 14px;border-radius:8px;background-color:#fef2f2;border:1px solid #fecaca;color:#991b1b;font-size:12px;line-height:1.5;">
        <strong>Security Warning:</strong> Never share this verification code with anyone. If you did not request a password reset, you can safely ignore this email.
      </div>
    `,
    rowsHtml: '',
    footerNote: 'This is an automated security email from HireFlow.',
  });

  const text = [
    `Hello ${name || 'User'},`,
    '',
    `Your HireFlow password reset verification code is: ${otp}`,
    `This code expires in ${expiresMinutes} minutes.`,
    '',
    'If you did not request a password reset, please ignore this email.',
  ].join('\n');

  return {
    subject: 'HireFlow – Password Reset Verification Code',
    html,
    text,
  };
};

export const buildCandidateWelcomeEmail = ({ candidateName, jobTitle, departmentName }) => {
  const html = wrapEmailLayout({
    badgeLabel: 'Application Received',
    greeting: `Hello ${candidateName},`,
    introHtml: `Thank you for your interest in joining our team. Your application for <strong>${escapeHtml(jobTitle)}</strong> has been registered in HireFlow.`,
    rowsHtml: [
      detailRow('Candidate Name', candidateName),
      detailRow('Position', jobTitle),
      detailRow('Department', departmentName),
    ].join(''),
    footerNote: 'Our recruitment team will review your profile and reach out with next steps.',
  });

  const text = `Hello ${candidateName},\n\nYour application for ${jobTitle} (${departmentName || 'HireFlow'}) has been registered.\nOur recruitment team will review your profile and reach out with next steps.`;
  return { subject: `Application Received — ${jobTitle} | HireFlow`, html, text };
};

/* 2A. Interview Scheduled — Candidate Email (NO internal notes) */
export const buildInterviewCandidateEmail = ({
  candidateName,
  jobTitle,
  departmentName,
  roundName,
  scheduledAt,
  endAt,
  interviewerName,
  meetingPlatform,
  meetingLink,
}) => {
  const { dateStr, timeStr } = formatRangeIST(scheduledAt, endAt);
  const resolvedUrl = resolveMeetingUrl(meetingPlatform, meetingLink);

  const html = wrapEmailLayout({
    badgeLabel: 'Interview Invitation',
    greeting: `Hello ${candidateName},`,
    introHtml: `You are invited to the <strong style="color:#4f46e5;">${escapeHtml(roundName)}</strong> interview for the <strong>${escapeHtml(jobTitle)}</strong> position.`,
    rowsHtml: [
      detailRow('Position', jobTitle),
      detailRow('Department', departmentName),
      detailRow('Interview Round', roundName),
      detailRow('Date', dateStr),
      detailRow('Time', timeStr),
      detailRow('Interviewer', interviewerName),
      detailRow('Platform', meetingPlatform),
      detailRow('Instructions', 'Please join 5 minutes early from a quiet environment with a stable internet connection.'),
    ].join(''),
    ctaUrl: resolvedUrl,
    ctaLabel: `Join ${meetingPlatform || 'Meeting'}`,
    footerNote: 'If you need to reschedule, please reply to our HR team in advance.',
  });

  const text = [
    `Hello ${candidateName},`,
    ``,
    `You are invited to the ${roundName} interview for ${jobTitle}:`,
    `- Date: ${dateStr}`,
    `- Time: ${timeStr}`,
    `- Interviewer: ${interviewerName}`,
    `- Platform: ${meetingPlatform}${resolvedUrl ? ` (${resolvedUrl})` : ''}`,
    `- Instructions: Please join 5 minutes early with a stable internet connection.`,
  ].join('\n');

  return { subject: `Interview Invitation: ${roundName} — ${jobTitle}`, html, text };
};

/* 2B. Interview Scheduled — Interviewer Email (Includes contact, resume & internal notes) */
export const buildInterviewInterviewerEmail = ({
  interviewerName,
  candidateName,
  candidateEmail,
  candidatePhone,
  resumeUrl,
  jobTitle,
  departmentName,
  roundName,
  scheduledAt,
  endAt,
  meetingPlatform,
  meetingLink,
  notes,
  scheduledByName,
}) => {
  const { dateStr, timeStr } = formatRangeIST(scheduledAt, endAt);
  const resolvedUrl = resolveMeetingUrl(meetingPlatform, meetingLink);
  const fullResumeUrl =
    resumeUrl && resumeUrl.startsWith('http') ? resumeUrl : '';

  const html = wrapEmailLayout({
    badgeLabel: 'Interview Assignment',
    greeting: `Hello ${interviewerName},`,
    introHtml: `You have been assigned a <strong style="color:#4f46e5;">${escapeHtml(roundName)}</strong> interview. Please review the candidate details below:`,
    rowsHtml: [
      detailRow('Candidate', candidateName),
      detailRow('Candidate Email', candidateEmail),
      detailRow('Candidate Phone', candidatePhone),
      detailRow('Position', jobTitle),
      detailRow('Department', departmentName),
      detailRow('Interview Round', roundName),
      detailRow('Date', dateStr),
      detailRow('Time', timeStr),
      detailRow('Platform', meetingPlatform),
      fullResumeUrl
        ? detailRow(
            'Resume',
            null,
            `<a href="${escapeHtml(fullResumeUrl)}" target="_blank" style="color:#4f46e5;text-decoration:underline;">View Resume PDF</a>`
          )
        : '',
      notes ? detailRow('Internal Notes', notes) : '',
    ].join(''),
    ctaUrl: resolvedUrl,
    ctaLabel: `Join ${meetingPlatform || 'Meeting'}`,
    footerNote: `Scheduled by <strong>${escapeHtml(scheduledByName || 'HireFlow HR')}</strong> · Please submit your scorecard in HireFlow after the interview.`,
  });

  const text = [
    `Hello ${interviewerName},`,
    ``,
    `You have been assigned a ${roundName} interview:`,
    `- Candidate: ${candidateName} (${candidateEmail}, ${candidatePhone})`,
    `- Position: ${jobTitle} (${departmentName || '—'})`,
    `- Date: ${dateStr}`,
    `- Time: ${timeStr}`,
    `- Platform: ${meetingPlatform}${resolvedUrl ? ` (${resolvedUrl})` : ''}`,
    fullResumeUrl ? `- Resume: ${fullResumeUrl}` : '',
    notes ? `- Internal Notes: ${notes}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return { subject: `HireFlow: ${roundName} Assigned — ${candidateName}`, html, text };
};

/* 3. Interview Rescheduled Email (Candidate & Interviewer) */
export const buildInterviewRescheduledEmail = ({
  recipientName,
  isCandidate,
  candidateName,
  jobTitle,
  roundName,
  previousStart,
  previousEnd,
  newStart,
  newEnd,
  interviewerName,
  meetingPlatform,
  meetingLink,
  notes,
}) => {
  const prevRange = formatRangeIST(previousStart, previousEnd);
  const newRange = formatRangeIST(newStart, newEnd);
  const resolvedUrl = resolveMeetingUrl(meetingPlatform, meetingLink);

  const bannerHtml = `
    <div style="margin-bottom:18px;padding:12px 14px;border-radius:10px;background-color:#fffbeb;border:1px solid #fcd34d;color:#92400e;font-size:13px;">
      <strong>Schedule Updated:</strong> The previous slot (${escapeHtml(prevRange.dateStr)}, ${escapeHtml(prevRange.timeStr)}) is <strong>no longer valid</strong>.
    </div>`;

  const html = wrapEmailLayout({
    badgeLabel: 'Interview Rescheduled',
    greeting: `Hello ${recipientName},`,
    introHtml: `The <strong>${escapeHtml(roundName)}</strong> interview${isCandidate ? ` for <strong>${escapeHtml(jobTitle)}</strong>` : ` with <strong>${escapeHtml(candidateName)}</strong>`} has been rescheduled.`,
    bannerHtml,
    rowsHtml: [
      detailRow('Previous Schedule', null, `<span style="text-decoration:line-through;color:#94a3b8;">${escapeHtml(prevRange.dateStr)} · ${escapeHtml(prevRange.timeStr)}</span>`),
      detailRow('New Date', newRange.dateStr),
      detailRow('New Time', newRange.timeStr),
      detailRow('Position', jobTitle),
      detailRow('Interview Round', roundName),
      isCandidate ? detailRow('Interviewer', interviewerName) : detailRow('Candidate', candidateName),
      detailRow('Platform', meetingPlatform),
      !isCandidate && notes ? detailRow('Internal Notes', notes) : '',
    ].join(''),
    ctaUrl: resolvedUrl,
    ctaLabel: `Join ${meetingPlatform || 'Meeting'}`,
    footerNote: 'Please update your calendar with the new date and time.',
  });

  const text = `Hello ${recipientName},\n\nThe ${roundName} interview has been rescheduled. The previous schedule (${prevRange.dateStr}, ${prevRange.timeStr}) is no longer valid.\n\nNew Schedule:\n- Date: ${newRange.dateStr}\n- Time: ${newRange.timeStr}\n- Platform: ${meetingPlatform}${resolvedUrl ? ` (${resolvedUrl})` : ''}`;
  return { subject: `Rescheduled: ${roundName} — ${isCandidate ? jobTitle : candidateName}`, html, text };
};

/* 4. Interview Cancelled Email (Candidate & Interviewer) */
export const buildInterviewCancelledEmail = ({
  recipientName,
  isCandidate,
  candidateName,
  jobTitle,
  roundName,
  scheduledAt,
  endAt,
}) => {
  const { dateStr, timeStr } = formatRangeIST(scheduledAt, endAt);

  const html = wrapEmailLayout({
    badgeLabel: 'Interview Cancelled',
    greeting: `Hello ${recipientName},`,
    introHtml: `Please note that the scheduled <strong>${escapeHtml(roundName)}</strong> interview${isCandidate ? ` for <strong>${escapeHtml(jobTitle)}</strong>` : ` with <strong>${escapeHtml(candidateName)}</strong>`} has been cancelled.`,
    rowsHtml: [
      detailRow('Position', jobTitle),
      detailRow('Interview Round', roundName),
      detailRow('Original Date', dateStr),
      detailRow('Original Time', timeStr),
      detailRow('Status', 'Cancelled'),
    ].join(''),
    footerNote: isCandidate
      ? 'Our HR team will contact you if a new slot needs to be arranged.'
      : 'Your calendar slot has been freed in HireFlow.',
  });

  const text = `Hello ${recipientName},\n\nThe ${roundName} interview originally scheduled for ${dateStr} (${timeStr}) has been cancelled.`;
  return { subject: `Cancelled: ${roundName} — ${isCandidate ? jobTitle : candidateName}`, html, text };
};

/* 5. 24-Hour Interview Reminder */
export const buildInterviewReminderEmail = ({
  recipientName,
  isCandidate,
  candidateName,
  interviewerName,
  jobTitle,
  roundName,
  scheduledAt,
  endAt,
  meetingPlatform,
  meetingLink,
}) => {
  const { dateStr, timeStr } = formatRangeIST(scheduledAt, endAt);
  const resolvedUrl = resolveMeetingUrl(meetingPlatform, meetingLink);

  const html = wrapEmailLayout({
    badgeLabel: '24h Reminder',
    greeting: `Hello ${recipientName},`,
    introHtml: `This is a friendly reminder about your upcoming <strong>${escapeHtml(roundName)}</strong> interview tomorrow.`,
    rowsHtml: [
      detailRow('Position', jobTitle),
      detailRow('Interview Round', roundName),
      isCandidate ? detailRow('Interviewer', interviewerName) : detailRow('Candidate', candidateName),
      detailRow('Date', dateStr),
      detailRow('Time', timeStr),
      detailRow('Platform', meetingPlatform),
    ].join(''),
    ctaUrl: resolvedUrl,
    ctaLabel: `Join ${meetingPlatform || 'Meeting'}`,
    footerNote: 'Automated 24-hour reminder from HireFlow.',
  });

  const text = `Reminder: Your ${roundName} interview (${jobTitle}) is scheduled for ${dateStr} at ${timeStr}. Platform: ${meetingPlatform}${resolvedUrl ? ` (${resolvedUrl})` : ''}`;
  return { subject: `Reminder: ${roundName} Tomorrow — ${isCandidate ? jobTitle : candidateName}`, html, text };
};

/* 6. Candidate Meaningful Status Update */
export const buildCandidateStatusEmail = ({ candidateName, jobTitle, departmentName, stage }) => {
  const copyMap = {
    Screening: {
      badge: 'Shortlisted',
      intro: `Congratulations! Your profile for <strong>${escapeHtml(jobTitle)}</strong> has been shortlisted for the next stage of our evaluation process.`,
      subject: `Shortlisted for Next Stage — ${jobTitle}`,
      footer: 'Our recruitment team will reach out shortly with interview details.',
    },
    Offer: {
      badge: 'Offer Released',
      intro: `Great news! An offer has been released for your application to <strong>${escapeHtml(jobTitle)}</strong>.`,
      subject: `Offer Released — ${jobTitle} | HireFlow`,
      footer: 'Our HR team will share the formal offer details and next steps with you.',
    },
    Hired: {
      badge: 'Welcome Aboard',
      intro: `Congratulations! You have been officially selected and hired for <strong>${escapeHtml(jobTitle)}</strong>.`,
      subject: `Congratulations! You're Hired — ${jobTitle}`,
      footer: 'We look forward to welcoming you to the team.',
    },
    Rejected: {
      badge: 'Application Update',
      intro: `Thank you for taking the time to apply for <strong>${escapeHtml(jobTitle)}</strong>. After careful consideration, we will not be moving forward with your application at this time.`,
      subject: `Application Update — ${jobTitle}`,
      footer: 'We appreciate your interest and wish you the very best in your career.',
    },
  };

  const cfg = copyMap[stage];
  if (!cfg) return null;

  const html = wrapEmailLayout({
    badgeLabel: cfg.badge,
    greeting: `Hello ${candidateName},`,
    introHtml: cfg.intro,
    rowsHtml: [
      detailRow('Candidate', candidateName),
      detailRow('Position', jobTitle),
      detailRow('Department', departmentName),
      detailRow('Status', cfg.badge),
    ].join(''),
    footerNote: cfg.footer,
  });

  const text = `Hello ${candidateName},\n\nStatus update for ${jobTitle}: ${cfg.badge}.\n${cfg.footer}`;
  return { subject: cfg.subject, html, text };
};

/* 7A. Internship Assigned (Candidate & Supervisor) */
export const buildInternshipAssignedEmail = ({
  recipientName,
  isCandidate,
  candidateName,
  departmentName,
  roleTitle,
  startDate,
  endDate,
  duration,
  stipend,
  workMode,
}) => {
  const startStr = formatDateTimeIST(startDate).date;
  const endStr = formatDateTimeIST(endDate).date;

  const html = wrapEmailLayout({
    badgeLabel: isCandidate ? 'Internship Confirmation' : 'Intern Assigned',
    greeting: `Hello ${recipientName},`,
    introHtml: isCandidate
      ? `Congratulations! You have been selected for an internship as <strong>${escapeHtml(roleTitle)}</strong> in the <strong>${escapeHtml(departmentName)}</strong> department.`
      : `<strong>${escapeHtml(candidateName)}</strong> has been assigned to you as a <strong>${escapeHtml(roleTitle)}</strong> in the <strong>${escapeHtml(departmentName)}</strong> department.`,
    rowsHtml: [
      detailRow('Intern Name', candidateName),
      detailRow('Department', departmentName),
      detailRow('Internship Role', roleTitle),
      detailRow('Start Date', startStr),
      detailRow('End Date', endStr),
      detailRow('Duration', duration || '—'),
      stipend ? detailRow('Monthly Stipend', `₹${Number(stipend).toLocaleString('en-IN')}`) : '',
      detailRow('Work Mode', workMode),
      isCandidate
        ? detailRow('Joining Instructions', 'Please report on your start date and connect with your assigned mentor for onboarding.')
        : '',
    ].join(''),
    footerNote: 'Managed via HireFlow Internship Management.',
  });

  const text = `Hello ${recipientName},\n\nInternship Details:\n- Intern: ${candidateName}\n- Department: ${departmentName}\n- Role: ${roleTitle}\n- Period: ${startStr} to ${endStr} (${duration || '—'})${stipend ? `\n- Stipend: ₹${stipend}` : ''}`;
  return {
    subject: isCandidate
      ? `Internship Selection Confirmed — ${roleTitle}`
      : `New Intern Assigned: ${candidateName} (${roleTitle})`,
    html,
    text,
  };
};

/* 7B. Internship Completion / Extension / Termination */
export const buildInternshipUpdateEmail = ({
  recipientName,
  isCandidate,
  candidateName,
  departmentName,
  roleTitle,
  action,
  endDate,
  remarks,
  terminationReason,
}) => {
  const endStr = formatDateTimeIST(endDate).date;
  const meta = {
    complete: {
      badge: 'Internship Completed',
      subject: `Internship Completed — ${roleTitle}`,
      intro: isCandidate
        ? `Congratulations on completing your <strong>${escapeHtml(roleTitle)}</strong> internship in the <strong>${escapeHtml(departmentName)}</strong> department!`
        : `The internship for <strong>${escapeHtml(candidateName)}</strong> (${escapeHtml(roleTitle)}) has been marked as completed.`,
    },
    extend: {
      badge: 'Internship Extended',
      subject: `Internship Extended — ${roleTitle}`,
      intro: isCandidate
        ? `Your <strong>${escapeHtml(roleTitle)}</strong> internship has been extended until <strong>${escapeHtml(endStr)}</strong>.`
        : `The internship for <strong>${escapeHtml(candidateName)}</strong> (${escapeHtml(roleTitle)}) has been extended until <strong>${escapeHtml(endStr)}</strong>.`,
    },
    terminate: {
      badge: 'Internship Terminated',
      subject: `Internship Status Update — ${roleTitle}`,
      intro: isCandidate
        ? `Your <strong>${escapeHtml(roleTitle)}</strong> internship in the <strong>${escapeHtml(departmentName)}</strong> department has been concluded.`
        : `The internship for <strong>${escapeHtml(candidateName)}</strong> (${escapeHtml(roleTitle)}) has been terminated.`,
    },
  }[action];

  const html = wrapEmailLayout({
    badgeLabel: meta.badge,
    greeting: `Hello ${recipientName},`,
    introHtml: meta.intro,
    rowsHtml: [
      detailRow('Intern Name', candidateName),
      detailRow('Department', departmentName),
      detailRow('Role', roleTitle),
      detailRow(action === 'extend' ? 'New End Date' : 'End Date', endStr),
      !isCandidate && terminationReason ? detailRow('Reason', terminationReason) : '',
      remarks ? detailRow('Remarks', remarks) : '',
    ].join(''),
    footerNote: 'Thank you for your contributions with HireFlow.',
  });

  const text = `Hello ${recipientName},\n\n${meta.badge} for ${candidateName} (${roleTitle}, ${departmentName}). End Date: ${endStr}.`;
  return { subject: meta.subject, html, text };
};

/* 8A. Intern-to-Employee Full-Time Conversion Offer */
export const buildFullTimeOfferEmail = ({
  candidateName,
  designation,
  departmentName,
  employmentType,
  salary,
  joiningDate,
}) => {
  const joinStr = formatDateTimeIST(joiningDate).date;
  const html = wrapEmailLayout({
    badgeLabel: 'Full-Time Offer',
    greeting: `Congratulations ${candidateName}!`,
    introHtml: `Following your internship, we are thrilled to convert your role to a <strong>${escapeHtml(employmentType)}</strong> position as <strong>${escapeHtml(designation)}</strong>.`,
    rowsHtml: [
      detailRow('Designation', designation),
      detailRow('Department', departmentName),
      detailRow('Employment Type', employmentType),
      salary ? detailRow('Annual Compensation', `₹${Number(salary).toLocaleString('en-IN')}`) : '',
      detailRow('Joining Date', joinStr),
      detailRow('Next Steps', 'Our HR team will guide you through your employee onboarding checklist before your joining date.'),
    ].join(''),
    footerNote: 'Welcome to the full-time team at HireFlow!',
  });

  const text = `Congratulations ${candidateName}!\n\nYou have been converted to ${designation} (${departmentName}, ${employmentType}) starting ${joinStr}.${salary ? ` Compensation: ₹${salary}` : ''}`;
  return { subject: `Full-Time Offer: ${designation} — HireFlow`, html, text };
};

/* 8B. Onboarding Completed Welcome Email */
export const buildOnboardingCompletedEmail = ({ employeeName, employeeCode, designation, departmentName }) => {
  const html = wrapEmailLayout({
    badgeLabel: 'Onboarding Complete',
    greeting: `Welcome to the team, ${employeeName}!`,
    introHtml: `Your onboarding checklist is <strong>100% complete</strong> and your employee status is now <strong>Active</strong>.`,
    rowsHtml: [
      detailRow('Employee ID', employeeCode),
      detailRow('Designation', designation),
      detailRow('Department', departmentName),
      detailRow('Status', 'Active'),
    ].join(''),
    footerNote: 'Wishing you a successful journey ahead!',
  });

  const text = `Welcome ${employeeName}! Your onboarding (${employeeCode}, ${designation} - ${departmentName}) is 100% complete and your status is now Active.`;
  return { subject: `Onboarding Complete — Welcome Aboard, ${employeeName}!`, html, text };
};

/* 9. Mentor Assignment Email (Phase 7) */
export const buildMentorAssignmentEmail = ({
  mentorName,
  internName,
  internEmail,
  departmentName,
  designation,
  startDate,
  endDate,
  duration,
  workMode,
  dashboardUrl,
}) => {
  const startStr = formatDateTimeIST(startDate).date;
  const endStr = formatDateTimeIST(endDate).date;

  const html = wrapEmailLayout({
    badgeLabel: 'Mentor Assignment',
    greeting: `Hello ${mentorName},`,
    introHtml: `HR Admin has assigned <strong>${escapeHtml(internName)}</strong> to you as their mentor in the <strong>${escapeHtml(departmentName)}</strong> department.`,
    rowsHtml: [
      detailRow('Intern Name', internName),
      detailRow('Intern Email', internEmail || '—'),
      detailRow('Department', departmentName),
      detailRow('Internship Designation', designation),
      detailRow('Joining Date', startStr),
      detailRow('Duration', duration || '—'),
      detailRow('Expected Completion', endStr),
      detailRow('Work Mode', workMode || 'Onsite'),
    ].join(''),
    ctaHtml: dashboardUrl
      ? `<div style="margin-top:24px;text-align:center;"><a href="${escapeHtml(dashboardUrl)}" style="display:inline-block;padding:12px 24px;background:#4F46E5;color:#FFFFFF;text-decoration:none;border-radius:8px;font-weight:600;font-size:14px;">Open Mentor Dashboard</a></div>`
      : '',
    footerNote: 'You can assign tasks, review submissions, and monitor daily work logs directly from your Mentor Dashboard.',
  });

  const text = `Hello ${mentorName},\n\nHR Admin has assigned ${internName} (${internEmail || '—'}) to you as their mentor.\n- Department: ${departmentName}\n- Designation: ${designation}\n- Joining Date: ${startStr}\n- Duration: ${duration || '—'}\n- Expected Completion: ${endStr}${dashboardUrl ? `\n\nMentor Dashboard: ${dashboardUrl}` : ''}`;
  return {
    subject: `New Intern Assigned to You: ${internName} (${designation})`,
    html,
    text,
  };
};

/* 10. Intern Task & Review Notification Email */
export const buildInternTaskEventEmail = ({
  internName,
  eventTitle,
  introText,
  taskCode,
  taskTitle,
  taskDescription,
  priority,
  assignedAt,
  dueDate,
  mentorName,
  feedback,
  dashboardUrl,
}) => {
  const dueStr = dueDate ? formatDateTimeIST(dueDate).date : '—';
  const assignedStr = assignedAt ? formatDateTimeIST(assignedAt).date : null;
  const html = wrapEmailLayout({
    badgeLabel: eventTitle,
    greeting: `Hello ${internName},`,
    introHtml: escapeHtml(introText),
    rowsHtml: [
      detailRow('Task Code', taskCode),
      detailRow('Task Title', taskTitle),
      taskDescription ? detailRow('Description', taskDescription) : '',
      priority ? detailRow('Priority', priority) : '',
      mentorName ? detailRow('Assigned Mentor', mentorName) : '',
      assignedStr ? detailRow('Assignment Date', assignedStr) : '',
      dueDate ? detailRow('Deadline', dueStr) : '',
      feedback ? detailRow('Mentor Feedback', feedback) : '',
    ].join(''),
    ctaHtml: dashboardUrl
      ? `<div style="margin-top:24px;text-align:center;"><a href="${escapeHtml(dashboardUrl)}" style="display:inline-block;padding:12px 24px;background:#4F46E5;color:#FFFFFF;text-decoration:none;border-radius:8px;font-weight:600;font-size:14px;">View Task in HireFlow</a></div>`
      : '',
    footerNote: 'Stay updated on your tasks and daily progress in your HireFlow Intern Workspace.',
  });

  const text = `Hello ${internName},\n\n${introText}\n- Task: ${taskCode} · ${taskTitle}${taskDescription ? `\n- Description: ${taskDescription}` : ''}${priority ? `\n- Priority: ${priority}` : ''}${mentorName ? `\n- Mentor: ${mentorName}` : ''}${assignedStr ? `\n- Assigned: ${assignedStr}` : ''}${dueDate ? `\n- Deadline: ${dueStr}` : ''}${feedback ? `\n- Feedback: ${feedback}` : ''}${dashboardUrl ? `\n\nOpen Task: ${dashboardUrl}` : ''}`;
  return {
    subject: `HireFlow Task Update: ${taskTitle} (${taskCode})`,
    html,
    text,
  };
};

/* 11. Mentor Task Submission / Blocker / Daily Log Email */
export const buildMentorTaskEventEmail = ({
  mentorName,
  internName,
  eventTitle,
  introText,
  itemLabel,
  itemValue,
  dashboardUrl,
}) => {
  const html = wrapEmailLayout({
    badgeLabel: eventTitle,
    greeting: `Hello ${mentorName},`,
    introHtml: escapeHtml(introText),
    rowsHtml: [
      detailRow('Intern', internName),
      detailRow(itemLabel, itemValue),
    ].join(''),
    ctaHtml: dashboardUrl
      ? `<div style="margin-top:24px;text-align:center;"><a href="${escapeHtml(dashboardUrl)}" style="display:inline-block;padding:12px 24px;background:#4F46E5;color:#FFFFFF;text-decoration:none;border-radius:8px;font-weight:600;font-size:14px;">Review in Mentor Dashboard</a></div>`
      : '',
    footerNote: 'Manage intern submissions and daily logs in HireFlow.',
  });

  const text = `Hello ${mentorName},\n\n${introText}\n- Intern: ${internName}\n- ${itemLabel}: ${itemValue}`;
  return {
    subject: `HireFlow Mentor Alert: ${eventTitle} — ${internName}`,
    html,
    text,
  };
};

/* 12. Intern Login Account Credentials Email */
export const buildInternAccountCredentialsEmail = ({
  internName,
  email,
  temporaryPassword,
  tempPasswordExpiresHours = 48,
  mentorName,
  positionTitle,
  departmentName,
  loginUrl,
  isResend = false,
}) => {
  const bannerHtml = `
    <div style="margin:0 0 20px;padding:16px 18px;border-radius:12px;background-color:#eef2ff;border:1px solid #c7d2fe;">
      <p style="margin:0 0 6px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.6px;color:#4338ca;">
        Temporary Login Credentials
      </p>
      <p style="margin:0 0 6px;font-size:13px;color:#1e293b;">
        <strong>Login Email:</strong> ${escapeHtml(email)}
      </p>
      <p style="margin:0;font-size:13px;color:#1e293b;">
        <strong>Temporary Password:</strong>
        <span style="display:inline-block;margin-left:6px;padding:2px 8px;border-radius:6px;background-color:#ffffff;border:1px solid #cbd5e1;font-family:'JetBrains Mono',ui-monospace,monospace;font-size:14px;font-weight:700;color:#4f46e5;">
          ${escapeHtml(temporaryPassword)}
        </span>
      </p>
      <p style="margin:10px 0 0;font-size:12px;color:#475569;">
        This temporary password expires in <strong>${tempPasswordExpiresHours} hours</strong>. For your security, you will be required to set a new password immediately after your first login.
      </p>
    </div>
  `;

  const html = wrapEmailLayout({
    badgeLabel: isResend ? 'Credentials Reset' : 'Welcome Intern',
    greeting: `Welcome to HireFlow, ${internName}!`,
    introHtml: isResend
      ? `Your Intern Management Portal login credentials have been reset. Use the temporary password below to sign in and set a new password.`
      : `Congratulations and welcome aboard! Your Intern Management Portal account has been created so you can view assigned tasks, submit deliverables, track progress, and collaborate with your mentor.`,
    bannerHtml,
    rowsHtml: [
      detailRow('Intern Name', internName),
      detailRow('Registered Email (Login ID)', email),
      positionTitle ? detailRow('Internship Position', positionTitle) : '',
      departmentName ? detailRow('Department', departmentName) : '',
      detailRow('Assigned Mentor', mentorName || 'To be assigned'),
      detailRow('Portal Login URL', loginUrl),
    ].join(''),
    ctaUrl: loginUrl,
    ctaLabel: 'Open Intern Login Portal',
    footerNote:
      'Security Notice: Never share your temporary password with anyone. Change your password immediately after signing in. If you did not expect this email, contact HR Admin.',
  });

  const text = [
    `Welcome to HireFlow, ${internName}!`,
    '',
    isResend
      ? 'Your Intern Management Portal login credentials have been reset.'
      : 'Your Intern Management Portal account has been created.',
    '',
    `Intern Name: ${internName}`,
    `Portal Login URL: ${loginUrl}`,
    `Registered Email: ${email}`,
    `Temporary Password: ${temporaryPassword}`,
    `Assigned Mentor: ${mentorName || 'To be assigned'}`,
    positionTitle ? `Internship Position: ${positionTitle}` : '',
    departmentName ? `Department: ${departmentName}` : '',
    '',
    `Important: This temporary password expires in ${tempPasswordExpiresHours} hours.`,
    'Please change your password immediately after your first login.',
  ]
    .filter(Boolean)
    .join('\n');

  return {
    subject: isResend
      ? 'HireFlow — Updated Intern Portal Login Credentials'
      : 'Welcome to HireFlow — Your Intern Portal Login Credentials',
    html,
    text,
  };
};

/* 13. Account Activation / Set Password Invitation (No Plain-Text Password) */
export const buildRoleInvitationEmail = ({
  name,
  email,
  roles = [],
  activationUrl,
  expiresHours = 48,
}) => {
  const roleLabel = roles.map((r) => r.charAt(0).toUpperCase() + r.slice(1)).join(', ');
  const html = wrapEmailLayout({
    badgeLabel: 'Account Invitation',
    greeting: `Welcome to HireFlow, ${name}!`,
    introHtml: `An HR Admin has created your HireFlow account with the role of <strong>${escapeHtml(roleLabel)}</strong>. Click the button below to securely set your own password and activate your account.`,
    rowsHtml: [
      detailRow('Full Name', name),
      detailRow('Registered Email', email),
      detailRow('Assigned Role(s)', roleLabel),
      detailRow('Link Expires In', `${expiresHours} hours`),
    ].join(''),
    ctaUrl: activationUrl,
    ctaLabel: 'Set Password & Activate Account',
    footerNote:
      'For security, we never email plain-text passwords. This one-time activation link expires automatically. If you did not expect this invitation, please ignore this email.',
  });

  const text = [
    `Welcome to HireFlow, ${name}!`,
    '',
    `Your HireFlow account has been created with role(s): ${roleLabel}.`,
    `Set your password and activate your account here (expires in ${expiresHours} hours):`,
    activationUrl,
    '',
    `Registered Email: ${email}`,
  ].join('\n');

  return {
    subject: `HireFlow Invitation — Activate Your ${roleLabel} Account`,
    html,
    text,
  };
};

/* 14. Existing User Role Upgrade Notification */
export const buildRoleUpdatedEmail = ({
  name,
  email,
  addedRole,
  allRoles = [],
  portalUrl,
}) => {
  const addedLabel = addedRole.charAt(0).toUpperCase() + addedRole.slice(1);
  const allLabel = allRoles.map((r) => r.charAt(0).toUpperCase() + r.slice(1)).join(', ');
  const html = wrapEmailLayout({
    badgeLabel: 'Role Updated',
    greeting: `Hello ${name},`,
    introHtml: `Your existing HireFlow account has been granted <strong>${escapeHtml(addedLabel)}</strong> access. You do <strong>not</strong> need a new account — simply sign in with your existing email and password.`,
    rowsHtml: [
      detailRow('Email', email),
      detailRow('New Role Added', addedLabel),
      detailRow('All Assigned Roles', allLabel),
    ].join(''),
    ctaUrl: portalUrl,
    ctaLabel: `Open ${addedLabel} Portal`,
    footerNote:
      'Your existing password and recruitment data remain unchanged. You can switch between your authorized dashboards after signing in.',
  });

  const text = [
    `Hello ${name},`,
    '',
    `Your existing HireFlow account now has ${addedLabel} access (Roles: ${allLabel}).`,
    'Sign in with your existing email and password — no new account was created.',
    portalUrl ? `Portal URL: ${portalUrl}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return {
    subject: `HireFlow Access Updated — ${addedLabel} Role Added`,
    html,
    text,
  };
};

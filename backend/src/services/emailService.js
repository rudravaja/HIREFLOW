import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

export const isEmailConfigured = Boolean(
  env.smtp.host && env.smtp.user && env.smtp.pass
);

let transporter = null;

const getTransporter = () => {
  if (!isEmailConfigured) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.port === 465,
      auth: {
        user: env.smtp.user,
        pass: env.smtp.pass,
      },
    });
  }
  return transporter;
};

export const sendEmail = async ({ to, subject, html, text }) => {
  const client = getTransporter();
  if (!client) {
    return {
      sent: false,
      reason: 'SMTP_NOT_CONFIGURED',
    };
  }

  try {
    const info = await client.sendMail({
      from: env.smtp.from,
      to,
      subject,
      html,
      text,
    });
    return {
      sent: true,
      messageId: info.messageId,
    };
  } catch (err) {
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

export const buildInterviewScheduledEmail = ({
  interviewerName,
  candidateName,
  candidateCode,
  candidateEmail,
  candidatePhone,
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
  const startDate = new Date(scheduledAt);
  const endDate = new Date(endAt);
  const dateStr = startDate.toLocaleDateString('en-IN', {
    weekday: 'long',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
  const timeStr = `${startDate.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  })} – ${endDate.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  })} IST`;

  const detailRow = (label, value) => `
    <tr>
      <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;width:38%;vertical-align:top;">${escapeHtml(label)}</td>
      <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:13px;font-weight:600;vertical-align:top;">${escapeHtml(value || '—')}</td>
    </tr>
  `;

  const html = `
  <!DOCTYPE html>
  <html>
    <body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8fafc;padding:32px 16px;">
        <tr>
          <td align="center">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;box-shadow:0 4px 12px rgba(15,23,42,0.05);">
              <!-- Header -->
              <tr>
                <td style="background-color:#111827;padding:22px 28px;">
                  <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                    <tr>
                      <td>
                        <span style="display:inline-block;background-color:#4f46e5;color:#ffffff;font-weight:700;font-size:13px;padding:6px 10px;border-radius:8px;letter-spacing:0.5px;">HF</span>
                        <span style="color:#ffffff;font-size:18px;font-weight:700;margin-left:10px;vertical-align:middle;">HireFlow</span>
                      </td>
                      <td align="right" style="color:#94a3b8;font-size:12px;">
                        Interview Assignment
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>

              <!-- Body -->
              <tr>
                <td style="padding:28px;">
                  <p style="margin:0 0 8px;font-size:16px;font-weight:600;color:#0f172a;">
                    Hello ${escapeHtml(interviewerName)},
                  </p>
                  <p style="margin:0 0 22px;font-size:14px;line-height:1.6;color:#475569;">
                    You have been assigned a new <strong style="color:#4f46e5;">${escapeHtml(roundName)}</strong> interview. Here are the complete details:
                  </p>

                  <!-- Details Card -->
                  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e2e8f0;border-radius:12px;border-collapse:separate;overflow:hidden;background-color:#f8fafc;">
                    ${detailRow('Candidate', `${candidateName}${candidateCode ? ` (${candidateCode})` : ''}`)}
                    ${detailRow('Candidate Email', candidateEmail)}
                    ${detailRow('Candidate Phone', candidatePhone)}
                    ${detailRow('Applied Position', jobTitle)}
                    ${detailRow('Department', departmentName)}
                    ${detailRow('Interview Round', roundName)}
                    ${detailRow('Date', dateStr)}
                    ${detailRow('Time', timeStr)}
                    ${detailRow('Platform', meetingPlatform)}
                    ${notes ? detailRow('Notes', notes) : ''}
                  </table>

                  ${
                    meetingLink
                      ? `
                  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:24px;">
                    <tr>
                      <td align="center">
                        <a href="${escapeHtml(meetingLink)}" target="_blank" style="display:inline-block;background-color:#4f46e5;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 26px;border-radius:10px;">
                          Join ${escapeHtml(meetingPlatform || 'Meeting')}
                        </a>
                      </td>
                    </tr>
                  </table>`
                      : ''
                  }
                </td>
              </tr>

              <!-- Footer -->
              <tr>
                <td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 28px;font-size:12px;color:#64748b;">
                  Scheduled by <strong>${escapeHtml(scheduledByName || 'HireFlow HR')}</strong> · Please submit your feedback scorecard in HireFlow after the interview.
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </body>
  </html>`;

  const text = [
    `Hello ${interviewerName},`,
    ``,
    `You have been assigned a new ${roundName} interview:`,
    `- Candidate: ${candidateName}${candidateCode ? ` (${candidateCode})` : ''}`,
    `- Email: ${candidateEmail || '—'}`,
    `- Phone: ${candidatePhone || '—'}`,
    `- Position: ${jobTitle || '—'} (${departmentName || '—'})`,
    `- Date: ${dateStr}`,
    `- Time: ${timeStr}`,
    `- Platform: ${meetingPlatform}${meetingLink ? ` (${meetingLink})` : ''}`,
    notes ? `- Notes: ${notes}` : '',
    ``,
    `Scheduled by: ${scheduledByName || 'HireFlow HR'}`,
  ]
    .filter(Boolean)
    .join('\n');

  return { html, text };
};

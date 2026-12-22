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

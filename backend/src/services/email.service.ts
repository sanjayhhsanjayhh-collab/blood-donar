import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

let transporter: nodemailer.Transporter | null = null;

function getTransporter(): nodemailer.Transporter | null {
  if (!env.isSmtpConfigured) {
    return null;
  }
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
      },
    });
  }
  return transporter;
}

export async function sendEmailNotification(params: {
  to: string;
  subject: string;
  text: string;
}): Promise<{ delivered: boolean; reason?: string }> {
  const mailer = getTransporter();
  if (!mailer) {
    // Safe non-crashing fallback when SMTP credentials are not configured
    return { delivered: false, reason: 'SMTP_NOT_CONFIGURED' };
  }

  try {
    await mailer.sendMail({
      from: env.SMTP_FROM,
      to: params.to,
      subject: params.subject,
      text: params.text,
    });
    return { delivered: true };
  } catch (err) {
    console.error('Email delivery failed:', err);
    return {
      delivered: false,
      reason: err instanceof Error ? err.message : 'SMTP_ERROR',
    };
  }
}

import { env } from '../config/env.js';

/**
 * Dispatches SMS notifications to a donor's registered phone number when Twilio
 * credentials are configured, or records a safe structured dispatch status locally.
 * Never includes sensitive recipient/patient PII in the message body.
 */
export async function sendSmsNotification(params: {
  toPhone: string | null | undefined;
  message: string;
}): Promise<{ delivered: boolean; channel: 'twilio' | 'queued' | 'skipped'; reason?: string }> {
  if (!params.toPhone || !params.toPhone.trim()) {
    return { delivered: false, channel: 'skipped', reason: 'NO_PHONE_ON_PROFILE' };
  }

  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM_NUMBER;

  if (!sid || !token || !from) {
    // Safe non-crashing fallback when SMS gateway credentials are not configured
    return { delivered: false, channel: 'queued', reason: 'SMS_GATEWAY_NOT_CONFIGURED' };
  }

  try {
    const auth = Buffer.from(`${sid}:${token}`).toString('base64');
    const body = new URLSearchParams({
      To: params.toPhone.trim(),
      From: from,
      Body: `[LIFE LINK] ${params.message}`,
    });
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      }
    );
    if (!res.ok) {
      return { delivered: false, channel: 'queued', reason: `TWILIO_HTTP_${res.status}` };
    }
    return { delivered: true, channel: 'twilio' };
  } catch (err) {
    if (env.NODE_ENV !== 'test') {
      console.error('SMS delivery failed:', err);
    }
    return {
      delivered: false,
      channel: 'queued',
      reason: err instanceof Error ? err.message : 'SMS_ERROR',
    };
  }
}

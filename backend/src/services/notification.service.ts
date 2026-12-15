import { query } from '../config/db.js';
import { NotificationPreferences, NotificationType } from '../types/models.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import { maskPhone, sanitizeText } from '../utils/sanitize.js';
import { sendEmailNotification } from './email.service.js';
import { sendSmsNotification } from './sms.service.js';

interface CreateNotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
  dedupeKey?: string;
  dedupeWindowMinutes?: number;
}

const TYPE_TO_PREF_KEY: Partial<Record<NotificationType, keyof NotificationPreferences>> = {
  request_status: 'request_alerts',
  donor_match: 'donor_match_alerts',
  low_stock: 'low_stock_alerts',
  expiry_alert: 'expiry_alerts',
  verification_update: 'verification_alerts',
};

export async function createNotification(input: CreateNotificationInput): Promise<{ created: boolean; id?: string }> {
  const userRes = await query<{
    email: string;
    phone: string | null;
    is_active: boolean;
    is_deleted: boolean;
    notification_preferences: NotificationPreferences;
  }>(
    `SELECT email, phone, is_active, is_deleted, notification_preferences
     FROM profiles
     WHERE id = $1`,
    [input.userId]
  );

  const user = userRes.rows[0];
  if (!user || !user.is_active || user.is_deleted) {
    return { created: false };
  }

  const prefs = user.notification_preferences;
  const prefKey = TYPE_TO_PREF_KEY[input.type];
  if (prefKey && prefs && prefs[prefKey] === false) {
    return { created: false };
  }

  // Deduplication check to prevent repeated alert fatigue
  if (input.dedupeKey) {
    const windowMinutes = input.dedupeWindowMinutes ?? 240;
    const existing = await query<{ id: string }>(
      `SELECT id FROM notifications
       WHERE user_id = $1
         AND dedupe_key = $2
         AND created_at >= NOW() - ($3::text || ' minutes')::interval
       LIMIT 1`,
      [input.userId, input.dedupeKey, String(windowMinutes)]
    );
    if (existing.rows.length > 0) {
      return { created: false };
    }
  }

  if (prefs?.in_app === false && prefs?.email === false) {
    return { created: false };
  }

  const cleanTitle = sanitizeText(input.title);
  const cleanMessage = sanitizeText(input.message);

  const channels: string[] = ['In-app'];
  const maskedEmail = user.email.replace(/(^.).*(@.*$)/, '$1***$2');
  const maskedPhone = maskPhone(user.phone);

  let emailDelivered = false;
  if (prefs?.email !== false) {
    const emailResult = await sendEmailNotification({
      to: user.email,
      subject: `[LIFE LINK] ${cleanTitle}`,
      text: `${cleanMessage}\n\nManage your preferences or view details in your LIFE LINK dashboard.`,
    });
    emailDelivered = emailResult.delivered;
    channels.push(
      emailResult.delivered ? `Email sent (${maskedEmail})` : `Email queued (${maskedEmail})`
    );
  }

  let smsDelivered = false;
  if (user.phone) {
    const smsResult = await sendSmsNotification({
      toPhone: user.phone,
      message: `${cleanTitle}: ${cleanMessage}`,
    });
    smsDelivered = smsResult.delivered;
    if (smsResult.channel !== 'skipped') {
      channels.push(
        smsResult.delivered ? `SMS sent (${maskedPhone})` : `SMS queued (${maskedPhone})`
      );
    }
  }

  const deliverySummary = channels.join(' · ');

  const insertRes = await query<{ id: string }>(
    `INSERT INTO notifications (
       user_id, type, title, message, link, dedupe_key,
       email_sent, email_sent_at, sms_sent, sms_sent_at, delivery_summary
     )
     VALUES (
       $1, $2, $3, $4, $5, $6,
       $7, CASE WHEN $7 THEN NOW() ELSE NULL END,
       $8, CASE WHEN $8 THEN NOW() ELSE NULL END,
       $9
     )
     RETURNING id`,
    [
      input.userId,
      input.type,
      cleanTitle,
      cleanMessage,
      input.link ?? null,
      input.dedupeKey ?? null,
      emailDelivered,
      smsDelivered,
      deliverySummary,
    ]
  );

  return { created: true, id: insertRes.rows[0]?.id };
}

export async function listUserNotifications(userId: string, pageRaw?: unknown, limitRaw?: unknown) {
  const { page, limit, offset } = parsePagination(pageRaw, limitRaw, 50);

  const [rowsRes, countRes, unreadRes] = await Promise.all([
    query(
      `SELECT id, type, title, message, link, is_read, read_at, email_sent, sms_sent, delivery_summary, created_at
       FROM notifications
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT $2 OFFSET $3`,
      [userId, limit, offset]
    ),
    query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM notifications WHERE user_id = $1`, [userId]),
    query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM notifications WHERE user_id = $1 AND is_read = FALSE`,
      [userId]
    ),
  ]);

  return {
    items: rowsRes.rows,
    unreadCount: Number.parseInt(unreadRes.rows[0]?.count ?? '0', 10),
    pagination: buildPaginationMeta(Number.parseInt(countRes.rows[0]?.count ?? '0', 10), page, limit),
  };
}

export async function markNotificationRead(userId: string, notificationId: string): Promise<boolean> {
  const res = await query(
    `UPDATE notifications
     SET is_read = TRUE, read_at = NOW()
     WHERE id = $1 AND user_id = $2`,
    [notificationId, userId]
  );
  return (res.rowCount ?? 0) > 0;
}

export async function markAllNotificationsRead(userId: string): Promise<number> {
  const res = await query(
    `UPDATE notifications
     SET is_read = TRUE, read_at = NOW()
     WHERE user_id = $1 AND is_read = FALSE`,
    [userId]
  );
  return res.rowCount ?? 0;
}

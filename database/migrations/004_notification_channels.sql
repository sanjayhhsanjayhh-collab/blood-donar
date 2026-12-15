-- ============================================================================
-- LIFE LINK — 004 Notification Delivery Channels (Email & Phone SMS tracking)
-- ============================================================================
ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS sms_sent BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS sms_sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS delivery_summary TEXT;

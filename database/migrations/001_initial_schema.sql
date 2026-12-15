-- ============================================================================
-- LIFE LINK — 001 Initial PostgreSQL Schema
-- Normalized schema for Donor Management, Blood Requests, Inventory,
-- Notifications, Verification, and Auditing.
-- ============================================================================

-- Requires PostgreSQL 13+ (gen_random_uuid() is built into core)

-- ----------------------------------------------------------------------------
-- Enums
-- ----------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('donor', 'hospital', 'admin');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE blood_group AS ENUM ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE blood_component AS ENUM (
    'whole_blood',
    'packed_rbc',
    'platelets',
    'plasma',
    'cryoprecipitate'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE donor_availability AS ENUM ('available', 'unavailable', 'cooldown');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE verification_status AS ENUM ('pending', 'verified', 'rejected', 'suspended');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE organization_type AS ENUM ('hospital', 'blood_bank', 'clinic');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE request_priority AS ENUM ('routine', 'urgent', 'emergency');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE request_status AS ENUM (
    'submitted',
    'under_review',
    'verified',
    'matching_donors',
    'partially_fulfilled',
    'fulfilled',
    'cancelled',
    'rejected'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE match_status AS ENUM ('invited', 'accepted', 'declined', 'completed', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE unit_quality_status AS ENUM ('quarantined', 'passed', 'failed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE unit_status AS ENUM ('available', 'reserved', 'issued', 'expired', 'discarded');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE inventory_tx_type AS ENUM ('add', 'reserve', 'release', 'issue', 'expire', 'discard', 'reconcile');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE notification_type AS ENUM (
    'request_status',
    'donor_match',
    'low_stock',
    'expiry_alert',
    'verification_update',
    'system'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ----------------------------------------------------------------------------
-- Updated-at trigger helper
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ----------------------------------------------------------------------------
-- 1. profiles (1:1 with auth user)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  phone TEXT,
  role user_role NOT NULL DEFAULT 'donor',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  notification_preferences JSONB NOT NULL DEFAULT '{
    "in_app": true,
    "email": true,
    "request_alerts": true,
    "donor_match_alerts": true,
    "low_stock_alerts": true,
    "expiry_alerts": true,
    "verification_alerts": true
  }'::jsonb,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_active ON profiles(is_active, is_deleted);

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. donor_profiles
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS donor_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
  blood_group blood_group NOT NULL,
  date_of_birth DATE NOT NULL,
  city TEXT NOT NULL,
  district TEXT NOT NULL,
  pin_code TEXT NOT NULL CHECK (pin_code ~ '^[A-Za-z0-9\- ]{3,12}$'),
  availability_status donor_availability NOT NULL DEFAULT 'available',
  last_donation_date DATE,
  consent_public_discovery BOOLEAN NOT NULL DEFAULT FALSE,
  consent_emergency_contact BOOLEAN NOT NULL DEFAULT TRUE,
  hide_exact_district BOOLEAN NOT NULL DEFAULT FALSE,
  verification_status verification_status NOT NULL DEFAULT 'pending',
  verified_at TIMESTAMPTZ,
  verified_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  report_flag_count INTEGER NOT NULL DEFAULT 0 CHECK (report_flag_count >= 0),
  report_notes TEXT,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_donor_discovery
  ON donor_profiles (blood_group, city, district, availability_status, verification_status, consent_public_discovery)
  WHERE is_deleted = FALSE;

CREATE INDEX IF NOT EXISTS idx_donor_pin_code ON donor_profiles(pin_code) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_donor_last_donation ON donor_profiles(last_donation_date);

DROP TRIGGER IF EXISTS trg_donor_profiles_updated_at ON donor_profiles;
CREATE TRIGGER trg_donor_profiles_updated_at
  BEFORE UPDATE ON donor_profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. organizations (hospitals & blood banks)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(trim(name)) >= 2),
  organization_type organization_type NOT NULL DEFAULT 'hospital',
  license_number TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  address_line TEXT NOT NULL,
  city TEXT NOT NULL,
  district TEXT NOT NULL,
  pin_code TEXT NOT NULL,
  verification_status verification_status NOT NULL DEFAULT 'pending',
  verified_at TIMESTAMPTZ,
  verified_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orgs_city_status ON organizations(city, verification_status, is_active);

DROP TRIGGER IF EXISTS trg_organizations_updated_at ON organizations;
CREATE TRIGGER trg_organizations_updated_at
  BEFORE UPDATE ON organizations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. organization_members
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS organization_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  member_role TEXT NOT NULL DEFAULT 'coordinator' CHECK (member_role IN ('owner', 'coordinator', 'medical_officer', 'inventory_manager')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_org_members_user ON organization_members(user_id) WHERE is_active = TRUE;

DROP TRIGGER IF EXISTS trg_org_members_updated_at ON organization_members;
CREATE TRIGGER trg_org_members_updated_at
  BEFORE UPDATE ON organization_members
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. blood_requests
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS blood_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  requester_user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  blood_group blood_group NOT NULL,
  component_type blood_component NOT NULL DEFAULT 'whole_blood',
  quantity_units INTEGER NOT NULL CHECK (quantity_units > 0 AND quantity_units <= 100),
  fulfilled_units INTEGER NOT NULL DEFAULT 0 CHECK (fulfilled_units >= 0),
  hospital_name TEXT NOT NULL,
  city TEXT NOT NULL,
  district TEXT NOT NULL,
  required_date DATE NOT NULL,
  priority request_priority NOT NULL DEFAULT 'urgent',
  medical_contact_name TEXT NOT NULL,
  medical_contact_phone TEXT NOT NULL,
  request_reason TEXT NOT NULL CHECK (char_length(trim(request_reason)) >= 5),
  status request_status NOT NULL DEFAULT 'submitted',
  verification_status verification_status NOT NULL DEFAULT 'pending',
  verified_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  rejection_reason TEXT,
  idempotency_key TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (fulfilled_units <= quantity_units)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_blood_requests_idempotency
  ON blood_requests(idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_blood_requests_search
  ON blood_requests(status, verification_status, priority, blood_group, city, required_date);

CREATE INDEX IF NOT EXISTS idx_blood_requests_org ON blood_requests(organization_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_blood_requests_updated_at ON blood_requests;
CREATE TRIGGER trg_blood_requests_updated_at
  BEFORE UPDATE ON blood_requests
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. request_matches
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS request_matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES blood_requests(id) ON DELETE CASCADE,
  donor_id UUID NOT NULL REFERENCES donor_profiles(id) ON DELETE CASCADE,
  initiated_by UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  status match_status NOT NULL DEFAULT 'invited',
  donor_message TEXT,
  share_contact_with_requester BOOLEAN NOT NULL DEFAULT FALSE,
  responded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (request_id, donor_id)
);

CREATE INDEX IF NOT EXISTS idx_request_matches_donor ON request_matches(donor_id, status);
CREATE INDEX IF NOT EXISTS idx_request_matches_request ON request_matches(request_id, status);

DROP TRIGGER IF EXISTS trg_request_matches_updated_at ON request_matches;
CREATE TRIGGER trg_request_matches_updated_at
  BEFORE UPDATE ON request_matches
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ----------------------------------------------------------------------------
-- 7. donations (historical record of completed donations)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS donations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  donor_id UUID NOT NULL REFERENCES donor_profiles(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  request_id UUID REFERENCES blood_requests(id) ON DELETE SET NULL,
  blood_group blood_group NOT NULL,
  component_type blood_component NOT NULL DEFAULT 'whole_blood',
  units_donated INTEGER NOT NULL DEFAULT 1 CHECK (units_donated > 0 AND units_donated <= 4),
  donation_date DATE NOT NULL,
  screening_passed_note TEXT,
  recorded_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_donations_donor ON donations(donor_id, donation_date DESC);
CREATE INDEX IF NOT EXISTS idx_donations_org ON donations(organization_id, donation_date DESC);

DROP TRIGGER IF EXISTS trg_donations_updated_at ON donations;
CREATE TRIGGER trg_donations_updated_at
  BEFORE UPDATE ON donations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ----------------------------------------------------------------------------
-- 8. blood_units (transaction-safe blood inventory records)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS blood_units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  unit_identifier TEXT NOT NULL UNIQUE,
  blood_group blood_group NOT NULL,
  component_type blood_component NOT NULL,
  units_total INTEGER NOT NULL DEFAULT 1 CHECK (units_total > 0),
  units_available INTEGER NOT NULL DEFAULT 1 CHECK (units_available >= 0),
  units_reserved INTEGER NOT NULL DEFAULT 0 CHECK (units_reserved >= 0),
  units_issued INTEGER NOT NULL DEFAULT 0 CHECK (units_issued >= 0),
  collection_date DATE NOT NULL,
  expiration_date DATE NOT NULL,
  storage_location TEXT NOT NULL,
  quality_status unit_quality_status NOT NULL DEFAULT 'passed',
  status unit_status NOT NULL DEFAULT 'available',
  created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (expiration_date > collection_date),
  CHECK (units_available + units_reserved + units_issued <= units_total)
);

CREATE INDEX IF NOT EXISTS idx_blood_units_org_bg
  ON blood_units(organization_id, blood_group, component_type, status, expiration_date);

CREATE INDEX IF NOT EXISTS idx_blood_units_expiry
  ON blood_units(expiration_date, status);

DROP TRIGGER IF EXISTS trg_blood_units_updated_at ON blood_units;
CREATE TRIGGER trg_blood_units_updated_at
  BEFORE UPDATE ON blood_units
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ----------------------------------------------------------------------------
-- 9. inventory_transactions (immutable ledger)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS inventory_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  blood_unit_id UUID NOT NULL REFERENCES blood_units(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  request_id UUID REFERENCES blood_requests(id) ON DELETE SET NULL,
  transaction_type inventory_tx_type NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  previous_available INTEGER NOT NULL CHECK (previous_available >= 0),
  new_available INTEGER NOT NULL CHECK (new_available >= 0),
  previous_reserved INTEGER NOT NULL DEFAULT 0 CHECK (previous_reserved >= 0),
  new_reserved INTEGER NOT NULL DEFAULT 0 CHECK (new_reserved >= 0),
  notes TEXT,
  performed_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inv_tx_org ON inventory_transactions(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inv_tx_unit ON inventory_transactions(blood_unit_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 10. notifications
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  type notification_type NOT NULL DEFAULT 'system',
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  link TEXT,
  dedupe_key TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  email_sent BOOLEAN NOT NULL DEFAULT FALSE,
  email_sent_at TIMESTAMPTZ,
  sms_sent BOOLEAN NOT NULL DEFAULT FALSE,
  sms_sent_at TIMESTAMPTZ,
  delivery_summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications(user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_dedupe ON notifications(user_id, dedupe_key, created_at DESC)
  WHERE dedupe_key IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 11. verification_records
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS verification_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type TEXT NOT NULL CHECK (entity_type IN ('donor', 'organization', 'blood_request', 'donor_report')),
  entity_id UUID NOT NULL,
  status verification_status NOT NULL,
  reviewer_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  notes TEXT,
  evidence_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_verification_entity ON verification_records(entity_type, entity_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 12. audit_logs (immutable security & administrative trail)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  actor_role user_role,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  ip_address TEXT,
  user_agent TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON audit_logs(actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entity_type, entity_id);

-- ----------------------------------------------------------------------------
-- Public contact inquiries (functional contact form persistence)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS contact_inquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'resolved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

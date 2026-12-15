-- ============================================================================
-- LIFE LINK — 002 Supabase Row Level Security (RLS) Policies & Auth Hooks
-- Run this migration on Supabase PostgreSQL after 001_initial_schema.sql.
-- ============================================================================

-- Helper functions for RLS role & membership resolution
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() AND is_deleted = FALSE;
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin' AND is_active = TRUE AND is_deleted = FALSE
  );
$$;

CREATE OR REPLACE FUNCTION public.is_verified_org_member(org_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members om
    JOIN public.organizations o ON o.id = om.organization_id
    WHERE om.organization_id = org_id
      AND om.user_id = auth.uid()
      AND om.is_active = TRUE
      AND o.is_active = TRUE
      AND o.verification_status = 'verified'
  );
$$;

-- Enable RLS across all tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE donor_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE blood_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE request_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE donations ENABLE ROW LEVEL SECURITY;
ALTER TABLE blood_units ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE verification_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE contact_inquiries ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- profiles policies (users cannot escalate their own role)
-- ----------------------------------------------------------------------------
CREATE POLICY "profiles_select_own_or_admin" ON profiles
  FOR SELECT USING (id = auth.uid() OR public.is_admin());

CREATE POLICY "profiles_update_own_safe" ON profiles
  FOR UPDATE USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
  );

CREATE POLICY "profiles_admin_all" ON profiles
  FOR ALL USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- donor_profiles policies (privacy-preserving discovery)
-- ----------------------------------------------------------------------------
CREATE POLICY "donor_select_self_or_admin" ON donor_profiles
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

-- Verified, consenting donors are discoverable only via anonymized views / API;
-- direct table read is restricted to authenticated verified hospitals/admins or self.
CREATE POLICY "donor_select_verified_org" ON donor_profiles
  FOR SELECT USING (
    verification_status = 'verified'
    AND consent_public_discovery = TRUE
    AND is_deleted = FALSE
    AND EXISTS (
      SELECT 1 FROM public.organization_members om
      JOIN public.organizations o ON o.id = om.organization_id
      WHERE om.user_id = auth.uid()
        AND om.is_active = TRUE
        AND o.verification_status = 'verified'
    )
  );

CREATE POLICY "donor_insert_self" ON donor_profiles
  FOR INSERT WITH CHECK (user_id = auth.uid() AND verification_status = 'pending');

CREATE POLICY "donor_update_self_no_escalation" ON donor_profiles
  FOR UPDATE USING (user_id = auth.uid())
  WITH CHECK (
    user_id = auth.uid()
    AND verification_status = (SELECT dp.verification_status FROM public.donor_profiles dp WHERE dp.user_id = auth.uid())
  );

CREATE POLICY "donor_admin_all" ON donor_profiles
  FOR ALL USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- organizations & organization_members
-- ----------------------------------------------------------------------------
CREATE POLICY "orgs_public_read_verified" ON organizations
  FOR SELECT USING (verification_status = 'verified' AND is_active = TRUE);

CREATE POLICY "orgs_member_read" ON organizations
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.organization_members om WHERE om.organization_id = id AND om.user_id = auth.uid())
    OR public.is_admin()
  );

CREATE POLICY "orgs_admin_all" ON organizations
  FOR ALL USING (public.is_admin());

CREATE POLICY "org_members_read_self_or_admin" ON organization_members
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

-- ----------------------------------------------------------------------------
-- blood_requests
-- ----------------------------------------------------------------------------
CREATE POLICY "requests_public_verified_read" ON blood_requests
  FOR SELECT USING (
    verification_status = 'verified'
    AND status IN ('verified', 'matching_donors', 'partially_fulfilled')
  );

CREATE POLICY "requests_requester_or_org_read" ON blood_requests
  FOR SELECT USING (
    requester_user_id = auth.uid()
    OR (organization_id IS NOT NULL AND public.is_verified_org_member(organization_id))
    OR public.is_admin()
  );

CREATE POLICY "requests_insert_authenticated" ON blood_requests
  FOR INSERT WITH CHECK (
    requester_user_id = auth.uid()
    AND verification_status = 'pending'
    AND status = 'submitted'
  );

CREATE POLICY "requests_admin_all" ON blood_requests
  FOR ALL USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- request_matches
-- ----------------------------------------------------------------------------
CREATE POLICY "matches_donor_or_requester_read" ON request_matches
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.donor_profiles dp WHERE dp.id = donor_id AND dp.user_id = auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.blood_requests br
      WHERE br.id = request_id AND (br.requester_user_id = auth.uid() OR public.is_verified_org_member(br.organization_id))
    )
    OR public.is_admin()
  );

CREATE POLICY "matches_donor_respond" ON request_matches
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM public.donor_profiles dp WHERE dp.id = donor_id AND dp.user_id = auth.uid())
  );

-- ----------------------------------------------------------------------------
-- donations
-- ----------------------------------------------------------------------------
CREATE POLICY "donations_donor_or_org_read" ON donations
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.donor_profiles dp WHERE dp.id = donor_id AND dp.user_id = auth.uid())
    OR (organization_id IS NOT NULL AND public.is_verified_org_member(organization_id))
    OR public.is_admin()
  );

-- ----------------------------------------------------------------------------
-- blood_units & inventory_transactions (strictly verified organizations + admin)
-- ----------------------------------------------------------------------------
CREATE POLICY "units_org_member_manage" ON blood_units
  FOR ALL USING (public.is_verified_org_member(organization_id) OR public.is_admin())
  WITH CHECK (public.is_verified_org_member(organization_id) OR public.is_admin());

CREATE POLICY "inv_tx_org_member_read" ON inventory_transactions
  FOR SELECT USING (public.is_verified_org_member(organization_id) OR public.is_admin());

-- ----------------------------------------------------------------------------
-- notifications
-- ----------------------------------------------------------------------------
CREATE POLICY "notifications_own_read_update" ON notifications
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "notifications_own_update" ON notifications
  FOR UPDATE USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- verification_records & audit_logs (admin only)
-- ----------------------------------------------------------------------------
CREATE POLICY "verification_admin_only" ON verification_records
  FOR ALL USING (public.is_admin());

CREATE POLICY "audit_logs_admin_read" ON audit_logs
  FOR SELECT USING (public.is_admin());

CREATE POLICY "contact_inquiries_public_insert" ON contact_inquiries
  FOR INSERT WITH CHECK (true);

CREATE POLICY "contact_inquiries_admin_read" ON contact_inquiries
  FOR SELECT USING (public.is_admin());

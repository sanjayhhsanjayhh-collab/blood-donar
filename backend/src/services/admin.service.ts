import { query, withTransaction } from '../config/db.js';
import { AuthenticatedUser, UserRole, VerificationStatus } from '../types/models.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import { sanitizeText } from '../utils/sanitize.js';
import { recordAuditLog } from './audit.service.js';
import { createNotification } from './notification.service.js';

export async function getAdminAnalytics(filters: {
  fromDate?: string;
  toDate?: string;
  city?: string;
  organizationId?: string;
}) {
  const reqConditions: string[] = [];
  const reqParams: unknown[] = [];

  if (filters.fromDate) {
    reqParams.push(filters.fromDate);
    reqConditions.push(`created_at >= $${reqParams.length}::date`);
  }
  if (filters.toDate) {
    reqParams.push(filters.toDate);
    reqConditions.push(`created_at <= ($${reqParams.length}::date + INTERVAL '1 day')`);
  }
  if (filters.city) {
    reqParams.push(`%${filters.city.trim()}%`);
    reqConditions.push(`city ILIKE $${reqParams.length}`);
  }
  if (filters.organizationId) {
    reqParams.push(filters.organizationId);
    reqConditions.push(`organization_id = $${reqParams.length}`);
  }

  const reqWhere = reqConditions.length > 0 ? `WHERE ${reqConditions.join(' AND ')}` : '';

  const [
    donorCountsRes,
    requestCountsRes,
    inventoryOverviewRes,
    bloodGroupDistRes,
    donationTrendsRes,
    fulfillmentTrendsRes,
    recentActivitiesRes,
    alertsRes,
  ] = await Promise.all([
    query(
      `SELECT
         COUNT(*) FILTER (WHERE is_deleted = FALSE)::int AS total_donors,
         COUNT(*) FILTER (WHERE is_deleted = FALSE AND verification_status = 'verified')::int AS verified_donors,
         COUNT(*) FILTER (WHERE is_deleted = FALSE AND verification_status = 'pending')::int AS pending_donors,
         COUNT(*) FILTER (WHERE is_deleted = FALSE AND report_flag_count > 0)::int AS flagged_donors
       FROM donor_profiles`
    ),
    query(
      `SELECT
         COUNT(*) FILTER (WHERE status IN ('submitted', 'under_review', 'verified', 'matching_donors', 'partially_fulfilled'))::int AS active_requests,
         COUNT(*) FILTER (WHERE verification_status = 'pending')::int AS pending_verification,
         COUNT(*) FILTER (WHERE status = 'fulfilled')::int AS fulfilled_requests,
         COUNT(*)::int AS total_requests
       FROM blood_requests ${reqWhere}`,
      reqParams
    ),
    query(
      `SELECT
         COALESCE(SUM(units_available), 0)::int AS units_available,
         COALESCE(SUM(units_reserved), 0)::int AS units_reserved,
         COALESCE(SUM(units_issued), 0)::int AS units_issued,
         COUNT(*) FILTER (WHERE expiration_date <= CURRENT_DATE + INTERVAL '5 days' AND status IN ('available', 'reserved'))::int AS expiring_soon,
         COUNT(*) FILTER (WHERE status = 'expired')::int AS expired_units
       FROM blood_units`
    ),
    query(
      `SELECT blood_group,
              COUNT(*)::int AS donor_count
       FROM donor_profiles
       WHERE is_deleted = FALSE
       GROUP BY blood_group
       ORDER BY blood_group`
    ),
    query(
      `SELECT TO_CHAR(DATE_TRUNC('month', donation_date), 'YYYY-MM') AS month,
              COALESCE(SUM(units_donated), 0)::int AS units_donated
       FROM donations
       GROUP BY DATE_TRUNC('month', donation_date)
       ORDER BY DATE_TRUNC('month', donation_date) ASC
       LIMIT 12`
    ),
    query(
      `SELECT TO_CHAR(DATE_TRUNC('month', created_at), 'YYYY-MM') AS month,
              COUNT(*)::int AS total_requests,
              COUNT(*) FILTER (WHERE status = 'fulfilled')::int AS fulfilled_requests
       FROM blood_requests
       GROUP BY DATE_TRUNC('month', created_at)
       ORDER BY DATE_TRUNC('month', created_at) ASC
       LIMIT 12`
    ),
    query(
      `SELECT al.id, al.action, al.entity_type, al.entity_id, al.actor_role, al.created_at,
              p.full_name AS actor_name
       FROM audit_logs al
       LEFT JOIN profiles p ON p.id = al.actor_id
       ORDER BY al.created_at DESC
       LIMIT 20`
    ),
    query(
      `SELECT
         (SELECT COUNT(*)::int FROM organizations WHERE verification_status = 'pending') AS pending_organizations,
         (SELECT COUNT(*)::int FROM donor_profiles WHERE report_flag_count > 0 AND is_deleted = FALSE) AS reported_donors,
         (SELECT COUNT(*)::int FROM blood_units WHERE expiration_date <= CURRENT_DATE + INTERVAL '5 days' AND status IN ('available', 'reserved')) AS expiring_inventory_lots`
    ),
  ]);

  return {
    donors: donorCountsRes.rows[0],
    requests: requestCountsRes.rows[0],
    inventory: inventoryOverviewRes.rows[0],
    bloodGroupDistribution: bloodGroupDistRes.rows,
    monthlyDonationTrends: donationTrendsRes.rows,
    requestFulfillmentTrends: fulfillmentTrendsRes.rows,
    recentActivities: recentActivitiesRes.rows,
    alerts: alertsRes.rows[0],
  };
}

export async function listUsersForAdmin(pageRaw?: unknown, limitRaw?: unknown, role?: string) {
  const { page, limit, offset } = parsePagination(pageRaw, limitRaw, 50);
  const params: unknown[] = [];
  const conditions: string[] = ['p.is_deleted = FALSE'];

  if (role) {
    params.push(role);
    conditions.push(`p.role = $${params.length}`);
  }

  const where = `WHERE ${conditions.join(' AND ')}`;
  const [countRes, rowsRes] = await Promise.all([
    query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM profiles p ${where}`, params),
    query(
      `SELECT p.id, p.email, p.full_name, p.phone, p.role, p.is_active, p.last_login_at, p.created_at,
              dp.id AS donor_profile_id, dp.blood_group, dp.city AS donor_city,
              dp.consent_public_discovery, dp.verification_status AS donor_verification_status,
              dp.report_flag_count, dp.report_notes,
              o.id AS organization_id, o.name AS organization_name, o.verification_status AS organization_verification_status
       FROM profiles p
       LEFT JOIN donor_profiles dp ON dp.user_id = p.id AND dp.is_deleted = FALSE
       LEFT JOIN organization_members om ON om.user_id = p.id AND om.is_active = TRUE
       LEFT JOIN organizations o ON o.id = om.organization_id
       ${where}
       ORDER BY p.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    ),
  ]);

  return {
    items: rowsRes.rows,
    pagination: buildPaginationMeta(Number.parseInt(countRes.rows[0]?.count ?? '0', 10), page, limit),
  };
}

export async function updateUserAccess(
  admin: AuthenticatedUser,
  targetUserId: string,
  updates: { role?: UserRole; isActive?: boolean }
) {
  if (admin.id === targetUserId) {
    if (updates.isActive === false) {
      throw new ForbiddenError('You cannot suspend your own administrator account');
    }
    if (updates.role && updates.role !== 'admin') {
      throw new ForbiddenError('You cannot remove your own administrator role');
    }
  }

  const res = await query(
    `UPDATE profiles
     SET role = COALESCE($2, role),
         is_active = COALESCE($3, is_active)
     WHERE id = $1 AND is_deleted = FALSE
     RETURNING id, email, full_name, role, is_active`,
    [targetUserId, updates.role ?? null, updates.isActive ?? null]
  );

  if (!res.rows[0]) {
    throw new NotFoundError('User not found');
  }

  await recordAuditLog({
    actorId: admin.id,
    actorRole: admin.role,
    action: 'USER_ACCESS_UPDATED',
    entityType: 'profile',
    entityId: targetUserId,
    metadata: updates,
  });

  return res.rows[0];
}

export async function listOrganizationsForAdmin() {
  const res = await query(
    `SELECT o.*,
            (SELECT COUNT(*)::int FROM blood_units bu WHERE bu.organization_id = o.id AND bu.status = 'available') AS active_unit_lots
     FROM organizations o
     ORDER BY
       CASE o.verification_status WHEN 'pending' THEN 1 ELSE 2 END,
       o.created_at DESC`
  );
  return res.rows;
}

export async function verifyOrganization(
  admin: AuthenticatedUser,
  organizationId: string,
  input: { status: VerificationStatus; notes?: string }
) {
  const org = await withTransaction(async (client) => {
    const res = await client.query(
      `UPDATE organizations
       SET verification_status = $2::verification_status,
           verified_at = CASE WHEN $4 THEN NOW() ELSE verified_at END,
           verified_by = $3
       WHERE id = $1
       RETURNING *`,
      [organizationId, input.status, admin.id, input.status === 'verified']
    );

    if (!res.rows[0]) {
      throw new NotFoundError('Organization not found');
    }

    await client.query(
      `INSERT INTO verification_records (entity_type, entity_id, status, reviewer_id, notes)
       VALUES ('organization', $1, $2, $3, $4)`,
      [organizationId, input.status, admin.id, input.notes ? sanitizeText(input.notes) : null]
    );

    return res.rows[0];
  });

  const members = await query<{ user_id: string }>(
    `SELECT user_id FROM organization_members WHERE organization_id = $1 AND is_active = TRUE`,
    [organizationId]
  );
  for (const m of members.rows) {
    await createNotification({
      userId: m.user_id,
      type: 'verification_update',
      title: `Organization status: ${input.status}`,
      message: `Your organization verification status has been updated to '${input.status}'.`,
      link: '/hospital',
      dedupeKey: `org-verif-${organizationId}-${input.status}`,
    });
  }

  await recordAuditLog({
    actorId: admin.id,
    actorRole: admin.role,
    action: `ORGANIZATION_${input.status.toUpperCase()}`,
    entityType: 'organization',
    entityId: organizationId,
    metadata: { notes: input.notes ?? null },
  });

  return org;
}

export async function verifyDonorProfile(
  admin: AuthenticatedUser,
  donorId: string,
  input: { status: VerificationStatus; notes?: string }
) {
  const donor = await withTransaction(async (client) => {
    const res = await client.query(
      `UPDATE donor_profiles
       SET verification_status = $2::verification_status,
           verified_at = CASE WHEN $4 THEN NOW() ELSE verified_at END,
           verified_by = $3,
           report_flag_count = CASE WHEN $4 THEN 0 ELSE report_flag_count END
       WHERE id = $1 AND is_deleted = FALSE
       RETURNING *`,
      [donorId, input.status, admin.id, input.status === 'verified']
    );

    if (!res.rows[0]) {
      throw new NotFoundError('Donor profile not found');
    }

    await client.query(
      `INSERT INTO verification_records (entity_type, entity_id, status, reviewer_id, notes)
       VALUES ('donor', $1, $2, $3, $4)`,
      [donorId, input.status, admin.id, input.notes ? sanitizeText(input.notes) : null]
    );

    return res.rows[0];
  });

  await createNotification({
    userId: donor.user_id as string,
    type: 'verification_update',
    title: `Donor profile ${input.status}`,
    message: `Your LIFE LINK donor profile verification status is now '${input.status}'.`,
    link: '/donor',
    dedupeKey: `donor-verif-${donorId}-${input.status}`,
  });

  await recordAuditLog({
    actorId: admin.id,
    actorRole: admin.role,
    action: `DONOR_${input.status.toUpperCase()}`,
    entityType: 'donor_profile',
    entityId: donorId,
    metadata: { notes: input.notes ?? null },
  });

  return donor;
}

export async function listDonorReports() {
  const res = await query(
    `SELECT dp.id AS donor_id, dp.blood_group, dp.city, dp.verification_status,
            dp.report_flag_count, dp.report_notes, p.full_name, p.email,
            vr.id AS verification_record_id, vr.notes AS report_reason, vr.created_at AS reported_at
     FROM donor_profiles dp
     JOIN profiles p ON p.id = dp.user_id
     LEFT JOIN verification_records vr ON vr.entity_id = dp.id AND vr.entity_type = 'donor_report'
     WHERE dp.is_deleted = FALSE AND (dp.report_flag_count > 0 OR vr.id IS NOT NULL)
     ORDER BY dp.report_flag_count DESC, vr.created_at DESC NULLS LAST`
  );
  return res.rows;
}

export async function listAuditLogs(pageRaw?: unknown, limitRaw?: unknown) {
  const { page, limit, offset } = parsePagination(pageRaw, limitRaw, 100);
  const [countRes, rowsRes] = await Promise.all([
    query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM audit_logs`),
    query(
      `SELECT al.*, p.full_name AS actor_name, p.email AS actor_email
       FROM audit_logs al
       LEFT JOIN profiles p ON p.id = al.actor_id
       ORDER BY al.created_at DESC
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    ),
  ]);

  return {
    items: rowsRes.rows,
    pagination: buildPaginationMeta(Number.parseInt(countRes.rows[0]?.count ?? '0', 10), page, limit),
  };
}

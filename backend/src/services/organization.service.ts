import { query, withTransaction } from '../config/db.js';
import { AuthenticatedUser } from '../types/models.js';
import { ConflictError, NotFoundError } from '../utils/errors.js';
import { sanitizeText } from '../utils/sanitize.js';
import { recordAuditLog } from './audit.service.js';

export async function registerOrganizationForUser(
  user: AuthenticatedUser,
  input: {
    name: string;
    organizationType: 'hospital' | 'blood_bank' | 'clinic';
    licenseNumber: string;
    email: string;
    phone: string;
    addressLine: string;
    city: string;
    district: string;
    pinCode: string;
  }
) {
  const existingMembership = await query<{ organization_id: string }>(
    `SELECT organization_id FROM organization_members WHERE user_id = $1 AND is_active = TRUE`,
    [user.id]
  );
  if (existingMembership.rows.length > 0) {
    throw new ConflictError('Account is already linked to an active organization');
  }

  const org = await withTransaction(async (client) => {
    const orgRes = await client.query(
      `INSERT INTO organizations (
         name, organization_type, license_number, email, phone,
         address_line, city, district, pin_code, verification_status
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'pending')
       RETURNING *`,
      [
        sanitizeText(input.name),
        input.organizationType,
        sanitizeText(input.licenseNumber),
        input.email.toLowerCase().trim(),
        sanitizeText(input.phone),
        sanitizeText(input.addressLine),
        sanitizeText(input.city),
        sanitizeText(input.district),
        sanitizeText(input.pinCode),
      ]
    );

    const createdOrg = orgRes.rows[0]!;
    await client.query(
      `INSERT INTO organization_members (organization_id, user_id, member_role, is_active)
       VALUES ($1, $2, 'owner', TRUE)`,
      [createdOrg.id, user.id]
    );
    return createdOrg;
  });

  await recordAuditLog({
    actorId: user.id,
    actorRole: user.role,
    action: 'ORGANIZATION_REGISTERED',
    entityType: 'organization',
    entityId: org!.id as string,
  });

  return org;
}

export async function getMyOrganizationSummary(user: AuthenticatedUser) {
  if (!user.organizationId) {
    throw new NotFoundError('No organization linked to this account');
  }

  const [orgRes, reqStatsRes, invStatsRes, fulfillmentHistoryRes] = await Promise.all([
    query(`SELECT * FROM organizations WHERE id = $1`, [user.organizationId]),
    query(
      `SELECT
         COUNT(*)::int AS total_requests,
         COUNT(*) FILTER (WHERE status IN ('submitted', 'under_review', 'verified', 'matching_donors', 'partially_fulfilled'))::int AS active_requests,
         COUNT(*) FILTER (WHERE status = 'fulfilled')::int AS fulfilled_requests,
         COUNT(*) FILTER (WHERE verification_status = 'pending')::int AS pending_verification
       FROM blood_requests
       WHERE organization_id = $1`,
      [user.organizationId]
    ),
    query(
      `SELECT
         COALESCE(SUM(units_available), 0)::int AS total_available,
         COALESCE(SUM(units_reserved), 0)::int AS total_reserved,
         COALESCE(SUM(units_issued), 0)::int AS total_issued,
         COUNT(*) FILTER (WHERE expiration_date <= CURRENT_DATE + INTERVAL '5 days' AND status IN ('available', 'reserved'))::int AS expiring_soon
       FROM blood_units
       WHERE organization_id = $1`,
      [user.organizationId]
    ),
    query(
      `SELECT id, blood_group, component_type, quantity_units, fulfilled_units, status, priority, required_date, updated_at
       FROM blood_requests
       WHERE organization_id = $1 AND status IN ('partially_fulfilled', 'fulfilled')
       ORDER BY updated_at DESC
       LIMIT 25`,
      [user.organizationId]
    ),
  ]);

  if (!orgRes.rows[0]) {
    throw new NotFoundError('Organization not found');
  }

  return {
    organization: orgRes.rows[0],
    requestStats: reqStatsRes.rows[0],
    inventoryStats: invStatsRes.rows[0],
    fulfillmentHistory: fulfillmentHistoryRes.rows,
  };
}

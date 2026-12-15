import { query } from '../config/db.js';
import { sanitizeText } from '../utils/sanitize.js';

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;

/**
 * Derives real-time platform overview metrics directly from PostgreSQL.
 * Zero fabricated or hardcoded donor counts.
 */
export async function getPublicOverview() {
  const [inventoryByGroupRes, verifiedHospitalsRes, networkCountsRes] = await Promise.all([
    query<{ blood_group: string; available_units: string }>(
      `SELECT bu.blood_group, COALESCE(SUM(bu.units_available), 0)::text AS available_units
       FROM blood_units bu
       JOIN organizations o ON o.id = bu.organization_id
       WHERE o.verification_status = 'verified'
         AND o.is_active = TRUE
         AND bu.status = 'available'
         AND bu.quality_status = 'passed'
         AND bu.expiration_date > CURRENT_DATE
       GROUP BY bu.blood_group`
    ),
    query(
      `SELECT id, name, organization_type, city, district
       FROM organizations
       WHERE verification_status = 'verified' AND is_active = TRUE
       ORDER BY name ASC
       LIMIT 12`
    ),
    query<{
      verified_donors: string;
      verified_organizations: string;
      active_verified_requests: string;
      fulfilled_requests: string;
    }>(
      `SELECT
         (SELECT COUNT(*)::text FROM donor_profiles WHERE verification_status = 'verified' AND is_deleted = FALSE) AS verified_donors,
         (SELECT COUNT(*)::text FROM organizations WHERE verification_status = 'verified' AND is_active = TRUE) AS verified_organizations,
         (SELECT COUNT(*)::text FROM blood_requests WHERE verification_status = 'verified' AND status IN ('verified', 'matching_donors', 'partially_fulfilled')) AS active_verified_requests,
         (SELECT COUNT(*)::text FROM blood_requests WHERE status = 'fulfilled') AS fulfilled_requests`
    ),
  ]);

  const invMap = new Map<string, number>();
  for (const row of inventoryByGroupRes.rows) {
    invMap.set(row.blood_group, Number.parseInt(row.available_units, 10));
  }

  const bloodGroupOverview = BLOOD_GROUPS.map((group) => ({
    bloodGroup: group,
    availableUnits: invMap.get(group) ?? 0,
  }));

  const counts = networkCountsRes.rows[0];
  return {
    bloodGroupOverview,
    verifiedHospitals: verifiedHospitalsRes.rows,
    metrics: {
      verifiedDonors: Number.parseInt(counts?.verified_donors ?? '0', 10),
      verifiedOrganizations: Number.parseInt(counts?.verified_organizations ?? '0', 10),
      activeVerifiedRequests: Number.parseInt(counts?.active_verified_requests ?? '0', 10),
      fulfilledRequests: Number.parseInt(counts?.fulfilled_requests ?? '0', 10),
    },
  };
}

export async function submitContactInquiry(input: {
  name: string;
  email: string;
  subject: string;
  message: string;
}) {
  const res = await query(
    `INSERT INTO contact_inquiries (name, email, subject, message)
     VALUES ($1, $2, $3, $4)
     RETURNING id, created_at`,
    [
      sanitizeText(input.name),
      input.email.toLowerCase().trim(),
      sanitizeText(input.subject),
      sanitizeText(input.message),
    ]
  );
  return res.rows[0];
}

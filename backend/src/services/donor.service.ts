import { query, withTransaction } from '../config/db.js';
import { BloodGroup } from '../types/models.js';
import { COMPATIBLE_DONOR_GROUPS, DONATION_INTERVAL_DAYS, evaluateDonationInterval } from '../utils/bloodRules.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import { maskDonorDisplayName, maskPhone, sanitizeText } from '../utils/sanitize.js';
import { recordAuditLog } from './audit.service.js';
import { createNotification } from './notification.service.js';

export interface DonorSearchFilters {
  bloodGroup?: string;
  city?: string;
  district?: string;
  pinCode?: string;
  availability?: string;
  intervalEligibleOnly?: boolean;
  verifiedOnly?: boolean;
  sortBy?: 'recent' | 'last_donation' | 'city';
  page?: number;
  limit?: number;
}

/**
 * Privacy-preserving donor discovery.
 * Only verified, active, consenting donors are discoverable.
 * Exact home addresses, DOB, emails, and personal phone numbers are NEVER returned.
 */
export async function searchDiscoverableDonors(filters: DonorSearchFilters) {
  const { page, limit, offset } = parsePagination(filters.page, filters.limit, 50);

  const conditions: string[] = [
    'dp.is_deleted = FALSE',
    'p.is_deleted = FALSE',
    'p.is_active = TRUE',
    'dp.consent_public_discovery = TRUE',
    "dp.verification_status = 'verified'",
  ];
  const params: unknown[] = [];

  if (filters.bloodGroup) {
    params.push(filters.bloodGroup);
    conditions.push(`dp.blood_group = $${params.length}`);
  }
  if (filters.city) {
    params.push(`%${filters.city.trim()}%`);
    conditions.push(`dp.city ILIKE $${params.length}`);
  }
  if (filters.district) {
    params.push(`%${filters.district.trim()}%`);
    conditions.push(`dp.district ILIKE $${params.length} AND dp.hide_exact_district = FALSE`);
  }
  if (filters.pinCode) {
    params.push(`${filters.pinCode.trim()}%`);
    conditions.push(`dp.pin_code LIKE $${params.length}`);
  }
  if (filters.availability) {
    params.push(filters.availability);
    conditions.push(`dp.availability_status = $${params.length}`);
  }
  if (filters.intervalEligibleOnly) {
    params.push(String(DONATION_INTERVAL_DAYS));
    conditions.push(
      `(dp.last_donation_date IS NULL OR dp.last_donation_date <= CURRENT_DATE - ($${params.length}::text || ' days')::interval)`
    );
  }

  const whereClause = conditions.join(' AND ');

  const orderBy =
    filters.sortBy === 'last_donation'
      ? 'dp.last_donation_date ASC NULLS FIRST'
      : filters.sortBy === 'city'
        ? 'dp.city ASC, dp.updated_at DESC'
        : 'dp.updated_at DESC';

  const countSql = `
    SELECT COUNT(*)::text AS count
    FROM donor_profiles dp
    JOIN profiles p ON p.id = dp.user_id
    WHERE ${whereClause}
  `;

  const dataSql = `
    SELECT dp.id, dp.blood_group, dp.city, dp.district, dp.pin_code,
           dp.availability_status, dp.last_donation_date, dp.verification_status,
           dp.consent_emergency_contact, dp.hide_exact_district, dp.updated_at,
           p.full_name
    FROM donor_profiles dp
    JOIN profiles p ON p.id = dp.user_id
    WHERE ${whereClause}
    ORDER BY ${orderBy}
    LIMIT $${params.length + 1} OFFSET $${params.length + 2}
  `;

  const [countRes, rowsRes, pendingRes] = await Promise.all([
    query<{ count: string }>(countSql, params),
    query<{
      id: string;
      blood_group: string;
      city: string;
      district: string;
      pin_code: string;
      availability_status: string;
      last_donation_date: string | null;
      verification_status: string;
      consent_emergency_contact: boolean;
      hide_exact_district: boolean;
      updated_at: string;
      full_name: string;
    }>(dataSql, [...params, limit, offset]),
    query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
       FROM donor_profiles dp
       JOIN profiles p ON p.id = dp.user_id
       WHERE dp.is_deleted = FALSE AND p.is_deleted = FALSE AND dp.verification_status = 'pending'`
    ),
  ]);

  const donors = rowsRes.rows.map((row) => {
    const interval = evaluateDonationInterval(row.last_donation_date);
    return {
      id: row.id,
      displayName: maskDonorDisplayName(row.full_name),
      bloodGroup: row.blood_group,
      city: row.city,
      district: row.hide_exact_district ? 'Protected' : row.district,
      pinPrefix: `${row.pin_code.slice(0, 3)}***`,
      availabilityStatus: row.availability_status,
      verificationStatus: row.verification_status,
      consentEmergencyContact: row.consent_emergency_contact,
      lastDonationDate: row.last_donation_date,
      intervalCheck: interval,
      medicalDisclaimer:
        'Profile interval data does not confirm medical eligibility. Qualified clinical screening is required.',
    };
  });

  const total = Number.parseInt(countRes.rows[0]?.count ?? '0', 10);
  const pendingDonorsCount = Number.parseInt(pendingRes.rows[0]?.count ?? '0', 10);
  return {
    items: donors,
    pendingDonorsCount,
    pagination: buildPaginationMeta(total, page, limit),
  };
}

export async function getOwnDonorProfile(userId: string) {
  const res = await query(
    `SELECT dp.*, p.email, p.full_name, p.phone, p.notification_preferences
     FROM donor_profiles dp
     JOIN profiles p ON p.id = dp.user_id
     WHERE dp.user_id = $1 AND dp.is_deleted = FALSE`,
    [userId]
  );

  const donor = res.rows[0];
  if (!donor) {
    throw new NotFoundError('Donor profile not found');
  }

  const intervalCheck = evaluateDonationInterval(donor.last_donation_date as string | null);

  // Blood groups this donor can donate red cells to
  const compatibleRecipientGroups = (Object.keys(COMPATIBLE_DONOR_GROUPS) as BloodGroup[]).filter(
    (recipientBg) => COMPATIBLE_DONOR_GROUPS[recipientBg].includes(donor.blood_group as BloodGroup)
  );

  const [donationsRes, matchesRes, matchedRequestsRes, pendingRequestsCountRes] = await Promise.all([
    query(
      `SELECT d.id, d.blood_group, d.component_type, d.units_donated, d.donation_date,
              d.screening_passed_note, o.name AS organization_name, o.city
       FROM donations d
       LEFT JOIN organizations o ON o.id = d.organization_id
       WHERE d.donor_id = $1
       ORDER BY d.donation_date DESC
       LIMIT 25`,
      [donor.id]
    ),
    query(
      `SELECT rm.id, rm.status, rm.donor_message, rm.share_contact_with_requester, rm.responded_at, rm.created_at,
              br.id AS request_id, br.blood_group, br.component_type, br.quantity_units,
              br.hospital_name, br.city, br.district, br.required_date, br.priority, br.status AS request_status
       FROM request_matches rm
       JOIN blood_requests br ON br.id = rm.request_id
       WHERE rm.donor_id = $1
       ORDER BY rm.created_at DESC
       LIMIT 25`,
      [donor.id]
    ),
    query(
      `SELECT br.*
       FROM blood_requests br
       WHERE br.verification_status = 'verified'
         AND br.status IN ('verified', 'matching_donors', 'partially_fulfilled')
         AND br.blood_group::text = ANY($1::text[])
       ORDER BY
         CASE WHEN LOWER(br.city) = LOWER($2) THEN 0 ELSE 1 END,
         CASE br.priority WHEN 'emergency' THEN 1 WHEN 'urgent' THEN 2 ELSE 3 END,
         br.required_date ASC
       LIMIT 12`,
      [compatibleRecipientGroups, String(donor.city ?? '')]
    ),
    query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM blood_requests WHERE verification_status = 'pending'`
    ),
  ]);

  const matchedProfileRequests = matchedRequestsRes.rows.map((r) => ({
    ...r,
    medical_contact_phone: maskPhone(r.medical_contact_phone as string),
  }));

  return {
    profile: {
      ...donor,
      intervalCheck,
      medicalDisclaimer:
        'Self-reported interval information is not a medical clearance. Final donation eligibility is determined by qualified healthcare staff.',
    },
    donations: donationsRes.rows,
    matches: matchesRes.rows,
    matchedProfileRequests,
    pendingRequestsCount: Number.parseInt(pendingRequestsCountRes.rows[0]?.count ?? '0', 10),
  };
}

export async function updateOwnDonorProfile(
  userId: string,
  payload: {
    fullName?: string;
    phone?: string | null;
    bloodGroup?: string;
    dateOfBirth?: string;
    city?: string;
    district?: string;
    pinCode?: string;
    availabilityStatus?: string;
    lastDonationDate?: string | null;
    consentPublicDiscovery?: boolean;
    consentEmergencyContact?: boolean;
    hideExactDistrict?: boolean;
  }
) {
  return withTransaction(async (client) => {
    const existing = await client.query<{ id: string }>(
      `SELECT id FROM donor_profiles WHERE user_id = $1 AND is_deleted = FALSE`,
      [userId]
    );
    if (!existing.rows[0]) {
      throw new NotFoundError('Donor profile not found');
    }

    if (payload.fullName !== undefined || payload.phone !== undefined) {
      await client.query(
        `UPDATE profiles
         SET full_name = COALESCE($2, full_name),
             phone = CASE WHEN $3::boolean THEN $4 ELSE phone END
         WHERE id = $1`,
        [
          userId,
          payload.fullName ? sanitizeText(payload.fullName) : null,
          payload.phone !== undefined,
          payload.phone ? sanitizeText(payload.phone) : null,
        ]
      );
    }

    const updated = await client.query(
      `UPDATE donor_profiles
       SET blood_group = COALESCE($2, blood_group),
           date_of_birth = COALESCE($3, date_of_birth),
           city = COALESCE($4, city),
           district = COALESCE($5, district),
           pin_code = COALESCE($6, pin_code),
           availability_status = COALESCE($7, availability_status),
           last_donation_date = CASE WHEN $8::boolean THEN $9::date ELSE last_donation_date END,
           consent_public_discovery = COALESCE($10, consent_public_discovery),
           consent_emergency_contact = COALESCE($11, consent_emergency_contact),
           hide_exact_district = COALESCE($12, hide_exact_district)
       WHERE user_id = $1
       RETURNING *`,
      [
        userId,
        payload.bloodGroup ?? null,
        payload.dateOfBirth ?? null,
        payload.city ? sanitizeText(payload.city) : null,
        payload.district ? sanitizeText(payload.district) : null,
        payload.pinCode ? sanitizeText(payload.pinCode) : null,
        payload.availabilityStatus ?? null,
        payload.lastDonationDate !== undefined,
        payload.lastDonationDate ?? null,
        payload.consentPublicDiscovery ?? null,
        payload.consentEmergencyContact ?? null,
        payload.hideExactDistrict ?? null,
      ]
    );

    return updated.rows[0];
  });
}

export async function respondToMatchInvitation(
  userId: string,
  matchId: string,
  input: { status: 'accepted' | 'declined'; donorMessage?: string; shareContactWithRequester: boolean }
) {
  const res = await query<{
    id: string;
    donor_id: string;
    request_id: string;
    requester_user_id: string;
    blood_group: string;
    city: string;
  }>(
    `SELECT rm.id, rm.donor_id, rm.request_id, br.requester_user_id, br.blood_group, br.city
     FROM request_matches rm
     JOIN donor_profiles dp ON dp.id = rm.donor_id
     JOIN blood_requests br ON br.id = rm.request_id
     WHERE rm.id = $1 AND dp.user_id = $2`,
    [matchId, userId]
  );

  const match = res.rows[0];
  if (!match) {
    throw new NotFoundError('Match invitation not found');
  }

  const updated = await query(
    `UPDATE request_matches
     SET status = $2,
         donor_message = $3,
         share_contact_with_requester = $4,
         responded_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [
      matchId,
      input.status,
      input.donorMessage ? sanitizeText(input.donorMessage) : null,
      input.status === 'accepted' ? input.shareContactWithRequester : false,
    ]
  );

  await createNotification({
    userId: match.requester_user_id,
    type: 'donor_match',
    title: `Donor ${input.status} request match`,
    message: `A verified donor ${input.status} the ${match.blood_group} match invitation in ${match.city}.`,
    link: `/hospital/requests`,
    dedupeKey: `match-resp-${matchId}-${input.status}`,
  });

  await recordAuditLog({
    actorId: userId,
    actorRole: 'donor',
    action: `MATCH_${input.status.toUpperCase()}`,
    entityType: 'request_match',
    entityId: matchId,
  });

  return updated.rows[0];
}

export async function reportDonorProfile(reporterId: string, donorId: string, reason: string) {
  const donorRes = await query<{ id: string }>(
    `SELECT id FROM donor_profiles WHERE id = $1 AND is_deleted = FALSE`,
    [donorId]
  );
  if (!donorRes.rows[0]) {
    throw new NotFoundError('Donor profile not found');
  }

  await withTransaction(async (client) => {
    await client.query(
      `UPDATE donor_profiles
       SET report_flag_count = report_flag_count + 1,
           report_notes = $2
       WHERE id = $1`,
      [donorId, sanitizeText(reason)]
    );

    await client.query(
      `INSERT INTO verification_records (entity_type, entity_id, status, reviewer_id, notes, evidence_summary)
       VALUES ('donor_report', $1, 'pending', $2, $3, $4::jsonb)`,
      [donorId, reporterId, sanitizeText(reason), JSON.stringify({ reportedBy: reporterId })]
    );
  });

  await recordAuditLog({
    actorId: reporterId,
    action: 'DONOR_REPORTED',
    entityType: 'donor_profile',
    entityId: donorId,
    metadata: { reason: sanitizeText(reason) },
  });

  return { reported: true };
}

export async function requestContactWithDonor(
  requester: { id: string; role: string; organizationId?: string | null; organizationVerified?: boolean },
  donorId: string,
  requestId: string
) {
  if (requester.role !== 'admin' && !requester.organizationVerified) {
    throw new ForbiddenError('Only verified organizations or administrators can initiate donor contact');
  }

  const reqCheck = await query<{
    id: string;
    blood_group: string;
    city: string;
    verification_status: string;
    organization_id: string | null;
  }>(
    `SELECT id, blood_group, city, verification_status, organization_id
     FROM blood_requests
     WHERE id = $1`,
    [requestId]
  );
  const bloodReq = reqCheck.rows[0];
  if (!bloodReq) {
    throw new NotFoundError('Blood request not found');
  }
  if (bloodReq.verification_status !== 'verified') {
    throw new ForbiddenError('Blood request must be verified before contacting donors');
  }
  if (requester.role === 'hospital' && bloodReq.organization_id !== requester.organizationId) {
    throw new ForbiddenError('You can only invite donors for your own organization requests');
  }

  const donorCheck = await query<{ id: string; user_id: string; verification_status: string; consent_public_discovery: boolean }>(
    `SELECT id, user_id, verification_status, consent_public_discovery
     FROM donor_profiles
     WHERE id = $1 AND is_deleted = FALSE`,
    [donorId]
  );
  const donor = donorCheck.rows[0];
  if (!donor || donor.verification_status !== 'verified' || !donor.consent_public_discovery) {
    throw new NotFoundError('Discoverable verified donor not found');
  }

  const matchRes = await query(
    `INSERT INTO request_matches (request_id, donor_id, initiated_by, status)
     VALUES ($1, $2, $3, 'invited')
     ON CONFLICT (request_id, donor_id) DO NOTHING
     RETURNING *`,
    [requestId, donorId, requester.id]
  );

  await createNotification({
    userId: donor.user_id,
    type: 'donor_match',
    title: `Verified ${bloodReq.blood_group} blood request in ${bloodReq.city}`,
    message: `A verified healthcare facility requested compatible ${bloodReq.blood_group} donor support in ${bloodReq.city}. Review and choose whether to respond.`,
    link: '/donor',
    dedupeKey: `invite-${requestId}-${donorId}`,
  });

  return matchRes.rows[0] ?? { request_id: requestId, donor_id: donorId, status: 'invited' };
}

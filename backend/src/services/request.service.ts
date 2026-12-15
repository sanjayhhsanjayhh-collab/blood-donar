import { query, withTransaction } from '../config/db.js';
import { AuthenticatedUser, BloodGroup, RequestStatus } from '../types/models.js';
import { canTransitionRequestStatus, COMPATIBLE_DONOR_GROUPS } from '../utils/bloodRules.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import { maskDonorDisplayName, maskPhone, sanitizeText } from '../utils/sanitize.js';
import { recordAuditLog } from './audit.service.js';
import { createNotification } from './notification.service.js';

export async function createBloodRequest(
  user: AuthenticatedUser,
  input: {
    bloodGroup: string;
    componentType: string;
    quantityUnits: number;
    hospitalName?: string;
    city: string;
    district: string;
    requiredDate: string;
    priority: 'routine' | 'urgent' | 'emergency';
    medicalContactName: string;
    medicalContactPhone: string;
    requestReason: string;
    idempotencyKey?: string;
  }
) {
  if (input.idempotencyKey) {
    const existingKey = await query(
      `SELECT * FROM blood_requests WHERE idempotency_key = $1 LIMIT 1`,
      [input.idempotencyKey]
    );
    if (existingKey.rows[0]) {
      return { request: existingKey.rows[0], deduplicated: true };
    }
  }

  // Prevent duplicate active submissions for identical clinical request window
  const duplicateCheck = await query<{ id: string }>(
    `SELECT id FROM blood_requests
     WHERE requester_user_id = $1
       AND blood_group = $2
       AND component_type = $3
       AND required_date = $4
       AND medical_contact_phone = $5
       AND status NOT IN ('fulfilled', 'cancelled', 'rejected')
     LIMIT 1`,
    [
      user.id,
      input.bloodGroup,
      input.componentType,
      input.requiredDate,
      sanitizeText(input.medicalContactPhone),
    ]
  );

  if (duplicateCheck.rows.length > 0) {
    throw new ConflictError(
      'An active blood request with identical blood group, component, required date, and medical contact already exists.',
      { existingRequestId: duplicateCheck.rows[0]?.id }
    );
  }

  let resolvedHospitalName = input.hospitalName ? sanitizeText(input.hospitalName) : '';
  if (user.organizationId) {
    const orgRes = await query<{ name: string }>(`SELECT name FROM organizations WHERE id = $1`, [
      user.organizationId,
    ]);
    if (orgRes.rows[0]?.name && !resolvedHospitalName) {
      resolvedHospitalName = orgRes.rows[0].name;
    }
  }
  if (!resolvedHospitalName) {
    resolvedHospitalName = 'Medical Facility Request';
  }

  const autoVerifiedByTrustedOrg = user.role === 'admin' || Boolean(user.organizationVerified);
  const initialStatus: RequestStatus = autoVerifiedByTrustedOrg ? 'verified' : 'submitted';
  const initialVerification = autoVerifiedByTrustedOrg ? 'verified' : 'pending';

  const insertRes = await query(
    `INSERT INTO blood_requests (
       organization_id, requester_user_id, blood_group, component_type,
       quantity_units, hospital_name, city, district, required_date, priority,
       medical_contact_name, medical_contact_phone, request_reason,
       status, verification_status, verified_by, verified_at, idempotency_key
     ) VALUES (
       $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13,
       $14::request_status, $15::verification_status,
       $16, CASE WHEN $17 THEN NOW() ELSE NULL END, $18
     )
     RETURNING *`,
    [
      user.organizationId ?? null,
      user.id,
      input.bloodGroup,
      input.componentType,
      input.quantityUnits,
      resolvedHospitalName,
      sanitizeText(input.city),
      sanitizeText(input.district),
      input.requiredDate,
      input.priority,
      sanitizeText(input.medicalContactName),
      sanitizeText(input.medicalContactPhone),
      sanitizeText(input.requestReason),
      initialStatus,
      initialVerification,
      autoVerifiedByTrustedOrg ? user.id : null,
      autoVerifiedByTrustedOrg,
      input.idempotencyKey ?? null,
    ]
  );

  let created = insertRes.rows[0]!;

  await recordAuditLog({
    actorId: user.id,
    actorRole: user.role,
    action: 'BLOOD_REQUEST_CREATED',
    entityType: 'blood_request',
    entityId: created.id as string,
    metadata: {
      priority: input.priority,
      bloodGroup: input.bloodGroup,
      autoVerifiedByTrustedOrg,
    },
  });

  if (autoVerifiedByTrustedOrg) {
    const matchSummary = await autoMatchCompatibleDonors(user, created.id as string);
    if (matchSummary.matchedCount > 0) {
      const refreshed = await query(`SELECT * FROM blood_requests WHERE id = $1`, [created.id]);
      if (refreshed.rows[0]) {
        created = refreshed.rows[0];
      }
    }
    return { request: created, deduplicated: false, autoMatchedCount: matchSummary.matchedCount };
  }

  // Unverified organizations still require administrator verification
  const admins = await query<{ id: string }>(
    `SELECT id FROM profiles WHERE role = 'admin' AND is_active = TRUE AND is_deleted = FALSE`
  );
  for (const admin of admins.rows) {
    await createNotification({
      userId: admin.id,
      type: 'request_status',
      title: `${input.priority.toUpperCase()} blood request awaiting verification`,
      message: `New ${input.bloodGroup} (${input.componentType.replace('_', ' ')}) request for ${input.quantityUnits} unit(s) in ${sanitizeText(input.city)} requires verification.`,
      link: '/admin/requests',
      dedupeKey: `req-verify-${created.id}`,
    });
  }

  return { request: created, deduplicated: false, autoMatchedCount: 0 };
}

export async function listBloodRequests(
  filters: {
    bloodGroup?: string;
    componentType?: string;
    city?: string;
    priority?: string;
    status?: string;
    verificationStatus?: string;
    page?: number;
    limit?: number;
    publicOnly?: boolean;
    organizationId?: string | null;
    requesterUserId?: string;
  },
  viewer?: AuthenticatedUser
) {
  const { page, limit, offset } = parsePagination(filters.page, filters.limit, 50);
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (filters.publicOnly) {
    conditions.push("br.verification_status = 'verified'");
    conditions.push("br.status IN ('verified', 'matching_donors', 'partially_fulfilled')");
  } else {
    if (filters.status) {
      params.push(filters.status);
      conditions.push(`br.status = $${params.length}`);
    }
    if (filters.verificationStatus) {
      params.push(filters.verificationStatus);
      conditions.push(`br.verification_status = $${params.length}`);
    }
  }

  if (filters.organizationId) {
    params.push(filters.organizationId);
    conditions.push(`br.organization_id = $${params.length}`);
  }
  if (filters.requesterUserId) {
    params.push(filters.requesterUserId);
    conditions.push(`br.requester_user_id = $${params.length}`);
  }
  if (filters.bloodGroup) {
    params.push(filters.bloodGroup);
    conditions.push(`br.blood_group = $${params.length}`);
  }
  if (filters.componentType) {
    params.push(filters.componentType);
    conditions.push(`br.component_type = $${params.length}`);
  }
  if (filters.city) {
    params.push(`%${filters.city.trim()}%`);
    conditions.push(`br.city ILIKE $${params.length}`);
  }
  if (filters.priority) {
    params.push(filters.priority);
    conditions.push(`br.priority = $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const [countRes, rowsRes, pendingRes] = await Promise.all([
    query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM blood_requests br ${whereClause}`, params),
    query(
      `SELECT br.*, o.verification_status AS organization_verification_status,
              (SELECT COUNT(*)::int FROM request_matches rm WHERE rm.request_id = br.id) AS matches_count,
              (SELECT COUNT(*)::int FROM request_matches rm WHERE rm.request_id = br.id AND rm.status = 'accepted') AS accepted_matches_count
       FROM blood_requests br
       LEFT JOIN organizations o ON o.id = br.organization_id
       ${whereClause}
       ORDER BY
         CASE br.priority WHEN 'emergency' THEN 1 WHEN 'urgent' THEN 2 ELSE 3 END,
         br.required_date ASC,
         br.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    ),
    query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM blood_requests WHERE verification_status = 'pending'`
    ),
  ]);

  const canSeeFullMedicalContact =
    viewer?.role === 'admin' || viewer?.role === 'hospital';

  const items = rowsRes.rows.map((row) => ({
    ...row,
    medical_contact_phone: canSeeFullMedicalContact
      ? row.medical_contact_phone
      : maskPhone(row.medical_contact_phone as string),
  }));

  return {
    items,
    pendingVerificationCount: Number.parseInt(pendingRes.rows[0]?.count ?? '0', 10),
    pagination: buildPaginationMeta(Number.parseInt(countRes.rows[0]?.count ?? '0', 10), page, limit),
  };
}

export async function updateBloodRequestDetails(
  user: AuthenticatedUser,
  requestId: string,
  updates: {
    quantityUnits?: number;
    requiredDate?: string;
    priority?: 'routine' | 'urgent' | 'emergency';
    medicalContactName?: string;
    medicalContactPhone?: string;
    requestReason?: string;
  }
) {
  const existingRes = await query<{
    id: string;
    requester_user_id: string;
    organization_id: string | null;
    status: RequestStatus;
  }>(`SELECT id, requester_user_id, organization_id, status FROM blood_requests WHERE id = $1`, [requestId]);

  const reqRow = existingRes.rows[0];
  if (!reqRow) {
    throw new NotFoundError('Blood request not found');
  }

  const isOwner =
    reqRow.requester_user_id === user.id ||
    (reqRow.organization_id && reqRow.organization_id === user.organizationId);
  if (user.role !== 'admin' && !isOwner) {
    throw new ForbiddenError('You can only edit your own blood requests');
  }

  if (!['submitted', 'under_review'].includes(reqRow.status)) {
    throw new ForbiddenError('Verified or closed requests can no longer be edited directly');
  }

  const res = await query(
    `UPDATE blood_requests
     SET quantity_units = COALESCE($2, quantity_units),
         required_date = COALESCE($3, required_date),
         priority = COALESCE($4, priority),
         medical_contact_name = COALESCE($5, medical_contact_name),
         medical_contact_phone = COALESCE($6, medical_contact_phone),
         request_reason = COALESCE($7, request_reason)
     WHERE id = $1
     RETURNING *`,
    [
      requestId,
      updates.quantityUnits ?? null,
      updates.requiredDate ?? null,
      updates.priority ?? null,
      updates.medicalContactName ? sanitizeText(updates.medicalContactName) : null,
      updates.medicalContactPhone ? sanitizeText(updates.medicalContactPhone) : null,
      updates.requestReason ? sanitizeText(updates.requestReason) : null,
    ]
  );

  return res.rows[0];
}

export async function verifyBloodRequest(
  admin: AuthenticatedUser,
  requestId: string,
  input: { verificationStatus: 'verified' | 'rejected'; notes?: string }
) {
  if (admin.role !== 'admin') {
    throw new ForbiddenError('Only administrators can verify blood requests');
  }

  const updated = await withTransaction(async (client) => {
    const existingRes = await client.query<{
      id: string;
      status: RequestStatus;
      requester_user_id: string;
      blood_group: string;
      city: string;
    }>(`SELECT id, status, requester_user_id, blood_group, city FROM blood_requests WHERE id = $1 FOR UPDATE`, [
      requestId,
    ]);

    const row = existingRes.rows[0];
    if (!row) {
      throw new NotFoundError('Blood request not found');
    }

    if (!['submitted', 'under_review'].includes(row.status)) {
      throw new ForbiddenError(`Cannot verify request in status '${row.status}'`);
    }

    const nextStatus: RequestStatus =
      input.verificationStatus === 'verified' ? 'verified' : 'rejected';
    const rejectionReason =
      input.verificationStatus === 'rejected' && input.notes ? sanitizeText(input.notes) : null;

    const updateRes = await client.query(
      `UPDATE blood_requests
       SET verification_status = $2::verification_status,
           status = $3::request_status,
           verified_by = $4,
           verified_at = NOW(),
           rejection_reason = $5
       WHERE id = $1
       RETURNING *`,
      [
        requestId,
        input.verificationStatus,
        nextStatus,
        admin.id,
        rejectionReason,
      ]
    );

    await client.query(
      `INSERT INTO verification_records (entity_type, entity_id, status, reviewer_id, notes)
       VALUES ('blood_request', $1, $2, $3, $4)`,
      [requestId, input.verificationStatus, admin.id, input.notes ? sanitizeText(input.notes) : null]
    );

    return { updatedRow: updateRes.rows[0], requesterUserId: row.requester_user_id, bloodGroup: row.blood_group, city: row.city };
  });

  await recordAuditLog({
    actorId: admin.id,
    actorRole: admin.role,
    action: `BLOOD_REQUEST_${input.verificationStatus.toUpperCase()}`,
    entityType: 'blood_request',
    entityId: requestId,
    metadata: { notes: input.notes ?? null },
  });

  await createNotification({
    userId: updated.requesterUserId,
    type: 'verification_update',
    title: `Blood request ${input.verificationStatus}`,
    message: `Your ${updated.bloodGroup} blood request in ${updated.city} has been ${input.verificationStatus}.`,
    link: '/hospital/requests',
    dedupeKey: `req-verif-${requestId}-${input.verificationStatus}`,
  });

  if (input.verificationStatus === 'verified') {
    const autoMatched = await autoMatchCompatibleDonors(admin, requestId);
    if (autoMatched.matchedCount > 0) {
      const refreshed = await query(`SELECT * FROM blood_requests WHERE id = $1`, [requestId]);
      if (refreshed.rows[0]) {
        return refreshed.rows[0];
      }
    }
  }

  return updated.updatedRow;
}

export async function autoMatchCompatibleDonors(actor: AuthenticatedUser, requestId: string) {
  const reqRes = await query<{
    id: string;
    organization_id: string | null;
    blood_group: BloodGroup;
    component_type: string;
    quantity_units: number;
    city: string;
    priority: string;
    status: RequestStatus;
    verification_status: string;
  }>(`SELECT * FROM blood_requests WHERE id = $1`, [requestId]);

  const bloodReq = reqRes.rows[0];
  if (!bloodReq) {
    throw new NotFoundError('Blood request not found');
  }
  if (bloodReq.verification_status !== 'verified') {
    throw new ForbiddenError('Blood request must be verified before auto-matching donors');
  }
  if (actor.role === 'hospital' && bloodReq.organization_id !== actor.organizationId) {
    throw new ForbiddenError('Cannot match donors for another organization request');
  }

  const compatibleGroups = COMPATIBLE_DONOR_GROUPS[bloodReq.blood_group];
  const donorsRes = await query<{ id: string; user_id: string; blood_group: BloodGroup; city: string }>(
    `SELECT dp.id, dp.user_id, dp.blood_group, dp.city
     FROM donor_profiles dp
     JOIN profiles p ON p.id = dp.user_id
     WHERE dp.is_deleted = FALSE
       AND p.is_deleted = FALSE
       AND p.is_active = TRUE
       AND dp.verification_status = 'verified'
       AND dp.consent_public_discovery = TRUE
       AND dp.availability_status = 'available'
       AND dp.blood_group::text = ANY($1::text[])
     ORDER BY CASE WHEN LOWER(dp.city) = LOWER($2) THEN 0 ELSE 1 END, dp.updated_at DESC
     LIMIT 25`,
    [compatibleGroups, bloodReq.city]
  );

  let matchedCount = 0;
  for (const donor of donorsRes.rows) {
    const insertRes = await query(
      `INSERT INTO request_matches (request_id, donor_id, initiated_by, status)
       VALUES ($1, $2, $3, 'invited')
       ON CONFLICT (request_id, donor_id) DO NOTHING
       RETURNING id`,
      [requestId, donor.id, actor.id]
    );
    if (insertRes.rows[0]) {
      matchedCount += 1;
    }

    await createNotification({
      userId: donor.user_id,
      type: 'donor_match',
      title: `Matched ${bloodReq.priority.toUpperCase()} ${bloodReq.blood_group} request in ${bloodReq.city}`,
      message: `Your profile (${donor.blood_group}) matched a verified ${bloodReq.blood_group} ${bloodReq.component_type.replace('_', ' ')} request (${bloodReq.quantity_units} unit(s)) in ${bloodReq.city}. Open your Donor Dashboard to accept or decline.`,
      link: '/donor',
      dedupeKey: `auto-match-${requestId}-${donor.id}`,
    });
  }

  if (matchedCount > 0 && bloodReq.status === 'verified') {
    await query(`UPDATE blood_requests SET status = 'matching_donors' WHERE id = $1`, [requestId]);
  }

  return { matchedCount, totalCompatibleDonors: donorsRes.rows.length };
}

export async function updateBloodRequestStatus(
  user: AuthenticatedUser,
  requestId: string,
  input: { status: RequestStatus; fulfilledUnits?: number; notes?: string }
) {
  const existingRes = await query<{
    id: string;
    requester_user_id: string;
    organization_id: string | null;
    status: RequestStatus;
    verification_status: string;
    quantity_units: number;
    fulfilled_units: number;
    blood_group: string;
    city: string;
  }>(`SELECT * FROM blood_requests WHERE id = $1`, [requestId]);

  const row = existingRes.rows[0];
  if (!row) {
    throw new NotFoundError('Blood request not found');
  }

  const isOwner =
    row.requester_user_id === user.id ||
    (row.organization_id && row.organization_id === user.organizationId);

  if (user.role !== 'admin' && !isOwner) {
    throw new ForbiddenError('Unauthorized to update this request status');
  }

  // Only admin can perform verification or review-rejection transitions
  if (['under_review', 'verified', 'rejected'].includes(input.status) && user.role !== 'admin') {
    throw new ForbiddenError('Only administrators can transition request verification status');
  }

  // Prevent moving unverified requests into matching or fulfillment
  if (
    ['matching_donors', 'partially_fulfilled', 'fulfilled'].includes(input.status) &&
    row.verification_status !== 'verified'
  ) {
    throw new ForbiddenError('Request must be verified before matching or fulfillment');
  }

  if (!canTransitionRequestStatus(row.status, input.status)) {
    throw new ForbiddenError(
      `Invalid status transition from '${row.status}' to '${input.status}'`
    );
  }

  const nextFulfilledUnits =
    input.status === 'fulfilled'
      ? row.quantity_units
      : input.fulfilledUnits !== undefined
        ? Math.min(input.fulfilledUnits, row.quantity_units)
        : row.fulfilled_units;

  const updated = await query(
    `UPDATE blood_requests
     SET status = $2,
         fulfilled_units = $3
     WHERE id = $1
     RETURNING *`,
    [requestId, input.status, nextFulfilledUnits]
  );

  await recordAuditLog({
    actorId: user.id,
    actorRole: user.role,
    action: 'BLOOD_REQUEST_STATUS_UPDATED',
    entityType: 'blood_request',
    entityId: requestId,
    metadata: { from: row.status, to: input.status, fulfilledUnits: nextFulfilledUnits },
  });

  await createNotification({
    userId: row.requester_user_id,
    type: 'request_status',
    title: `Request status updated: ${input.status.replace('_', ' ')}`,
    message: `Your ${row.blood_group} request in ${row.city} is now '${input.status.replace('_', ' ')}'.`,
    link: '/hospital/requests',
    dedupeKey: `req-status-${requestId}-${input.status}`,
  });

  return updated.rows[0];
}

export async function matchCompatibleDonorsForRequest(
  user: AuthenticatedUser,
  requestId: string,
  donorIds: string[]
) {
  if (user.role !== 'admin' && !user.organizationVerified) {
    throw new ForbiddenError('Verified organization or admin access required');
  }

  const reqRes = await query<{
    id: string;
    organization_id: string | null;
    blood_group: BloodGroup;
    city: string;
    status: RequestStatus;
    verification_status: string;
  }>(`SELECT * FROM blood_requests WHERE id = $1`, [requestId]);

  const bloodReq = reqRes.rows[0];
  if (!bloodReq) {
    throw new NotFoundError('Blood request not found');
  }
  if (bloodReq.verification_status !== 'verified') {
    throw new ForbiddenError('Blood request must be verified before matching donors');
  }
  if (user.role === 'hospital' && bloodReq.organization_id !== user.organizationId) {
    throw new ForbiddenError('Cannot match donors for another organization request');
  }

  const compatibleGroups = COMPATIBLE_DONOR_GROUPS[bloodReq.blood_group];

  const donorsRes = await query<{ id: string; user_id: string; blood_group: BloodGroup }>(
    `SELECT id, user_id, blood_group
     FROM donor_profiles
     WHERE id::text = ANY($1::text[])
       AND is_deleted = FALSE
       AND verification_status = 'verified'
       AND consent_public_discovery = TRUE
       AND blood_group::text = ANY($2::text[])`,
    [donorIds, compatibleGroups]
  );

  if (donorsRes.rows.length === 0) {
    throw new NotFoundError('No verified, consenting, blood-group compatible donors found in selection');
  }

  const insertedMatches = [];
  for (const donor of donorsRes.rows) {
    const res = await query(
      `INSERT INTO request_matches (request_id, donor_id, initiated_by, status)
       VALUES ($1, $2, $3, 'invited')
       ON CONFLICT (request_id, donor_id) DO NOTHING
       RETURNING *`,
      [requestId, donor.id, user.id]
    );
    if (res.rows[0]) {
      insertedMatches.push(res.rows[0]);
    }
    await createNotification({
      userId: donor.user_id,
      type: 'donor_match',
      title: `Compatible ${bloodReq.blood_group} request in ${bloodReq.city}`,
      message: `A verified request for ${bloodReq.blood_group} blood in ${bloodReq.city} matches your blood group. Open your dashboard to respond.`,
      link: '/donor',
      dedupeKey: `match-${requestId}-${donor.id}`,
    });
  }

  if (bloodReq.status === 'verified') {
    await query(`UPDATE blood_requests SET status = 'matching_donors' WHERE id = $1`, [requestId]);
  }

  await recordAuditLog({
    actorId: user.id,
    actorRole: user.role,
    action: 'DONORS_MATCHED',
    entityType: 'blood_request',
    entityId: requestId,
    metadata: { matchedCount: donorsRes.rows.length },
  });

  return { matchedCount: insertedMatches.length, matches: insertedMatches };
}

export async function respondToVerifiedRequest(
  user: AuthenticatedUser,
  requestId: string,
  input: { donorMessage?: string; shareContactWithRequester: boolean }
) {
  const donorRes = await query<{
    id: string;
    blood_group: BloodGroup;
    verification_status: string;
    availability_status: string;
  }>(
    `SELECT id, blood_group, verification_status, availability_status
     FROM donor_profiles
     WHERE user_id = $1 AND is_deleted = FALSE`,
    [user.id]
  );

  const donor = donorRes.rows[0];
  if (!donor) {
    throw new NotFoundError('Donor profile not found');
  }
  if (donor.verification_status !== 'verified') {
    throw new ForbiddenError(
      'Your donor profile must be verified by an administrator before responding to blood requests.'
    );
  }

  const reqRes = await query<{
    id: string;
    requester_user_id: string;
    blood_group: BloodGroup;
    city: string;
    status: RequestStatus;
    verification_status: string;
  }>(`SELECT * FROM blood_requests WHERE id = $1`, [requestId]);

  const bloodReq = reqRes.rows[0];
  if (!bloodReq) {
    throw new NotFoundError('Blood request not found');
  }
  if (
    bloodReq.verification_status !== 'verified' ||
    !['verified', 'matching_donors', 'partially_fulfilled'].includes(bloodReq.status)
  ) {
    throw new ForbiddenError('This blood request is not open for donor responses');
  }

  const compatibleGroups = COMPATIBLE_DONOR_GROUPS[bloodReq.blood_group];
  if (!compatibleGroups.includes(donor.blood_group)) {
    throw new ForbiddenError(
      `Your blood group (${donor.blood_group}) is not red-cell compatible with this ${bloodReq.blood_group} request.`
    );
  }

  const matchRes = await query(
    `INSERT INTO request_matches (
       request_id, donor_id, initiated_by, status, donor_message, share_contact_with_requester, responded_at
     ) VALUES ($1, $2, $3, 'accepted', $4, $5, NOW())
     ON CONFLICT (request_id, donor_id)
     DO UPDATE SET
       status = 'accepted',
       donor_message = EXCLUDED.donor_message,
       share_contact_with_requester = EXCLUDED.share_contact_with_requester,
       responded_at = NOW()
     RETURNING *`,
    [
      requestId,
      donor.id,
      user.id,
      input.donorMessage ? sanitizeText(input.donorMessage) : null,
      input.shareContactWithRequester,
    ]
  );

  if (bloodReq.status === 'verified') {
    await query(`UPDATE blood_requests SET status = 'matching_donors' WHERE id = $1`, [requestId]);
  }

  await createNotification({
    userId: bloodReq.requester_user_id,
    type: 'donor_match',
    title: `Verified donor volunteered for ${bloodReq.blood_group} request`,
    message: `A verified ${donor.blood_group} donor in ${bloodReq.city} offered to help with your blood request.`,
    link: '/hospital/requests',
    dedupeKey: `donor-offer-${requestId}-${donor.id}`,
  });

  await recordAuditLog({
    actorId: user.id,
    actorRole: user.role,
    action: 'DONOR_RESPONDED_TO_REQUEST',
    entityType: 'blood_request',
    entityId: requestId,
  });

  return matchRes.rows[0];
}

export async function listRequestMatches(user: AuthenticatedUser, requestId: string) {
  const reqRes = await query<{
    id: string;
    requester_user_id: string;
    organization_id: string | null;
  }>(`SELECT id, requester_user_id, organization_id FROM blood_requests WHERE id = $1`, [requestId]);

  const bloodReq = reqRes.rows[0];
  if (!bloodReq) {
    throw new NotFoundError('Blood request not found');
  }

  const isOwner =
    bloodReq.requester_user_id === user.id ||
    (bloodReq.organization_id && bloodReq.organization_id === user.organizationId);
  if (user.role !== 'admin' && !isOwner) {
    throw new ForbiddenError('Not authorized to view matches for this request');
  }

  const rowsRes = await query<{
    id: string;
    status: string;
    donor_message: string | null;
    share_contact_with_requester: boolean;
    responded_at: string | null;
    created_at: string;
    blood_group: string;
    city: string;
    full_name: string;
    phone: string | null;
    email: string;
  }>(
    `SELECT rm.id, rm.status, rm.donor_message, rm.share_contact_with_requester, rm.responded_at, rm.created_at,
            dp.blood_group, dp.city, p.full_name, p.phone, p.email
     FROM request_matches rm
     JOIN donor_profiles dp ON dp.id = rm.donor_id
     JOIN profiles p ON p.id = dp.user_id
     WHERE rm.request_id = $1
     ORDER BY rm.created_at DESC`,
    [requestId]
  );

  return rowsRes.rows.map((r) => {
    const canRevealContact = r.status === 'accepted' && r.share_contact_with_requester;
    return {
      id: r.id,
      status: r.status,
      donorMessage: r.donor_message,
      shareContactWithRequester: r.share_contact_with_requester,
      respondedAt: r.responded_at,
      createdAt: r.created_at,
      bloodGroup: r.blood_group,
      city: r.city,
      donorDisplayName: canRevealContact ? r.full_name : maskDonorDisplayName(r.full_name),
      contactPhone: canRevealContact ? r.phone : null,
      contactEmail: canRevealContact ? r.email : null,
    };
  });
}

export async function completeMatchDonation(
  user: AuthenticatedUser,
  requestId: string,
  matchId: string,
  input: { unitsDonated: number; screeningPassedNote?: string }
) {
  if (user.role !== 'admin' && !user.organizationVerified) {
    throw new ForbiddenError('Only verified organizations or administrators can record donations');
  }

  const result = await withTransaction(async (client) => {
    const matchRes = await client.query<{
      id: string;
      status: string;
      donor_id: string;
      donor_user_id: string;
      donor_blood_group: BloodGroup;
      organization_id: string | null;
      requester_user_id: string;
      component_type: string;
      quantity_units: number;
      fulfilled_units: number;
      request_status: RequestStatus;
    }>(
      `SELECT rm.id, rm.status, rm.donor_id, dp.user_id AS donor_user_id,
              dp.blood_group AS donor_blood_group,
              br.organization_id, br.requester_user_id, br.component_type,
              br.quantity_units, br.fulfilled_units, br.status AS request_status
       FROM request_matches rm
       JOIN donor_profiles dp ON dp.id = rm.donor_id
       JOIN blood_requests br ON br.id = rm.request_id
       WHERE rm.id = $1 AND rm.request_id = $2
       FOR UPDATE`,
      [matchId, requestId]
    );

    const row = matchRes.rows[0];
    if (!row) {
      throw new NotFoundError('Request match record not found');
    }
    if (user.role === 'hospital' && row.organization_id !== user.organizationId) {
      throw new ForbiddenError('Cannot record donations for another organization');
    }
    if (row.status === 'completed') {
      throw new ConflictError('Donation has already been recorded for this match');
    }
    if (!['accepted', 'invited'].includes(row.status)) {
      throw new ForbiddenError(`Cannot complete match in status '${row.status}'`);
    }

    await client.query(
      `UPDATE request_matches SET status = 'completed', responded_at = COALESCE(responded_at, NOW()) WHERE id = $1`,
      [matchId]
    );

    const donationRes = await client.query(
      `INSERT INTO donations (
         donor_id, organization_id, request_id, blood_group, component_type,
         units_donated, donation_date, screening_passed_note, recorded_by
       ) VALUES ($1, $2, $3, $4, $5, $6, CURRENT_DATE, $7, $8)
       RETURNING *`,
      [
        row.donor_id,
        row.organization_id,
        requestId,
        row.donor_blood_group,
        row.component_type,
        input.unitsDonated,
        input.screeningPassedNote
          ? sanitizeText(input.screeningPassedNote)
          : 'Screened and collected by qualified healthcare personnel.',
        user.id,
      ]
    );

    await client.query(
      `UPDATE donor_profiles
       SET last_donation_date = CURRENT_DATE,
           availability_status = 'cooldown'
       WHERE id = $1`,
      [row.donor_id]
    );

    const nextFulfilled = Math.min(row.quantity_units, row.fulfilled_units + input.unitsDonated);
    const nextRequestStatus: RequestStatus =
      nextFulfilled >= row.quantity_units ? 'fulfilled' : 'partially_fulfilled';

    await client.query(
      `UPDATE blood_requests
       SET fulfilled_units = $2,
           status = $3::request_status
       WHERE id = $1`,
      [requestId, nextFulfilled, nextRequestStatus]
    );

    return { donation: donationRes.rows[0]!, donorUserId: row.donor_user_id };
  });

  await createNotification({
    userId: result.donorUserId,
    type: 'request_status',
    title: 'Donation recorded in your history',
    message:
      'Thank you. A verified facility recorded your completed donation and updated your 90-day cooldown interval.',
    link: '/donor/history',
    dedupeKey: `donation-rec-${matchId}`,
  });

  await recordAuditLog({
    actorId: user.id,
    actorRole: user.role,
    action: 'DONATION_RECORDED',
    entityType: 'donation',
    entityId: result.donation.id as string,
    metadata: { requestId, matchId, unitsDonated: input.unitsDonated },
  });

  return result.donation;
}

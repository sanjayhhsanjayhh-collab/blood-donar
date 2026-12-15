import { query, withTransaction } from '../config/db.js';
import { AuthenticatedUser, BloodComponent, UnitQualityStatus } from '../types/models.js';
import {
  EXPIRY_WARNING_DAYS,
  LOW_STOCK_THRESHOLD_UNITS,
  validateComponentShelfLife,
} from '../utils/bloodRules.js';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import { sanitizeText } from '../utils/sanitize.js';
import { recordAuditLog } from './audit.service.js';
import { createNotification } from './notification.service.js';

async function resolveVerifiedOrganizationId(
  user: AuthenticatedUser,
  requestedOrgId?: string
): Promise<string> {
  if (user.role === 'admin') {
    const targetOrg = requestedOrgId ?? user.organizationId;
    if (!targetOrg) {
      throw new AppError('Organization ID is required for inventory operations', 400, 'ORG_REQUIRED');
    }
    const orgCheck = await query<{ verification_status: string; is_active: boolean }>(
      `SELECT verification_status, is_active FROM organizations WHERE id = $1`,
      [targetOrg]
    );
    if (!orgCheck.rows[0] || !orgCheck.rows[0].is_active || orgCheck.rows[0].verification_status !== 'verified') {
      throw new ForbiddenError('Inventory operations require a verified active organization');
    }
    return targetOrg;
  }

  if (!user.organizationId || !user.organizationVerified) {
    throw new ForbiddenError('Only verified hospitals or blood banks can manage blood inventory');
  }
  if (requestedOrgId && requestedOrgId !== user.organizationId) {
    throw new ForbiddenError('You cannot modify inventory for another organization');
  }
  return user.organizationId;
}

async function notifyOrgMembersIfLowStock(
  organizationId: string,
  bloodGroup: string,
  componentType: string
) {
  const stockRes = await query<{ total_avail: string }>(
    `SELECT COALESCE(SUM(units_available), 0)::text AS total_avail
     FROM blood_units
     WHERE organization_id = $1
       AND blood_group = $2
       AND component_type = $3
       AND status IN ('available', 'reserved')
       AND expiration_date > CURRENT_DATE
       AND quality_status = 'passed'`,
    [organizationId, bloodGroup, componentType]
  );

  const avail = Number.parseInt(stockRes.rows[0]?.total_avail ?? '0', 10);
  if (avail <= LOW_STOCK_THRESHOLD_UNITS) {
    const members = await query<{ user_id: string }>(
      `SELECT user_id FROM organization_members WHERE organization_id = $1 AND is_active = TRUE`,
      [organizationId]
    );
    for (const m of members.rows) {
      await createNotification({
        userId: m.user_id,
        type: 'low_stock',
        title: `Low stock alert: ${bloodGroup} ${componentType.replace('_', ' ')}`,
        message: `Available inventory for ${bloodGroup} (${componentType.replace('_', ' ')}) is at ${avail} unit(s).`,
        link: '/hospital/inventory',
        dedupeKey: `low-stock-${organizationId}-${bloodGroup}-${componentType}`,
        dedupeWindowMinutes: 360,
      });
    }
  }
}

export async function addBloodUnit(
  user: AuthenticatedUser,
  input: {
    unitIdentifier: string;
    bloodGroup: string;
    componentType: BloodComponent;
    unitsTotal: number;
    collectionDate: string;
    expirationDate: string;
    storageLocation: string;
    qualityStatus: UnitQualityStatus;
    organizationId?: string;
  }
) {
  const organizationId = await resolveVerifiedOrganizationId(user, input.organizationId);

  const shelfCheck = validateComponentShelfLife(
    input.componentType,
    input.collectionDate,
    input.expirationDate
  );
  if (!shelfCheck.valid) {
    throw new AppError(shelfCheck.reason ?? 'Invalid storage duration', 400, 'INVALID_SHELF_LIFE');
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  const isAlreadyExpired = input.expirationDate <= todayStr;
  const initialStatus = isAlreadyExpired ? 'expired' : 'available';

  const unit = await withTransaction(async (client) => {
    const dup = await client.query<{ id: string }>(
      `SELECT id FROM blood_units WHERE unit_identifier = $1`,
      [sanitizeText(input.unitIdentifier)]
    );
    if (dup.rows.length > 0) {
      throw new ConflictError(`Unit identifier '${input.unitIdentifier}' already exists`);
    }

    const insertRes = await client.query(
      `INSERT INTO blood_units (
         organization_id, unit_identifier, blood_group, component_type,
         units_total, units_available, units_reserved, units_issued,
         collection_date, expiration_date, storage_location, quality_status, status, created_by
       ) VALUES ($1, $2, $3, $4, $5, $5, 0, 0, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [
        organizationId,
        sanitizeText(input.unitIdentifier),
        input.bloodGroup,
        input.componentType,
        input.unitsTotal,
        input.collectionDate,
        input.expirationDate,
        sanitizeText(input.storageLocation),
        input.qualityStatus,
        initialStatus,
        user.id,
      ]
    );

    const created = insertRes.rows[0]!;

    await client.query(
      `INSERT INTO inventory_transactions (
         blood_unit_id, organization_id, transaction_type, quantity,
         previous_available, new_available, previous_reserved, new_reserved,
         notes, performed_by
       ) VALUES ($1, $2, 'add', $3, 0, $3, 0, 0, $4, $5)`,
      [
        created.id,
        organizationId,
        input.unitsTotal,
        `Added ${input.unitsTotal} unit(s) at ${sanitizeText(input.storageLocation)}`,
        user.id,
      ]
    );

    return created;
  });

  await recordAuditLog({
    actorId: user.id,
    actorRole: user.role,
    action: 'INVENTORY_UNIT_ADDED',
    entityType: 'blood_unit',
    entityId: unit!.id as string,
    metadata: { unitIdentifier: input.unitIdentifier, unitsTotal: input.unitsTotal },
  });

  return unit;
}

export async function listInventory(
  user: AuthenticatedUser,
  filters: {
    bloodGroup?: string;
    componentType?: string;
    status?: string;
    organizationId?: string;
    expiringWithinDays?: number;
    page?: number;
    limit?: number;
  }
) {
  const { page, limit, offset } = parsePagination(filters.page, filters.limit, 100);
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (user.role === 'hospital') {
    if (!user.organizationId) {
      throw new ForbiddenError('No organization linked to this account');
    }
    params.push(user.organizationId);
    conditions.push(`bu.organization_id = $${params.length}`);
  } else if (filters.organizationId) {
    params.push(filters.organizationId);
    conditions.push(`bu.organization_id = $${params.length}`);
  }

  if (filters.bloodGroup) {
    params.push(filters.bloodGroup);
    conditions.push(`bu.blood_group = $${params.length}`);
  }
  if (filters.componentType) {
    params.push(filters.componentType);
    conditions.push(`bu.component_type = $${params.length}`);
  }
  if (filters.status) {
    params.push(filters.status);
    conditions.push(`bu.status = $${params.length}`);
  }
  if (filters.expiringWithinDays) {
    params.push(String(filters.expiringWithinDays));
    conditions.push(
      `bu.expiration_date <= CURRENT_DATE + ($${params.length}::text || ' days')::interval AND bu.status IN ('available', 'reserved')`
    );
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const [countRes, rowsRes] = await Promise.all([
    query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM blood_units bu ${whereClause}`, params),
    query(
      `SELECT bu.*, o.name AS organization_name, o.city AS organization_city
       FROM blood_units bu
       JOIN organizations o ON o.id = bu.organization_id
       ${whereClause}
       ORDER BY bu.expiration_date ASC, bu.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    ),
  ]);

  return {
    items: rowsRes.rows,
    pagination: buildPaginationMeta(Number.parseInt(countRes.rows[0]?.count ?? '0', 10), page, limit),
  };
}

export async function updateBloodUnitMetadata(
  user: AuthenticatedUser,
  unitId: string,
  updates: { storageLocation?: string; qualityStatus?: UnitQualityStatus }
) {
  const organizationId = await resolveVerifiedOrganizationId(user);
  const res = await query(
    `UPDATE blood_units
     SET storage_location = COALESCE($3, storage_location),
         quality_status = COALESCE($4, quality_status)
     WHERE id = $1 AND organization_id = $2
     RETURNING *`,
    [
      unitId,
      organizationId,
      updates.storageLocation ? sanitizeText(updates.storageLocation) : null,
      updates.qualityStatus ?? null,
    ]
  );

  if (!res.rows[0]) {
    throw new NotFoundError('Blood unit not found for your organization');
  }
  return res.rows[0];
}

export async function reserveBloodUnit(
  user: AuthenticatedUser,
  unitId: string,
  input: { quantity: number; requestId?: string; notes?: string }
) {
  const organizationId = await resolveVerifiedOrganizationId(user);

  const updated = await withTransaction(async (client) => {
    const unitRes = await client.query<{
      id: string;
      organization_id: string;
      blood_group: string;
      component_type: string;
      units_available: number;
      units_reserved: number;
      expiration_date: string;
      quality_status: string;
      status: string;
    }>(
      `SELECT * FROM blood_units WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [unitId, organizationId]
    );

    const unit = unitRes.rows[0];
    if (!unit) {
      throw new NotFoundError('Blood unit not found for organization');
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const expStr = new Date(unit.expiration_date).toISOString().slice(0, 10);
    if (expStr <= todayStr || unit.status === 'expired') {
      throw new AppError('Cannot reserve an expired blood unit', 400, 'UNIT_EXPIRED');
    }
    if (unit.quality_status !== 'passed') {
      throw new AppError(
        `Cannot reserve unit with quality status '${unit.quality_status}'`,
        400,
        'UNIT_QUALITY_INVALID'
      );
    }
    if (['discarded', 'issued'].includes(unit.status)) {
      throw new AppError(`Cannot reserve unit in status '${unit.status}'`, 400, 'INVALID_UNIT_STATUS');
    }
    if (unit.units_available < input.quantity) {
      throw new AppError(
        `Insufficient available units (available: ${unit.units_available}, requested: ${input.quantity})`,
        400,
        'INSUFFICIENT_INVENTORY'
      );
    }

    const newAvail = unit.units_available - input.quantity;
    const newRes = unit.units_reserved + input.quantity;
    const newStatus = newAvail === 0 ? 'reserved' : 'available';

    const updateRes = await client.query(
      `UPDATE blood_units
       SET units_available = $2, units_reserved = $3, status = $4
       WHERE id = $1
       RETURNING *`,
      [unitId, newAvail, newRes, newStatus]
    );

    await client.query(
      `INSERT INTO inventory_transactions (
         blood_unit_id, organization_id, request_id, transaction_type,
         quantity, previous_available, new_available, previous_reserved, new_reserved,
         notes, performed_by
       ) VALUES ($1, $2, $3, 'reserve', $4, $5, $6, $7, $8, $9, $10)`,
      [
        unitId,
        organizationId,
        input.requestId ?? null,
        input.quantity,
        unit.units_available,
        newAvail,
        unit.units_reserved,
        newRes,
        input.notes ? sanitizeText(input.notes) : 'Units reserved',
        user.id,
      ]
    );

    return updateRes.rows[0]!;
  });

  await notifyOrgMembersIfLowStock(
    organizationId,
    updated.blood_group as string,
    updated.component_type as string
  );

  return updated;
}

export async function issueBloodUnit(
  user: AuthenticatedUser,
  unitId: string,
  input: { quantity: number; fromReserved: boolean; requestId?: string; notes?: string }
) {
  const organizationId = await resolveVerifiedOrganizationId(user);

  const updated = await withTransaction(async (client) => {
    const unitRes = await client.query<{
      id: string;
      organization_id: string;
      blood_group: string;
      component_type: string;
      units_available: number;
      units_reserved: number;
      units_issued: number;
      expiration_date: string;
      quality_status: string;
      status: string;
    }>(
      `SELECT * FROM blood_units WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [unitId, organizationId]
    );

    const unit = unitRes.rows[0];
    if (!unit) {
      throw new NotFoundError('Blood unit not found for organization');
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const expStr = new Date(unit.expiration_date).toISOString().slice(0, 10);
    if (expStr <= todayStr || unit.status === 'expired') {
      throw new AppError('Cannot issue an expired blood unit', 400, 'UNIT_EXPIRED');
    }
    if (unit.quality_status !== 'passed') {
      throw new AppError(
        `Cannot issue unit with quality status '${unit.quality_status}'`,
        400,
        'UNIT_QUALITY_INVALID'
      );
    }
    if (unit.status === 'discarded') {
      throw new AppError('Cannot issue discarded blood unit', 400, 'INVALID_UNIT_STATUS');
    }

    let newAvail = unit.units_available;
    let newRes = unit.units_reserved;

    if (input.fromReserved) {
      if (unit.units_reserved < input.quantity) {
        throw new AppError(
          `Insufficient reserved units (reserved: ${unit.units_reserved}, requested: ${input.quantity})`,
          400,
          'INSUFFICIENT_RESERVED'
        );
      }
      newRes -= input.quantity;
    } else {
      if (unit.units_available < input.quantity) {
        throw new AppError(
          `Insufficient available units (available: ${unit.units_available}, requested: ${input.quantity})`,
          400,
          'INSUFFICIENT_INVENTORY'
        );
      }
      newAvail -= input.quantity;
    }

    const newIssued = unit.units_issued + input.quantity;
    const newStatus =
      newAvail === 0 && newRes === 0 ? 'issued' : newAvail === 0 && newRes > 0 ? 'reserved' : 'available';

    const updateRes = await client.query(
      `UPDATE blood_units
       SET units_available = $2, units_reserved = $3, units_issued = $4, status = $5
       WHERE id = $1
       RETURNING *`,
      [unitId, newAvail, newRes, newIssued, newStatus]
    );

    await client.query(
      `INSERT INTO inventory_transactions (
         blood_unit_id, organization_id, request_id, transaction_type,
         quantity, previous_available, new_available, previous_reserved, new_reserved,
         notes, performed_by
       ) VALUES ($1, $2, $3, 'issue', $4, $5, $6, $7, $8, $9, $10)`,
      [
        unitId,
        organizationId,
        input.requestId ?? null,
        input.quantity,
        unit.units_available,
        newAvail,
        unit.units_reserved,
        newRes,
        input.notes ? sanitizeText(input.notes) : 'Units issued',
        user.id,
      ]
    );

    return updateRes.rows[0]!;
  });

  await recordAuditLog({
    actorId: user.id,
    actorRole: user.role,
    action: 'INVENTORY_UNIT_ISSUED',
    entityType: 'blood_unit',
    entityId: unitId,
    metadata: { quantity: input.quantity, fromReserved: input.fromReserved },
  });

  await notifyOrgMembersIfLowStock(
    organizationId,
    updated.blood_group as string,
    updated.component_type as string
  );

  return updated;
}

export async function reconcileBloodUnit(
  user: AuthenticatedUser,
  unitId: string,
  input: { action: 'release' | 'discard' | 'reconcile'; quantity: number; notes: string }
) {
  const organizationId = await resolveVerifiedOrganizationId(user);

  return withTransaction(async (client) => {
    const unitRes = await client.query<{
      id: string;
      units_available: number;
      units_reserved: number;
      status: string;
    }>(`SELECT * FROM blood_units WHERE id = $1 AND organization_id = $2 FOR UPDATE`, [
      unitId,
      organizationId,
    ]);

    const unit = unitRes.rows[0];
    if (!unit) {
      throw new NotFoundError('Blood unit not found');
    }

    let newAvail = unit.units_available;
    let newRes = unit.units_reserved;
    let newStatus = unit.status;

    if (input.action === 'release') {
      if (unit.units_reserved < input.quantity) {
        throw new AppError('Insufficient reserved units to release', 400, 'INSUFFICIENT_RESERVED');
      }
      newRes -= input.quantity;
      newAvail += input.quantity;
      newStatus = 'available';
    } else if (input.action === 'discard') {
      if (unit.units_available < input.quantity) {
        throw new AppError('Insufficient available units to discard', 400, 'INSUFFICIENT_INVENTORY');
      }
      newAvail -= input.quantity;
      if (newAvail === 0 && newRes === 0) {
        newStatus = 'discarded';
      }
    } else if (input.action === 'reconcile') {
      newAvail = Math.max(0, unit.units_available - input.quantity);
      if (newAvail === 0 && newRes === 0) {
        newStatus = 'discarded';
      }
    }

    const updated = await client.query(
      `UPDATE blood_units
       SET units_available = $2, units_reserved = $3, status = $4
       WHERE id = $1
       RETURNING *`,
      [unitId, newAvail, newRes, newStatus]
    );

    await client.query(
      `INSERT INTO inventory_transactions (
         blood_unit_id, organization_id, transaction_type, quantity,
         previous_available, new_available, previous_reserved, new_reserved,
         notes, performed_by
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        unitId,
        organizationId,
        input.action,
        input.quantity,
        unit.units_available,
        newAvail,
        unit.units_reserved,
        newRes,
        sanitizeText(input.notes),
        user.id,
      ]
    );

    return updated.rows[0];
  });
}

export async function listInventoryMovements(user: AuthenticatedUser, organizationId?: string) {
  const targetOrg =
    user.role === 'admin' ? organizationId ?? user.organizationId : await resolveVerifiedOrganizationId(user);

  const params: unknown[] = [];
  let where = '';
  if (targetOrg) {
    params.push(targetOrg);
    where = 'WHERE it.organization_id = $1';
  }

  const res = await query(
    `SELECT it.*, bu.unit_identifier, bu.blood_group, bu.component_type, p.full_name AS performed_by_name
     FROM inventory_transactions it
     JOIN blood_units bu ON bu.id = it.blood_unit_id
     LEFT JOIN profiles p ON p.id = it.performed_by
     ${where}
     ORDER BY it.created_at DESC
     LIMIT 100`,
    params
  );

  return res.rows;
}

export async function scanExpiryAlerts(user: AuthenticatedUser) {
  const organizationId = await resolveVerifiedOrganizationId(user);

  const expiredRes = await query<{ id: string; unit_identifier: string; blood_group: string }>(
    `UPDATE blood_units
     SET status = 'expired'
     WHERE organization_id = $1
       AND expiration_date <= CURRENT_DATE
       AND status IN ('available', 'reserved')
     RETURNING id, unit_identifier, blood_group`,
    [organizationId]
  );

  const expiringSoonRes = await query<{
    id: string;
    unit_identifier: string;
    blood_group: string;
    component_type: string;
    expiration_date: string;
  }>(
    `SELECT id, unit_identifier, blood_group, component_type, expiration_date
     FROM blood_units
     WHERE organization_id = $1
       AND expiration_date > CURRENT_DATE
       AND expiration_date <= CURRENT_DATE + ($2::text || ' days')::interval
       AND status IN ('available', 'reserved')`,
    [organizationId, String(EXPIRY_WARNING_DAYS)]
  );

  if (expiringSoonRes.rows.length > 0) {
    const members = await query<{ user_id: string }>(
      `SELECT user_id FROM organization_members WHERE organization_id = $1 AND is_active = TRUE`,
      [organizationId]
    );
    for (const m of members.rows) {
      await createNotification({
        userId: m.user_id,
        type: 'expiry_alert',
        title: `${expiringSoonRes.rows.length} blood unit(s) nearing expiration`,
        message: `Inventory units are expiring within ${EXPIRY_WARNING_DAYS} days. Review your inventory dashboard to prioritize or reconcile stock.`,
        link: '/hospital/inventory',
        dedupeKey: `expiry-scan-${organizationId}`,
        dedupeWindowMinutes: 720,
      });
    }
  }

  return {
    markedExpiredCount: expiredRes.rows.length,
    expiringSoonCount: expiringSoonRes.rows.length,
    expiringSoonUnits: expiringSoonRes.rows,
  };
}

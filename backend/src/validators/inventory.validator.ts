import { z } from 'zod';
import { bloodComponentEnum, bloodGroupEnum } from './auth.validator.js';

export const createUnitSchema = z.object({
  unitIdentifier: z.string().min(3).max(80),
  bloodGroup: bloodGroupEnum,
  componentType: bloodComponentEnum,
  unitsTotal: z.coerce.number().int().min(1).max(500).default(1),
  collectionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  expirationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  storageLocation: z.string().min(2).max(120),
  qualityStatus: z.enum(['quarantined', 'passed', 'failed']).default('passed'),
});

export const updateUnitSchema = z
  .object({
    storageLocation: z.string().min(2).max(120).optional(),
    qualityStatus: z.enum(['quarantined', 'passed', 'failed']).optional(),
  })
  .strict();

export const reserveUnitSchema = z.object({
  quantity: z.coerce.number().int().min(1).max(500),
  requestId: z.string().uuid().optional(),
  notes: z.string().max(500).optional(),
});

export const issueUnitSchema = z.object({
  quantity: z.coerce.number().int().min(1).max(500),
  fromReserved: z.boolean().default(false),
  requestId: z.string().uuid().optional(),
  notes: z.string().max(500).optional(),
});

export const reconcileUnitSchema = z.object({
  action: z.enum(['release', 'discard', 'reconcile']),
  quantity: z.coerce.number().int().min(1).max(500),
  notes: z.string().min(3).max(500),
});

export const inventoryQuerySchema = z.object({
  bloodGroup: bloodGroupEnum.optional(),
  componentType: bloodComponentEnum.optional(),
  status: z.enum(['available', 'reserved', 'issued', 'expired', 'discarded']).optional(),
  organizationId: z.string().uuid().optional(),
  expiringWithinDays: z.coerce.number().int().min(1).max(90).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

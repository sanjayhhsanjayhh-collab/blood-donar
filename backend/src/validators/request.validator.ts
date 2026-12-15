import { z } from 'zod';
import { bloodComponentEnum, bloodGroupEnum } from './auth.validator.js';

export const createRequestSchema = z.object({
  bloodGroup: bloodGroupEnum,
  componentType: bloodComponentEnum.default('whole_blood'),
  quantityUnits: z.coerce.number().int().min(1).max(100),
  hospitalName: z.string().min(2).max(160).optional(),
  city: z.string().min(2).max(100),
  district: z.string().min(2).max(100),
  requiredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  priority: z.enum(['routine', 'urgent', 'emergency']).default('urgent'),
  medicalContactName: z.string().min(2).max(120),
  medicalContactPhone: z.string().min(7).max(24),
  requestReason: z.string().min(5).max(1000),
  idempotencyKey: z.string().min(8).max(128).optional(),
});

export const updateRequestSchema = z
  .object({
    quantityUnits: z.coerce.number().int().min(1).max(100).optional(),
    requiredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    priority: z.enum(['routine', 'urgent', 'emergency']).optional(),
    medicalContactName: z.string().min(2).max(120).optional(),
    medicalContactPhone: z.string().min(7).max(24).optional(),
    requestReason: z.string().min(5).max(1000).optional(),
  })
  .strict();

export const verifyRequestSchema = z.object({
  verificationStatus: z.enum(['verified', 'rejected']),
  notes: z.string().max(1000).optional(),
});

export const updateRequestStatusSchema = z.object({
  status: z.enum([
    'under_review',
    'verified',
    'matching_donors',
    'partially_fulfilled',
    'fulfilled',
    'cancelled',
    'rejected',
  ]),
  fulfilledUnits: z.coerce.number().int().min(0).max(100).optional(),
  notes: z.string().max(1000).optional(),
});

export const matchDonorsSchema = z.object({
  donorIds: z.array(z.string().uuid()).min(1).max(25),
});

export const listRequestsQuerySchema = z.object({
  bloodGroup: bloodGroupEnum.optional(),
  componentType: bloodComponentEnum.optional(),
  city: z.string().max(100).optional(),
  priority: z.enum(['routine', 'urgent', 'emergency']).optional(),
  status: z
    .enum([
      'submitted',
      'under_review',
      'verified',
      'matching_donors',
      'partially_fulfilled',
      'fulfilled',
      'cancelled',
      'rejected',
    ])
    .optional(),
  verificationStatus: z.enum(['pending', 'verified', 'rejected', 'suspended']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

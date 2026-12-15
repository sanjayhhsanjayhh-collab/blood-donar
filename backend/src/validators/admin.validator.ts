import { z } from 'zod';

export const verifyEntitySchema = z.object({
  status: z.enum(['verified', 'rejected', 'suspended', 'pending']),
  notes: z.string().max(1000).optional(),
});

export const updateUserAccessSchema = z.object({
  role: z.enum(['donor', 'hospital', 'admin']).optional(),
  isActive: z.boolean().optional(),
});

export const adminAnalyticsQuerySchema = z.object({
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  city: z.string().max(100).optional(),
  organizationId: z.string().uuid().optional(),
});

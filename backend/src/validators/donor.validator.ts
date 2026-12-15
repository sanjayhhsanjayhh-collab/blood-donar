import { z } from 'zod';
import { bloodGroupEnum } from './auth.validator.js';

export const donorSearchQuerySchema = z.object({
  bloodGroup: bloodGroupEnum.optional(),
  city: z.string().max(100).optional(),
  district: z.string().max(100).optional(),
  pinCode: z.string().max(12).optional(),
  availability: z.enum(['available', 'unavailable', 'cooldown']).optional(),
  intervalEligibleOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  verifiedOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? true : v === 'true')),
  sortBy: z.enum(['recent', 'last_donation', 'city']).default('recent'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const updateDonorProfileSchema = z
  .object({
    fullName: z.string().min(2).max(120).optional(),
    phone: z.string().min(7).max(24).nullable().optional(),
    bloodGroup: bloodGroupEnum.optional(),
    dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    city: z.string().min(2).max(100).optional(),
    district: z.string().min(2).max(100).optional(),
    pinCode: z.string().regex(/^[A-Za-z0-9\- ]{3,12}$/).optional(),
    availabilityStatus: z.enum(['available', 'unavailable', 'cooldown']).optional(),
    lastDonationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    consentPublicDiscovery: z.boolean().optional(),
    consentEmergencyContact: z.boolean().optional(),
    hideExactDistrict: z.boolean().optional(),
  })
  .strict();

export const respondMatchSchema = z.object({
  status: z.enum(['accepted', 'declined']),
  donorMessage: z.string().max(500).optional(),
  shareContactWithRequester: z.boolean().default(false),
});

export const reportDonorSchema = z.object({
  reason: z.string().min(5).max(500),
});

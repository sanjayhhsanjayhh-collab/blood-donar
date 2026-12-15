import { z } from 'zod';

export const registerOrganizationSchema = z.object({
  name: z.string().min(2).max(160),
  organizationType: z.enum(['hospital', 'blood_bank', 'clinic']).default('hospital'),
  licenseNumber: z.string().min(3).max(80),
  email: z.string().email().max(255),
  phone: z.string().min(7).max(24),
  addressLine: z.string().min(4).max(255),
  city: z.string().min(2).max(100),
  district: z.string().min(2).max(100),
  pinCode: z.string().regex(/^[A-Za-z0-9\- ]{3,12}$/),
});

export const contactInquirySchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email().max(255),
  subject: z.string().min(3).max(200),
  message: z.string().min(10).max(2000),
});

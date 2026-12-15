import { z } from 'zod';

export const bloodGroupEnum = z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']);
export const bloodComponentEnum = z.enum([
  'whole_blood',
  'packed_rbc',
  'platelets',
  'plasma',
  'cryoprecipitate',
]);

const donorProfileRegistrationSchema = z.object({
  bloodGroup: bloodGroupEnum,
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  city: z.string().min(2).max(100),
  district: z.string().min(2).max(100),
  pinCode: z.string().regex(/^[A-Za-z0-9\- ]{3,12}$/),
  lastDonationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  consentPublicDiscovery: z.boolean().default(false),
  consentEmergencyContact: z.boolean().default(true),
});

const organizationRegistrationSchema = z.object({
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

export const registerSchema = z
  .object({
    email: z.string().email().max(255),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128)
      .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
      .regex(/[0-9]/, 'Password must contain at least one number'),
    fullName: z.string().min(2).max(120),
    phone: z.string().min(7).max(24).optional(),
    role: z.enum(['donor', 'hospital']).default('donor'),
    donorProfile: donorProfileRegistrationSchema.optional(),
    organization: organizationRegistrationSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'donor' && !data.donorProfile) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['donorProfile'],
        message: 'Donor profile details are required for donor registration',
      });
    }
    if (data.role === 'hospital' && !data.organization) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['organization'],
        message: 'Organization details are required for hospital registration',
      });
    }
  });

export const bootstrapSchema = z
  .object({
    email: z.string().email().max(255).optional(),
    fullName: z.string().min(2).max(120),
    phone: z.string().min(7).max(24).optional(),
    role: z.enum(['donor', 'hospital']).default('donor'),
    donorProfile: donorProfileRegistrationSchema.optional(),
    organization: organizationRegistrationSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'donor' && !data.donorProfile) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['donorProfile'],
        message: 'Donor profile details are required',
      });
    }
    if (data.role === 'hospital' && !data.organization) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['organization'],
        message: 'Organization details are required',
      });
    }
  });

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const setupAdminSchema = z.object({
  email: z.string().email().max(255),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128)
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
  fullName: z.string().min(2).max(120),
  phone: z.string().min(7).max(24).optional(),
});

export const notificationPreferencesSchema = z.object({
  in_app: z.boolean(),
  email: z.boolean(),
  request_alerts: z.boolean(),
  donor_match_alerts: z.boolean(),
  low_stock_alerts: z.boolean(),
  expiry_alerts: z.boolean(),
  verification_alerts: z.boolean(),
});

export const updateProfileSchema = z
  .object({
    fullName: z.string().min(2).max(120).optional(),
    phone: z.string().min(7).max(24).nullable().optional(),
    notificationPreferences: notificationPreferencesSchema.partial().optional(),
  })
  .strict();

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
if (process.env.NODE_ENV !== 'test') {
  dotenv.config({ path: path.resolve(__dirname, '..', '..', '.env') });
  dotenv.config();
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  DATABASE_URL: z.string().optional(),
  SUPABASE_URL: z.string().optional(),
  SUPABASE_ANON_KEY: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  SUPABASE_JWT_SECRET: z.string().optional(),
  AUTH_JWT_SECRET: z.string().optional(),
  CSRF_SECRET: z.string().default('dev-csrf-secret-change-in-production-32'),
  VERCEL: z.string().optional(),
  VERCEL_URL: z.string().optional(),
  VERCEL_BRANCH_URL: z.string().optional(),
  VERCEL_PROJECT_PRODUCTION_URL: z.string().optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().default('LIFE LINK <no-reply@lifelink.org>'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  throw new Error('Invalid environment configuration');
}

const isSupabaseConfigured = Boolean(
  parsed.data.SUPABASE_URL &&
    !parsed.data.SUPABASE_URL.includes('your-project-ref') &&
    (parsed.data.SUPABASE_SERVICE_ROLE_KEY || parsed.data.SUPABASE_JWT_SECRET)
);

const effectiveJwtSecret =
  parsed.data.SUPABASE_JWT_SECRET && !parsed.data.SUPABASE_JWT_SECRET.includes('your-supabase')
    ? parsed.data.SUPABASE_JWT_SECRET
    : parsed.data.AUTH_JWT_SECRET ||
      (parsed.data.NODE_ENV !== 'production' ? parsed.data.CSRF_SECRET : '');

function toOrigin(value: string | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    return new URL(withProtocol).origin;
  } catch {
    return null;
  }
}

const configuredOrigins = parsed.data.CORS_ORIGINS.split(',')
  .map((o) => toOrigin(o) ?? o.trim())
  .filter(Boolean);

const runtimeOrigins = [
  process.env.FRONTEND_URL ? toOrigin(parsed.data.FRONTEND_URL) : null,
  toOrigin(parsed.data.VERCEL_URL),
  toOrigin(parsed.data.VERCEL_BRANCH_URL),
  toOrigin(parsed.data.VERCEL_PROJECT_PRODUCTION_URL),
].filter((origin): origin is string => Boolean(origin));

export const env = {
  ...parsed.data,
  corsOriginList: Array.from(new Set([...configuredOrigins, ...runtimeOrigins])),
  isSupabaseConfigured,
  effectiveJwtSecret,
  isSmtpConfigured: Boolean(parsed.data.SMTP_HOST && parsed.data.SMTP_USER && parsed.data.SMTP_PASS),
};

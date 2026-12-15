import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { query, withTransaction } from '../config/db.js';
import { env } from '../config/env.js';
import { getSupabaseAdmin, getSupabasePublic } from '../config/supabase.js';
import { ConflictError, ForbiddenError, NotFoundError, ServiceUnavailableError, UnauthorizedError } from '../utils/errors.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { sanitizeText } from '../utils/sanitize.js';
import { recordAuditLog } from './audit.service.js';

function signLocalSessionToken(userId: string, email: string) {
  if (!env.effectiveJwtSecret) {
    throw new ServiceUnavailableError(
      'JWT secret is not configured. Set SUPABASE_JWT_SECRET or AUTH_JWT_SECRET in backend/.env.'
    );
  }
  const expiresInSeconds = 60 * 60 * 24 * 7;
  const expiresAt = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const accessToken = jwt.sign(
    { sub: userId, email, aud: 'authenticated' },
    env.effectiveJwtSecret,
    { algorithm: 'HS256', expiresIn: expiresInSeconds }
  );
  return { accessToken, expiresAt };
}

interface ProvisionInput {
  userId: string;
  email: string;
  passwordHash?: string;
  fullName: string;
  phone?: string;
  role: 'donor' | 'hospital';
  donorProfile?: {
    bloodGroup: string;
    dateOfBirth: string;
    city: string;
    district: string;
    pinCode: string;
    lastDonationDate?: string | null;
    consentPublicDiscovery?: boolean;
    consentEmergencyContact?: boolean;
  };
  organization?: {
    name: string;
    organizationType: 'hospital' | 'blood_bank' | 'clinic';
    licenseNumber: string;
    email: string;
    phone: string;
    addressLine: string;
    city: string;
    district: string;
    pinCode: string;
  };
}

export async function getSetupStatus(): Promise<{ hasAdmin: boolean }> {
  const res = await query<{ exists: boolean }>(
    `SELECT EXISTS(
       SELECT 1 FROM profiles WHERE role = 'admin' AND is_deleted = FALSE
     ) AS exists`
  );
  return { hasAdmin: Boolean(res.rows[0]?.exists) };
}

export async function setupInitialAdmin(input: {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
}) {
  const status = await getSetupStatus();
  if (status.hasAdmin) {
    throw new ForbiddenError('Initial administrator setup is disabled because an admin already exists.');
  }

  const normalizedEmail = input.email.toLowerCase().trim();
  const existingEmail = await query<{ id: string }>(
    `SELECT id FROM profiles WHERE email = $1`,
    [normalizedEmail]
  );
  if (existingEmail.rows.length > 0) {
    throw new ConflictError('An account with this email already exists');
  }

  const supabaseAdmin = getSupabaseAdmin();
  const supabasePublic = getSupabasePublic();

  let userId: string;
  let passwordHash: string | null = null;
  let session: { accessToken: string; refreshToken?: string; expiresAt?: number } | null = null;

  if (supabaseAdmin || supabasePublic) {
    if (supabaseAdmin) {
      const { data, error } = await supabaseAdmin.auth.admin.createUser({
        email: normalizedEmail,
        password: input.password,
        email_confirm: true,
        user_metadata: { full_name: input.fullName, role: 'admin' },
      });
      if (error || !data.user) {
        throw new ConflictError(error?.message ?? 'Failed to create admin user in Supabase');
      }
      userId = data.user.id;
    } else {
      const { data, error } = await supabasePublic!.auth.signUp({
        email: normalizedEmail,
        password: input.password,
        options: { data: { full_name: input.fullName, role: 'admin' } },
      });
      if (error || !data.user) {
        throw new ConflictError(error?.message ?? 'Failed to create admin user in Supabase');
      }
      userId = data.user.id;
    }

    if (supabasePublic) {
      const signInRes = await supabasePublic.auth.signInWithPassword({
        email: normalizedEmail,
        password: input.password,
      });
      if (!signInRes.error && signInRes.data.session) {
        session = {
          accessToken: signInRes.data.session.access_token,
          refreshToken: signInRes.data.session.refresh_token,
          expiresAt: signInRes.data.session.expires_at,
        };
      }
    }
  } else {
    userId = crypto.randomUUID();
    passwordHash = hashPassword(input.password);
    session = signLocalSessionToken(userId, normalizedEmail);
  }

  await withTransaction(async (client) => {
    const doubleCheck = await client.query<{ exists: boolean }>(
      `SELECT EXISTS(SELECT 1 FROM profiles WHERE role = 'admin' AND is_deleted = FALSE) AS exists`
    );
    if (doubleCheck.rows[0]?.exists) {
      throw new ForbiddenError('Initial administrator already exists');
    }

    await client.query(
      `INSERT INTO profiles (id, email, password_hash, full_name, phone, role)
       VALUES ($1, $2, $3, $4, $5, 'admin')`,
      [userId, normalizedEmail, passwordHash, sanitizeText(input.fullName), input.phone ? sanitizeText(input.phone) : null]
    );

    await client.query(
      `INSERT INTO audit_logs (actor_id, actor_role, action, entity_type, entity_id)
       VALUES ($1, 'admin', 'INITIAL_ADMIN_CREATED', 'profile', $1)`,
      [userId]
    );
  });

  return {
    user: { id: userId, email: normalizedEmail, fullName: input.fullName, role: 'admin' },
    session,
  };
}

export async function provisionUserProfile(input: ProvisionInput) {
  const existing = await query<{ id: string }>(`SELECT id FROM profiles WHERE id = $1`, [input.userId]);
  if (existing.rows.length > 0) {
    throw new ConflictError('Profile already provisioned for this account');
  }

  return withTransaction(async (client) => {
    await client.query(
      `INSERT INTO profiles (id, email, password_hash, full_name, phone, role)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        input.userId,
        input.email.toLowerCase().trim(),
        input.passwordHash ?? null,
        sanitizeText(input.fullName),
        input.phone ? sanitizeText(input.phone) : null,
        input.role,
      ]
    );

    if (input.role === 'donor' && input.donorProfile) {
      await client.query(
        `INSERT INTO donor_profiles (
           user_id, blood_group, date_of_birth, city, district, pin_code,
           last_donation_date, consent_public_discovery, consent_emergency_contact,
           verification_status
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'pending')`,
        [
          input.userId,
          input.donorProfile.bloodGroup,
          input.donorProfile.dateOfBirth,
          sanitizeText(input.donorProfile.city),
          sanitizeText(input.donorProfile.district),
          sanitizeText(input.donorProfile.pinCode),
          input.donorProfile.lastDonationDate ?? null,
          input.donorProfile.consentPublicDiscovery ?? false,
          input.donorProfile.consentEmergencyContact ?? true,
        ]
      );
    }

    if (input.role === 'hospital' && input.organization) {
      const orgRes = await client.query<{ id: string }>(
        `INSERT INTO organizations (
           name, organization_type, license_number, email, phone,
           address_line, city, district, pin_code, verification_status
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'pending')
         RETURNING id`,
        [
          sanitizeText(input.organization.name),
          input.organization.organizationType,
          sanitizeText(input.organization.licenseNumber),
          input.organization.email.toLowerCase().trim(),
          sanitizeText(input.organization.phone),
          sanitizeText(input.organization.addressLine),
          sanitizeText(input.organization.city),
          sanitizeText(input.organization.district),
          sanitizeText(input.organization.pinCode),
        ]
      );

      const orgId = orgRes.rows[0]?.id;
      if (orgId) {
        await client.query(
          `INSERT INTO organization_members (organization_id, user_id, member_role, is_active)
           VALUES ($1, $2, 'owner', TRUE)`,
          [orgId, input.userId]
        );
      }
    }

    await client.query(
      `INSERT INTO audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata)
       VALUES ($1, $2, 'USER_REGISTERED', 'profile', $1, $3::jsonb)`,
      [input.userId, input.role, JSON.stringify({ role: input.role })]
    );

    return { userId: input.userId, email: input.email, role: input.role };
  });
}

export async function registerWithSupabase(input: {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
  role: 'donor' | 'hospital';
  donorProfile?: ProvisionInput['donorProfile'];
  organization?: ProvisionInput['organization'];
}) {
  const supabaseAdmin = getSupabaseAdmin();
  const supabasePublic = getSupabasePublic();

  // Local PostgreSQL salted scrypt authentication fallback when Supabase credentials are not configured
  if (!supabaseAdmin && !supabasePublic) {
    const normalizedEmail = input.email.toLowerCase().trim();
    const existingEmail = await query<{ id: string }>(
      `SELECT id FROM profiles WHERE email = $1`,
      [normalizedEmail]
    );
    if (existingEmail.rows.length > 0) {
      throw new ConflictError('An account with this email already exists');
    }

    const userId = crypto.randomUUID();
    const passwordHash = hashPassword(input.password);

    await provisionUserProfile({
      userId,
      email: normalizedEmail,
      passwordHash,
      fullName: input.fullName,
      phone: input.phone,
      role: input.role,
      donorProfile: input.donorProfile,
      organization: input.organization,
    });

    const session = signLocalSessionToken(userId, normalizedEmail);
    return {
      user: { id: userId, email: normalizedEmail, fullName: input.fullName, role: input.role },
      session,
    };
  }

  let userId: string | undefined;

  if (supabaseAdmin) {
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email: input.email,
      password: input.password,
      email_confirm: true,
      user_metadata: { full_name: input.fullName, role: input.role },
    });
    if (error) {
      throw new ConflictError(error.message);
    }
    userId = data.user?.id;
  } else if (supabasePublic) {
    const { data, error } = await supabasePublic.auth.signUp({
      email: input.email,
      password: input.password,
      options: { data: { full_name: input.fullName, role: input.role } },
    });
    if (error) {
      throw new ConflictError(error.message);
    }
    userId = data.user?.id;
  }

  if (!userId) {
    throw new ServiceUnavailableError('Failed to create authentication account');
  }

  try {
    await provisionUserProfile({
      userId,
      email: input.email,
      fullName: input.fullName,
      phone: input.phone,
      role: input.role,
      donorProfile: input.donorProfile,
      organization: input.organization,
    });
  } catch (err) {
    if (supabaseAdmin) {
      await supabaseAdmin.auth.admin.deleteUser(userId).catch(() => undefined);
    }
    throw err;
  }

  // Sign in to return active session tokens when public client is configured
  if (supabasePublic) {
    const signInRes = await supabasePublic.auth.signInWithPassword({
      email: input.email,
      password: input.password,
    });
    if (!signInRes.error && signInRes.data.session) {
      return {
        user: { id: userId, email: input.email, fullName: input.fullName, role: input.role },
        session: {
          accessToken: signInRes.data.session.access_token,
          refreshToken: signInRes.data.session.refresh_token,
          expiresAt: signInRes.data.session.expires_at,
        },
      };
    }
  }

  return {
    user: { id: userId, email: input.email, fullName: input.fullName, role: input.role },
    session: null,
  };
}

export async function loginWithSupabase(email: string, password: string) {
  const supabasePublic = getSupabasePublic();
  if (!supabasePublic) {
    const normalizedEmail = email.toLowerCase().trim();
    const profileRes = await query<{
      id: string;
      email: string;
      password_hash: string | null;
      full_name: string;
      role: string;
      is_active: boolean;
      is_deleted: boolean;
    }>(
      `SELECT id, email, password_hash, full_name, role, is_active, is_deleted
       FROM profiles
       WHERE email = $1`,
      [normalizedEmail]
    );

    const profile = profileRes.rows[0];
    if (
      !profile ||
      profile.is_deleted ||
      !profile.is_active ||
      !profile.password_hash ||
      !verifyPassword(password, profile.password_hash)
    ) {
      throw new UnauthorizedError('Invalid email or password');
    }

    await query(`UPDATE profiles SET last_login_at = NOW() WHERE id = $1`, [profile.id]);
    const session = signLocalSessionToken(profile.id, profile.email);

    return {
      user: {
        id: profile.id,
        email: profile.email,
        fullName: profile.full_name,
        role: profile.role,
      },
      session,
    };
  }

  const { data, error } = await supabasePublic.auth.signInWithPassword({ email, password });
  if (error || !data.session || !data.user) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const profileRes = await query<{
    id: string;
    email: string;
    full_name: string;
    role: string;
    is_active: boolean;
    is_deleted: boolean;
  }>(
    `SELECT id, email, full_name, role, is_active, is_deleted FROM profiles WHERE id = $1`,
    [data.user.id]
  );

  const profile = profileRes.rows[0];
  if (!profile || profile.is_deleted || !profile.is_active) {
    throw new UnauthorizedError('Account is inactive or unavailable');
  }

  await query(`UPDATE profiles SET last_login_at = NOW() WHERE id = $1`, [profile.id]);

  return {
    user: {
      id: profile.id,
      email: profile.email,
      fullName: profile.full_name,
      role: profile.role,
    },
    session: {
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
      expiresAt: data.session.expires_at,
    },
  };
}

export async function getCurrentUserProfile(userId: string) {
  const res = await query(
    `SELECT p.id, p.email, p.full_name, p.phone, p.role, p.is_active,
            p.notification_preferences, p.last_login_at, p.created_at,
            om.organization_id, o.name AS organization_name, o.verification_status AS organization_verification_status
     FROM profiles p
     LEFT JOIN organization_members om ON om.user_id = p.id AND om.is_active = TRUE
     LEFT JOIN organizations o ON o.id = om.organization_id
     WHERE p.id = $1 AND p.is_deleted = FALSE
     LIMIT 1`,
    [userId]
  );
  if (!res.rows[0]) {
    throw new NotFoundError('Profile not found');
  }
  return res.rows[0];
}

export async function updateOwnProfile(
  userId: string,
  updates: { fullName?: string; phone?: string | null; notificationPreferences?: Record<string, boolean> }
) {
  const current = await getCurrentUserProfile(userId);
  const mergedPrefs = {
    ...(current.notification_preferences as Record<string, boolean>),
    ...(updates.notificationPreferences ?? {}),
  };

  const res = await query(
    `UPDATE profiles
     SET full_name = COALESCE($2, full_name),
         phone = CASE WHEN $3::boolean THEN $4 ELSE phone END,
         notification_preferences = $5::jsonb
     WHERE id = $1 AND is_deleted = FALSE
     RETURNING id, email, full_name, phone, role, notification_preferences`,
    [
      userId,
      updates.fullName ? sanitizeText(updates.fullName) : null,
      updates.phone !== undefined,
      updates.phone ? sanitizeText(updates.phone) : null,
      JSON.stringify(mergedPrefs),
    ]
  );

  return res.rows[0];
}

export async function deleteOwnAccount(userId: string) {
  await withTransaction(async (client) => {
    const anonymizedEmail = `deleted-${userId}@anonymized.local`;
    await client.query(
      `UPDATE profiles
       SET full_name = 'Deleted User',
           email = $2,
           phone = NULL,
           is_active = FALSE,
           is_deleted = TRUE
       WHERE id = $1`,
      [userId, anonymizedEmail]
    );

    await client.query(
      `UPDATE donor_profiles
       SET consent_public_discovery = FALSE,
           consent_emergency_contact = FALSE,
           availability_status = 'unavailable',
           is_deleted = TRUE
       WHERE user_id = $1`,
      [userId]
    );

    await client.query(
      `UPDATE organization_members SET is_active = FALSE WHERE user_id = $1`,
      [userId]
    );
  });

  await recordAuditLog({
    actorId: userId,
    action: 'ACCOUNT_DELETED',
    entityType: 'profile',
    entityId: userId,
  });

  const supabaseAdmin = getSupabaseAdmin();
  if (supabaseAdmin) {
    await supabaseAdmin.auth.admin.deleteUser(userId).catch(() => undefined);
  }
}

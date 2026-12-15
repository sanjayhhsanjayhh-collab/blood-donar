import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { query } from '../config/db.js';
import { env } from '../config/env.js';
import { getSupabaseAdmin } from '../config/supabase.js';
import { AuthenticatedUser, UserRole } from '../types/models.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';

interface JwtPayload {
  sub?: string;
  email?: string;
  role?: string;
  aud?: string;
}

async function resolveUserIdFromToken(token: string): Promise<{ userId: string; email?: string }> {
  // 1. Prefer Supabase JWT Secret verification when configured
  if (env.SUPABASE_JWT_SECRET && !env.SUPABASE_JWT_SECRET.includes('your-supabase')) {
    try {
      const decoded = jwt.verify(token, env.SUPABASE_JWT_SECRET, {
        algorithms: ['HS256'],
      }) as JwtPayload;
      if (!decoded.sub) {
        throw new UnauthorizedError('Invalid token subject');
      }
      return { userId: decoded.sub, email: decoded.email };
    } catch (err) {
      if (err instanceof UnauthorizedError) throw err;
      throw new UnauthorizedError('Invalid or expired authentication token');
    }
  }

  // 2. Supabase Auth Admin session verification when configured without JWT secret
  const supabaseAdmin = getSupabaseAdmin();
  if (supabaseAdmin) {
    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data.user) {
      throw new UnauthorizedError('Invalid or expired Supabase session');
    }
    return { userId: data.user.id, email: data.user.email };
  }

  // 3. Local PostgreSQL Auth JWT verification (dev/self-hosted fallback)
  if (env.effectiveJwtSecret) {
    try {
      const decoded = jwt.verify(token, env.effectiveJwtSecret, {
        algorithms: ['HS256'],
      }) as JwtPayload;
      if (!decoded.sub) {
        throw new UnauthorizedError('Invalid token subject');
      }
      return { userId: decoded.sub, email: decoded.email };
    } catch (err) {
      if (err instanceof UnauthorizedError) throw err;
      throw new UnauthorizedError('Invalid or expired authentication token');
    }
  }

  throw new UnauthorizedError(
    'Authentication provider is not configured (set SUPABASE_JWT_SECRET or AUTH_JWT_SECRET)'
  );
}

async function loadAuthenticatedUser(userId: string): Promise<AuthenticatedUser> {
  const result = await query<{
    id: string;
    email: string;
    full_name: string;
    role: UserRole;
    is_active: boolean;
    is_deleted: boolean;
    organization_id: string | null;
    org_verified: boolean | null;
  }>(
    `SELECT p.id, p.email, p.full_name, p.role, p.is_active, p.is_deleted,
            om.organization_id,
            (o.verification_status = 'verified' AND o.is_active = TRUE) AS org_verified
     FROM profiles p
     LEFT JOIN organization_members om ON om.user_id = p.id AND om.is_active = TRUE
     LEFT JOIN organizations o ON o.id = om.organization_id
     WHERE p.id = $1
     LIMIT 1`,
    [userId]
  );

  const row = result.rows[0];
  if (!row || row.is_deleted) {
    throw new UnauthorizedError('User account not found');
  }
  if (!row.is_active) {
    throw new ForbiddenError('Account has been deactivated');
  }

  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    isActive: row.is_active,
    organizationId: row.organization_id,
    organizationVerified: Boolean(row.org_verified),
  };
}

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('Missing Bearer authorization token');
    }
    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new UnauthorizedError('Empty authorization token');
    }

    const { userId } = await resolveUserIdFromToken(token);
    req.user = await loadAuthenticatedUser(userId);
    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalAuthenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }
  try {
    const token = authHeader.slice(7).trim();
    if (token) {
      const { userId } = await resolveUserIdFromToken(token);
      req.user = await loadAuthenticatedUser(userId);
    }
  } catch {
    // Public routes ignore invalid optional tokens
  }
  next();
}

export { resolveUserIdFromToken };

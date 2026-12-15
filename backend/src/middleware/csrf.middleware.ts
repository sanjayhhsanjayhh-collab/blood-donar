import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { ForbiddenError } from '../utils/errors.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Origin & header CSRF safeguard for cookie-authenticated or browser state-changing calls.
 * API endpoints primarily use explicit Bearer JWTs, while cookie-based calls must pass
 * origin allowlist checks.
 */
export function csrfProtection(req: Request, _res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method)) {
    next();
    return;
  }

  const hasCookies = Boolean(req.headers.cookie);
  const hasBearer = Boolean(req.headers.authorization?.startsWith('Bearer '));

  if (hasCookies && !hasBearer) {
    const origin = req.headers.origin;
    if (origin && !env.corsOriginList.includes(origin)) {
      next(new ForbiddenError('Origin not permitted for state-changing request'));
      return;
    }
  }

  next();
}

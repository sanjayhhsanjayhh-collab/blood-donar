import { NextFunction, Request, Response } from 'express';
import { UserRole } from '../types/models.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError('Authentication required'));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(new ForbiddenError(`Access restricted to: ${allowedRoles.join(', ')}`));
      return;
    }
    next();
  };
}

export function requireVerifiedOrganization(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(new UnauthorizedError('Authentication required'));
    return;
  }
  if (req.user.role === 'admin') {
    next();
    return;
  }
  if (req.user.role !== 'hospital') {
    next(new ForbiddenError('Hospital or blood bank role required'));
    return;
  }
  if (!req.user.organizationId || !req.user.organizationVerified) {
    next(
      new ForbiddenError(
        'Your organization must be verified by an administrator before performing this action'
      )
    );
    return;
  }
  next();
}

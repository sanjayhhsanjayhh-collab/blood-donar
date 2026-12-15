import { Request, Response } from 'express';
import * as authService from '../services/auth.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { UnauthorizedError } from '../utils/errors.js';
import { resolveUserIdFromToken } from '../middleware/auth.middleware.js';

export const register = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.registerWithSupabase(req.body);
  res.status(201).json(result);
});

export const setupStatus = asyncHandler(async (_req: Request, res: Response) => {
  const status = await authService.getSetupStatus();
  res.status(200).json(status);
});

export const setupAdmin = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.setupInitialAdmin(req.body);
  res.status(201).json(result);
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.loginWithSupabase(req.body.email, req.body.password);
  res.status(200).json(result);
});

export const bootstrapProfile = asyncHandler(async (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    throw new UnauthorizedError('Missing Bearer token for profile bootstrap');
  }
  const token = authHeader.slice(7).trim();
  const { userId, email } = await resolveUserIdFromToken(token);

  const result = await authService.provisionUserProfile({
    userId,
    email: email ?? req.body.email,
    fullName: req.body.fullName,
    phone: req.body.phone,
    role: req.body.role === 'hospital' ? 'hospital' : 'donor',
    donorProfile: req.body.donorProfile,
    organization: req.body.organization,
  });

  res.status(201).json(result);
});

export const getMe = asyncHandler(async (req: Request, res: Response) => {
  const profile = await authService.getCurrentUserProfile(req.user!.id);
  res.status(200).json({ profile });
});

export const updateMe = asyncHandler(async (req: Request, res: Response) => {
  const profile = await authService.updateOwnProfile(req.user!.id, req.body);
  res.status(200).json({ profile });
});

export const deleteMe = asyncHandler(async (req: Request, res: Response) => {
  await authService.deleteOwnAccount(req.user!.id);
  res.status(200).json({ deleted: true });
});

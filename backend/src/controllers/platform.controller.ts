import { Request, Response } from 'express';
import * as organizationService from '../services/organization.service.js';
import * as notificationService from '../services/notification.service.js';
import * as adminService from '../services/admin.service.js';
import * as publicService from '../services/public.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getPublicOverview = asyncHandler(async (_req: Request, res: Response) => {
  const data = await publicService.getPublicOverview();
  res.status(200).json(data);
});

export const submitContact = asyncHandler(async (req: Request, res: Response) => {
  const inquiry = await publicService.submitContactInquiry(req.body);
  res.status(201).json({ inquiry, message: 'Thank you. Your inquiry has been recorded.' });
});

export const registerOrganization = asyncHandler(async (req: Request, res: Response) => {
  const organization = await organizationService.registerOrganizationForUser(req.user!, req.body);
  res.status(201).json({ organization });
});

export const getMyOrganization = asyncHandler(async (req: Request, res: Response) => {
  const summary = await organizationService.getMyOrganizationSummary(req.user!);
  res.status(200).json(summary);
});

export const listNotifications = asyncHandler(async (req: Request, res: Response) => {
  const data = await notificationService.listUserNotifications(
    req.user!.id,
    req.query.page,
    req.query.limit
  );
  res.status(200).json(data);
});

export const markNotificationRead = asyncHandler(async (req: Request, res: Response) => {
  const updated = await notificationService.markNotificationRead(
    req.user!.id,
    String(req.params.notificationId)
  );
  res.status(200).json({ updated });
});

export const markAllNotificationsRead = asyncHandler(async (req: Request, res: Response) => {
  const count = await notificationService.markAllNotificationsRead(req.user!.id);
  res.status(200).json({ updatedCount: count });
});

export const getAdminAnalytics = asyncHandler(async (req: Request, res: Response) => {
  const data = await adminService.getAdminAnalytics(req.query);
  res.status(200).json(data);
});

export const listAdminUsers = asyncHandler(async (req: Request, res: Response) => {
  const data = await adminService.listUsersForAdmin(
    req.query.page,
    req.query.limit,
    typeof req.query.role === 'string' ? req.query.role : undefined
  );
  res.status(200).json(data);
});

export const updateAdminUserAccess = asyncHandler(async (req: Request, res: Response) => {
  const user = await adminService.updateUserAccess(req.user!, String(req.params.userId), req.body);
  res.status(200).json({ user });
});

export const listAdminOrganizations = asyncHandler(async (_req: Request, res: Response) => {
  const items = await adminService.listOrganizationsForAdmin();
  res.status(200).json({ items });
});

export const verifyOrganization = asyncHandler(async (req: Request, res: Response) => {
  const organization = await adminService.verifyOrganization(
    req.user!,
    String(req.params.organizationId),
    req.body
  );
  res.status(200).json({ organization });
});

export const verifyDonor = asyncHandler(async (req: Request, res: Response) => {
  const donorProfile = await adminService.verifyDonorProfile(
    req.user!,
    String(req.params.donorId),
    req.body
  );
  res.status(200).json({ donorProfile });
});

export const listDonorReports = asyncHandler(async (_req: Request, res: Response) => {
  const items = await adminService.listDonorReports();
  res.status(200).json({ items });
});

export const listAuditLogs = asyncHandler(async (req: Request, res: Response) => {
  const data = await adminService.listAuditLogs(req.query.page, req.query.limit);
  res.status(200).json(data);
});

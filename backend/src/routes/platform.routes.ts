import { Router } from 'express';
import { z } from 'zod';
import * as platformController from '../controllers/platform.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { sensitiveActionLimiter } from '../middleware/rateLimit.middleware.js';
import { requireRole } from '../middleware/rbac.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { adminAnalyticsQuerySchema, updateUserAccessSchema, verifyEntitySchema } from '../validators/admin.validator.js';
import { contactInquirySchema, registerOrganizationSchema } from '../validators/organization.validator.js';

export const publicRouter = Router();
publicRouter.get('/overview', platformController.getPublicOverview);
publicRouter.post(
  '/contact',
  sensitiveActionLimiter,
  validate({ body: contactInquirySchema }),
  platformController.submitContact
);

export const organizationRouter = Router();
organizationRouter.use(authenticate, requireRole('hospital', 'admin'));
organizationRouter.get('/me', platformController.getMyOrganization);
organizationRouter.post(
  '/register',
  validate({ body: registerOrganizationSchema }),
  platformController.registerOrganization
);

export const notificationRouter = Router();
notificationRouter.use(authenticate);
notificationRouter.get('/', platformController.listNotifications);
notificationRouter.post('/read-all', platformController.markAllNotificationsRead);
notificationRouter.patch(
  '/:notificationId/read',
  validate({ params: z.object({ notificationId: z.string().uuid() }) }),
  platformController.markNotificationRead
);

export const adminRouter = Router();
adminRouter.use(authenticate, requireRole('admin'));
adminRouter.get('/analytics', validate({ query: adminAnalyticsQuerySchema }), platformController.getAdminAnalytics);
adminRouter.get('/users', platformController.listAdminUsers);
adminRouter.patch(
  '/users/:userId',
  validate({ params: z.object({ userId: z.string().uuid() }), body: updateUserAccessSchema }),
  platformController.updateAdminUserAccess
);
adminRouter.get('/organizations', platformController.listAdminOrganizations);
adminRouter.post(
  '/organizations/:organizationId/verify',
  validate({ params: z.object({ organizationId: z.string().uuid() }), body: verifyEntitySchema }),
  platformController.verifyOrganization
);
adminRouter.post(
  '/donors/:donorId/verify',
  validate({ params: z.object({ donorId: z.string().uuid() }), body: verifyEntitySchema }),
  platformController.verifyDonor
);
adminRouter.get('/donor-reports', platformController.listDonorReports);
adminRouter.get('/audit-logs', platformController.listAuditLogs);

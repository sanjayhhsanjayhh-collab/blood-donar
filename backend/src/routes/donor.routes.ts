import { Router } from 'express';
import { z } from 'zod';
import * as donorController from '../controllers/donor.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware.js';
import { sensitiveActionLimiter } from '../middleware/rateLimit.middleware.js';
import { requireRole, requireVerifiedOrganization } from '../middleware/rbac.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  donorSearchQuerySchema,
  reportDonorSchema,
  respondMatchSchema,
  updateDonorProfileSchema,
} from '../validators/donor.validator.js';

const router = Router();

const uuidParam = (key: string) => z.object({ [key]: z.string().uuid() });

router.get(
  '/search',
  optionalAuthenticate,
  validate({ query: donorSearchQuerySchema }),
  donorController.searchDonors
);

router.get('/me', authenticate, requireRole('donor'), donorController.getMyDonorProfile);
router.patch(
  '/me',
  authenticate,
  requireRole('donor'),
  validate({ body: updateDonorProfileSchema }),
  donorController.updateMyDonorProfile
);

router.patch(
  '/matches/:matchId',
  authenticate,
  requireRole('donor'),
  validate({ params: uuidParam('matchId'), body: respondMatchSchema }),
  donorController.respondToMatch
);

router.post(
  '/:donorId/report',
  authenticate,
  sensitiveActionLimiter,
  validate({ params: uuidParam('donorId'), body: reportDonorSchema }),
  donorController.reportDonor
);

router.post(
  '/:donorId/contact',
  authenticate,
  requireVerifiedOrganization,
  sensitiveActionLimiter,
  validate({
    params: uuidParam('donorId'),
    body: z.object({ requestId: z.string().uuid() }),
  }),
  donorController.requestContact
);

export default router;

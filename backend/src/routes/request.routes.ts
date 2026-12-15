import { Router } from 'express';
import { z } from 'zod';
import * as requestController from '../controllers/request.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware.js';
import { sensitiveActionLimiter } from '../middleware/rateLimit.middleware.js';
import { requireRole, requireVerifiedOrganization } from '../middleware/rbac.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  createRequestSchema,
  listRequestsQuerySchema,
  matchDonorsSchema,
  updateRequestSchema,
  updateRequestStatusSchema,
  verifyRequestSchema,
} from '../validators/request.validator.js';

const router = Router();

const requestIdParam = z.object({ requestId: z.string().uuid() });

router.get(
  '/public',
  optionalAuthenticate,
  validate({ query: listRequestsQuerySchema }),
  requestController.listPublicRequests
);

router.get(
  '/',
  authenticate,
  validate({ query: listRequestsQuerySchema }),
  requestController.listRequests
);

router.post(
  '/',
  authenticate,
  requireRole('hospital', 'admin'),
  sensitiveActionLimiter,
  validate({ body: createRequestSchema }),
  requestController.createRequest
);

router.patch(
  '/:requestId',
  authenticate,
  requireRole('hospital', 'admin'),
  validate({ params: requestIdParam, body: updateRequestSchema }),
  requestController.updateRequest
);

router.post(
  '/:requestId/verify',
  authenticate,
  requireRole('admin'),
  validate({ params: requestIdParam, body: verifyRequestSchema }),
  requestController.verifyRequest
);

router.patch(
  '/:requestId/status',
  authenticate,
  requireRole('hospital', 'admin'),
  validate({ params: requestIdParam, body: updateRequestStatusSchema }),
  requestController.updateRequestStatus
);

router.post(
  '/:requestId/match-donors',
  authenticate,
  requireVerifiedOrganization,
  validate({ params: requestIdParam, body: matchDonorsSchema }),
  requestController.matchDonors
);

router.post(
  '/:requestId/auto-match',
  authenticate,
  requireVerifiedOrganization,
  validate({ params: requestIdParam }),
  requestController.autoMatchDonors
);

router.get(
  '/:requestId/matches',
  authenticate,
  requireRole('hospital', 'admin'),
  validate({ params: requestIdParam }),
  requestController.listMatches
);

router.post(
  '/:requestId/matches/:matchId/complete',
  authenticate,
  requireVerifiedOrganization,
  validate({
    params: z.object({ requestId: z.string().uuid(), matchId: z.string().uuid() }),
    body: z.object({
      unitsDonated: z.coerce.number().int().min(1).max(4).default(1),
      screeningPassedNote: z.string().max(500).optional(),
    }),
  }),
  requestController.completeMatchDonation
);

router.post(
  '/:requestId/respond',
  authenticate,
  requireRole('donor'),
  sensitiveActionLimiter,
  validate({
    params: requestIdParam,
    body: z.object({
      donorMessage: z.string().max(500).optional(),
      shareContactWithRequester: z.boolean().default(true),
    }),
  }),
  requestController.respondToRequest
);

export default router;

import { Router } from 'express';
import { z } from 'zod';
import * as inventoryController from '../controllers/inventory.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireVerifiedOrganization } from '../middleware/rbac.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  createUnitSchema,
  inventoryQuerySchema,
  issueUnitSchema,
  reconcileUnitSchema,
  reserveUnitSchema,
  updateUnitSchema,
} from '../validators/inventory.validator.js';

const router = Router();
const unitIdParam = z.object({ unitId: z.string().uuid() });

router.use(authenticate, requireVerifiedOrganization);

router.get('/', validate({ query: inventoryQuerySchema }), inventoryController.listInventory);
router.get('/movements', inventoryController.listMovements);
router.post('/scan-expiry', inventoryController.scanExpiry);
router.post('/', validate({ body: createUnitSchema }), inventoryController.addUnit);
router.patch('/:unitId', validate({ params: unitIdParam, body: updateUnitSchema }), inventoryController.updateUnit);
router.post('/:unitId/reserve', validate({ params: unitIdParam, body: reserveUnitSchema }), inventoryController.reserveUnit);
router.post('/:unitId/issue', validate({ params: unitIdParam, body: issueUnitSchema }), inventoryController.issueUnit);
router.post('/:unitId/reconcile', validate({ params: unitIdParam, body: reconcileUnitSchema }), inventoryController.reconcileUnit);

export default router;

import { Router } from 'express';
import authRoutes from './auth.routes.js';
import donorRoutes from './donor.routes.js';
import inventoryRoutes from './inventory.routes.js';
import {
  adminRouter,
  notificationRouter,
  organizationRouter,
  publicRouter,
} from './platform.routes.js';
import requestRoutes from './request.routes.js';

const router = Router();

router.use('/public', publicRouter);
router.use('/auth', authRoutes);
router.use('/donors', donorRoutes);
router.use('/requests', requestRoutes);
router.use('/inventory', inventoryRoutes);
router.use('/organizations', organizationRouter);
router.use('/notifications', notificationRouter);
router.use('/admin', adminRouter);

export default router;

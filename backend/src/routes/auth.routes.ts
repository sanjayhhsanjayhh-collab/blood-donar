import { Router } from 'express';
import * as authController from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { authLimiter } from '../middleware/rateLimit.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  bootstrapSchema,
  loginSchema,
  registerSchema,
  setupAdminSchema,
  updateProfileSchema,
} from '../validators/auth.validator.js';

const router = Router();

router.get('/setup-status', authController.setupStatus);
router.post('/setup-admin', authLimiter, validate({ body: setupAdminSchema }), authController.setupAdmin);
router.post('/register', authLimiter, validate({ body: registerSchema }), authController.register);
router.post('/login', authLimiter, validate({ body: loginSchema }), authController.login);
router.post(
  '/bootstrap',
  authLimiter,
  validate({ body: bootstrapSchema }),
  authController.bootstrapProfile
);
router.get('/me', authenticate, authController.getMe);
router.patch('/me', authenticate, validate({ body: updateProfileSchema }), authController.updateMe);
router.delete('/me', authenticate, authController.deleteMe);

export default router;

import express from 'express';
import * as consentController from './consent.controller.js';
import { authenticateToken } from '../../middlewares/auth.js';
import { enforceTenant } from '../../middlewares/tenant.js';
import { validateRequest } from '../../middlewares/validateRequest.js';
import {
  consentGrantSchema,
  consentWithdrawSchema,
  deletionRequestSchema
} from '@smart-invitation/shared';

const router = express.Router();

// Public endpoint returning current policy versions & canonical consent copy
router.get('/versions', consentController.getVersions);

// Authenticated endpoints (intentionally NOT gated by requireActiveSubscription or requireContactConsent)
router.use(authenticateToken);
router.use(enforceTenant);

router.get('/', consentController.getMyConsents);
router.post('/grant', validateRequest(consentGrantSchema), consentController.grantConsent);
router.post('/withdraw', validateRequest(consentWithdrawSchema), consentController.withdrawConsent);
router.post('/host-declaration', consentController.confirmHostDeclaration);
router.post('/deletion-request', validateRequest(deletionRequestSchema), consentController.submitDeletionRequest);

export default router;

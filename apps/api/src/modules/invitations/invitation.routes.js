import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  invitationCreateSchema,
  invitationUpdateSchema,
  rsvpSubmitSchema
} from '@smart-invitation/shared';
import { authenticateToken } from '../../middlewares/auth.js';
import { enforceTenant } from '../../middlewares/tenant.js';
import { requireActiveSubscription } from '../../middlewares/subscriptionLimits.js';
import { requireContactConsent } from '../../middlewares/consent.js';
import { validateRequest } from '../../middlewares/validateRequest.js';
import * as invitationController from './invitation.controller.js';

const router = Router();

// Rate limiter for public RSVP submissions (prevents brute-force or spam submissions)
const publicRsvpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many RSVP requests. Please try again shortly.'
  }
});

// PUBLIC INVITATION ROUTES - Unauthenticated access for invitees
router.get('/public/:token', invitationController.getPublicInvitation);
router.post(
  '/public/:token/rsvp',
  publicRsvpLimiter,
  validateRequest(rsvpSubmitSchema),
  invitationController.submitPublicRsvp
);

// PROTECTED HOST INVITATION ROUTES - Require authentication & tenant context
router.use(authenticateToken);
router.use(enforceTenant);

// Read operations (retained in read-only mode for existing data)
router.get('/', invitationController.listInvitations);
router.get('/:id', invitationController.getInvitation);

// Write operations (require active paid subscription; creating/sending invitations to guests also requires contact consent)
router.post('/', requireContactConsent, requireActiveSubscription, validateRequest(invitationCreateSchema), invitationController.createInvitations);
router.put('/:id', requireActiveSubscription, validateRequest(invitationUpdateSchema), invitationController.updateInvitation);
router.post('/:id/mark-sent', requireContactConsent, requireActiveSubscription, invitationController.markInvitationSent);
router.delete('/:id', requireActiveSubscription, invitationController.deleteInvitation);

export default router;

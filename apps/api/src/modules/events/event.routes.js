import { Router } from 'express';
import {
  eventCreateSchema,
  eventUpdateSchema,
  eventAddExistingGuestsSchema,
  eventAddNewGuestSchema
} from '@smart-invitation/shared';
import { authenticateToken } from '../../middlewares/auth.js';
import { enforceTenant } from '../../middlewares/tenant.js';
import { requireActiveSubscription } from '../../middlewares/subscriptionLimits.js';
import { validateRequest } from '../../middlewares/validateRequest.js';
import * as eventController from './event.controller.js';

const router = Router();

// All event operations require authentication & tenant resolution
router.use(authenticateToken);
router.use(enforceTenant);

// Aggregate RSVP summaries (Phase 5 - read-only safe)
// Defined before /:id routes so 'rsvp-summary' is not matched as an :id parameter
router.get('/rsvp-summary/overview', eventController.getOverallRsvpSummary);
router.get('/:id/rsvp-summary', eventController.getEventRsvpSummary);

// Event CRUD (read allowed in read-only mode; mutations require active paid subscription)
router.get('/', eventController.listEvents);
router.get('/:id', eventController.getEvent);
router.post('/', requireActiveSubscription, validateRequest(eventCreateSchema), eventController.createEvent);
router.put('/:id', requireActiveSubscription, validateRequest(eventUpdateSchema), eventController.updateEvent);
router.delete('/:id', requireActiveSubscription, eventController.deleteEvent);

// Event-wise Guest Management
router.get('/:id/guests', eventController.listEventGuests);
router.post('/:id/guests', requireActiveSubscription, validateRequest(eventAddExistingGuestsSchema), eventController.addExistingGuests);
router.post('/:id/guests/new', requireActiveSubscription, validateRequest(eventAddNewGuestSchema), eventController.addNewGuest);
router.delete('/:id/guests/:eventGuestId', requireActiveSubscription, eventController.removeEventGuest);

export default router;

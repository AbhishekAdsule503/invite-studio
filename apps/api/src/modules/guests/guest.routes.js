import { Router } from 'express';
import multer from 'multer';
import {
  guestCreateSchema,
  guestUpdateSchema,
  guestBulkDeleteSchema,
  guestImportConfirmSchema
} from '@smart-invitation/shared';
import { authenticateToken } from '../../middlewares/auth.js';
import { enforceTenant } from '../../middlewares/tenant.js';
import { requireActiveSubscription } from '../../middlewares/subscriptionLimits.js';
import { requireContactConsent } from '../../middlewares/consent.js';
import { validateRequest } from '../../middlewares/validateRequest.js';
import * as guestController from './guest.controller.js';

const router = Router();

// Configure multer for memory storage Excel uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
  fileFilter: (_req, file, cb) => {
    if (
      file.mimetype === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
      file.originalname.toLowerCase().endsWith('.xlsx')
    ) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file format. Please upload a valid Microsoft Excel (.xlsx) file.'));
    }
  }
});

// All guest operations require authentication & tenant resolution
router.use(authenticateToken);
router.use(enforceTenant);

// Excel template (blank sample schema) & contact export
router.get('/template', requireActiveSubscription, guestController.downloadTemplate);
router.get('/export', requireContactConsent, requireActiveSubscription, guestController.exportGuests);

// Excel import preview & confirm (requireContactConsent runs BEFORE upload.single('file') so files are not processed without consent)
router.post('/import/preview', requireContactConsent, requireActiveSubscription, upload.single('file'), guestController.previewImport);
router.post('/import/confirm', requireContactConsent, requireActiveSubscription, validateRequest(guestImportConfirmSchema), guestController.confirmImport);

// Bulk actions
router.post('/bulk-delete', requireContactConsent, requireActiveSubscription, validateRequest(guestBulkDeleteSchema), guestController.bulkDeleteGuests);

// Read operations (require explicit contact consent)
router.get('/', requireContactConsent, guestController.listGuests);
router.get('/:id', requireContactConsent, guestController.getGuest);

// Write operations (require explicit contact consent + active paid subscription & quota checks)
router.post('/', requireContactConsent, requireActiveSubscription, validateRequest(guestCreateSchema), guestController.createGuest);
router.put('/:id', requireContactConsent, requireActiveSubscription, validateRequest(guestUpdateSchema), guestController.updateGuest);
router.delete('/:id', requireContactConsent, requireActiveSubscription, guestController.deleteGuest);

export default router;

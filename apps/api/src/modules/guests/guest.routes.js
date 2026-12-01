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

// Excel template & export
router.get('/template', requireActiveSubscription, guestController.downloadTemplate);
router.get('/export', requireActiveSubscription, guestController.exportGuests);

// Excel import preview & confirm
router.post('/import/preview', requireActiveSubscription, upload.single('file'), guestController.previewImport);
router.post('/import/confirm', requireActiveSubscription, validateRequest(guestImportConfirmSchema), guestController.confirmImport);

// Bulk actions
router.post('/bulk-delete', requireActiveSubscription, validateRequest(guestBulkDeleteSchema), guestController.bulkDeleteGuests);

// Read operations (retained in read-only mode for existing Free/expired accounts)
router.get('/', guestController.listGuests);
router.get('/:id', guestController.getGuest);

// Write operations (require active paid subscription & quota checks)
router.post('/', requireActiveSubscription, validateRequest(guestCreateSchema), guestController.createGuest);
router.put('/:id', requireActiveSubscription, validateRequest(guestUpdateSchema), guestController.updateGuest);
router.delete('/:id', requireActiveSubscription, guestController.deleteGuest);

export default router;

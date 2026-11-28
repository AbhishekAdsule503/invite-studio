import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  sendOtpSchema,
  verifyOtpSchema,
  sendEmailOtpSchema,
  verifyEmailOtpSchema,
  completeProfileSchema
} from '@smart-invitation/shared';
import { validateRequest } from '../../middlewares/validateRequest.js';
import { authenticateToken } from '../../middlewares/auth.js';
import * as authController from './auth.controller.js';

const router = Router();

// Strict rate limiting on OTP request endpoints to prevent SMS/Email abuse
const otpSendLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many OTP requests. Please wait a few minutes before trying again.'
  }
});

const otpVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many verification attempts. Please try again later.'
  }
});

// Mobile Auth Routes (Temporarily disabled pending Indian DLT / SMS gateway onboarding)
// Responds with HTTP 410 Gone to cleanly inform clients that Email OTP is now the only active auth method.
router.post('/send-otp', authController.sendOtp);
router.post('/verify-otp', authController.verifyOtp);
router.post('/send-mobile-otp', authController.sendOtp);
router.post('/verify-mobile-otp', authController.verifyOtp);

// Email Auth Routes (Brevo SMTP - Primary & Only Active Authentication Flow)
router.post('/send-email-otp', otpSendLimiter, validateRequest(sendEmailOtpSchema), authController.sendEmailOtp);
router.post('/verify-email-otp', otpVerifyLimiter, validateRequest(verifyEmailOtpSchema), authController.verifyEmailOtp);

// Common Auth Management
router.post('/complete-profile', authenticateToken, validateRequest(completeProfileSchema), authController.completeProfile);
router.post('/refresh', authController.refreshToken);
router.get('/me', authenticateToken, authController.getCurrentUser);
router.post('/logout', authenticateToken, authController.logout);

export default router;

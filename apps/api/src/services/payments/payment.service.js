import prisma from '../../database/prisma.js';
import razorpayProvider from './razorpayProvider.js';

export class PaymentService {
  constructor(provider = razorpayProvider) {
    this.provider = provider;
  }

  /**
   * Creates a payment order for a yearly or monthly plan
   */
  async createSubscriptionOrder(userId, planId, billingCycle = 'YEARLY') {
    const plan = await prisma.subscriptionPlan.findUnique({
      where: { id: planId }
    });

    if (
      !plan ||
      !plan.isActive ||
      plan.isLegacy ||
      !['PERSONAL', 'FAMILY', 'FAMILY_PLUS'].includes(plan.code)
    ) {
      const err = new Error('Requested subscription plan does not exist or is inactive.');
      err.statusCode = 404;
      throw err;
    }

    if (plan.code === 'TRIAL' || plan.code === 'FREE' || (plan.priceYearly <= 0 && (!plan.priceMonthly || plan.priceMonthly <= 0))) {
      const err = new Error('Free or trial plans do not require payment processing.');
      err.statusCode = 400;
      throw err;
    }

    const cycle = billingCycle?.toUpperCase() === 'MONTHLY' ? 'MONTHLY' : 'YEARLY';

    if (cycle === 'MONTHLY' && !plan.hasMonthlyBilling) {
      const err = new Error(`Monthly billing is not available for ${plan.name}.`);
      err.statusCode = 400;
      throw err;
    }

    if (cycle === 'YEARLY' && !plan.hasYearlyBilling) {
      const err = new Error(`Yearly billing is not available for ${plan.name}.`);
      err.statusCode = 400;
      throw err;
    }

    const amount = cycle === 'MONTHLY' ? plan.priceMonthly : plan.priceYearly;
    const configuredRazorpayPlanId = cycle === 'MONTHLY' ? plan.razorpayMonthlyPlanId : plan.razorpayYearlyPlanId;

    if (amount <= 0) {
      const err = new Error('Free or trial plans do not require payment processing.');
      err.statusCode = 400;
      throw err;
    }

    // Verify user exists and is active
    const user = await prisma.user.findUnique({
      where: { id: userId }
    });

    if (!user || !user.isActive) {
      const err = new Error('User account is invalid or deactivated.');
      err.statusCode = 403;
      throw err;
    }

    // Create order via provider abstraction
    const receipt = `rcpt_${userId.slice(0, 8)}_${Date.now()}`;
    const orderData = await this.provider.createOrder({
      amount,
      currency: plan.currency || 'INR',
      receipt,
      notes: {
        userId,
        planId: plan.id,
        planCode: plan.code,
        billingCycle: cycle,
        razorpayPlanId: configuredRazorpayPlanId || '',
        userMobile: user.mobile
      }
    });

    // Store pending transaction record
    const transaction = await prisma.paymentTransaction.create({
      data: {
        userId,
        planId: plan.id,
        amount,
        currency: plan.currency || 'INR',
        orderId: orderData.orderId,
        status: 'PENDING',
        paymentProvider: 'RAZORPAY',
        billingCycle: cycle,
        metadata: JSON.stringify({
          planName: plan.name,
          planCode: plan.code,
          billingCycle: cycle,
          razorpayPlanId: configuredRazorpayPlanId || null,
          isSandbox: orderData.isSandbox || false,
          receipt
        })
      }
    });

    return {
      orderId: orderData.orderId,
      amount,
      currency: plan.currency || 'INR',
      keyId: orderData.keyId,
      transactionId: transaction.id,
      billingCycle: cycle,
      razorpayPlanId: configuredRazorpayPlanId || null,
      plan: {
        id: plan.id,
        name: plan.name,
        code: plan.code,
        priceYearly: plan.priceYearly,
        priceMonthly: plan.priceMonthly,
        currency: plan.currency
      },
      isSandbox: Boolean(orderData.isSandbox)
    };
  }

  /**
   * Verifies client payment signature and activates subscription idempotently
   */
  async verifyAndActivateSubscription({ userId, orderId, paymentId, signature }) {
    if (!orderId || !paymentId || !signature) {
      const err = new Error('Missing required payment verification parameters (orderId, paymentId, signature).');
      err.statusCode = 400;
      throw err;
    }

    // Retrieve pending or existing transaction
    const transaction = await prisma.paymentTransaction.findUnique({
      where: { orderId },
      include: { plan: true, user: true }
    });

    if (!transaction) {
      const err = new Error('Payment order record not found. Please initiate checkout again.');
      err.statusCode = 404;
      throw err;
    }

    if (transaction.userId !== userId) {
      const err = new Error('Unauthorized transaction ownership verification.');
      err.statusCode = 403;
      throw err;
    }

    // Reject refunded transactions
    if (transaction.status === 'REFUNDED') {
      const err = new Error('Refunded payment transactions cannot activate a subscription.');
      err.statusCode = 400;
      throw err;
    }

    // Idempotency check: If already SUCCESS, return existing activation
    if (transaction.status === 'SUCCESS') {
      const existingSub = await prisma.userSubscription.findUnique({
        where: { userId },
        include: { plan: true }
      });
      return {
        success: true,
        alreadyProcessed: true,
        transaction,
        subscription: existingSub
      };
    }

    // Cryptographic signature verification
    const isValidSignature = await this.provider.verifyPaymentSignature({
      orderId,
      paymentId,
      signature
    });

    if (!isValidSignature) {
      // Mark transaction failed
      await prisma.paymentTransaction.update({
        where: { id: transaction.id },
        data: {
          status: 'FAILED',
          paymentId,
          signature,
          metadata: JSON.stringify({
            ...JSON.parse(transaction.metadata || '{}'),
            failureReason: 'Invalid cryptographic payment signature'
          })
        }
      });

      const err = new Error('Payment verification failed: Invalid payment signature.');
      err.statusCode = 400;
      throw err;
    }

    // Update transaction to SUCCESS
    const updatedTransaction = await prisma.paymentTransaction.update({
      where: { id: transaction.id },
      data: {
        status: 'SUCCESS',
        paymentId,
        signature
      }
    });

    // Activate subscription based on billingCycle
    const cycle = transaction.billingCycle || 'YEARLY';
    const durationDays = cycle === 'MONTHLY' ? 30 : 365;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);
    const periodEndsAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const subscription = await prisma.userSubscription.upsert({
      where: { userId },
      create: {
        userId,
        planId: transaction.planId,
        status: 'ACTIVE',
        billingCycle: cycle,
        startsAt: now,
        expiresAt,
        currentPeriodStartsAt: now,
        currentPeriodEndsAt: periodEndsAt,
        monthlyAutomatedWhatsAppCount: 0,
        gracePeriodEndsAt: null,
        paymentProvider: 'RAZORPAY',
        paymentId
      },
      update: {
        planId: transaction.planId,
        status: 'ACTIVE',
        billingCycle: cycle,
        startsAt: now,
        expiresAt,
        currentPeriodStartsAt: now,
        currentPeriodEndsAt: periodEndsAt,
        monthlyAutomatedWhatsAppCount: 0,
        gracePeriodEndsAt: null,
        cancelledAt: null,
        paymentProvider: 'RAZORPAY',
        paymentId
      },
      include: { plan: true }
    });

    // Maintain subscription history
    await prisma.subscriptionHistory.create({
      data: {
        userId,
        planId: transaction.planId,
        status: 'ACTIVE',
        startsAt: now,
        expiresAt,
        reason: 'RAZORPAY_PAYMENT',
        notes: `Verified ${cycle.toLowerCase()} payment for ${transaction.plan.name} (₹${(transaction.amount / 100).toFixed(2)})`,
        performedBy: 'USER'
      }
    });

    // Record in AuditLog
    await prisma.auditLog.create({
      data: {
        actorId: userId,
        action: 'PAYMENT_VERIFIED_SUBSCRIPTION_ACTIVATED',
        resourceType: 'UserSubscription',
        resourceId: subscription.id,
        metadata: JSON.stringify({
          orderId,
          paymentId,
          planCode: transaction.plan.code,
          amount: transaction.amount
        })
      }
    });

    return {
      success: true,
      alreadyProcessed: false,
      transaction: updatedTransaction,
      subscription
    };
  }

  /**
   * Idempotent webhook handler for Razorpay asynchronous event notifications
   */
  async processWebhook(rawBody, signature) {
    const isValid = await this.provider.verifyWebhookSignature({
      rawBody,
      signature
    });

    if (!isValid) {
      const err = new Error('Invalid webhook signature.');
      err.statusCode = 400;
      throw err;
    }

    const payload = JSON.parse(rawBody.toString('utf8'));
    const eventId = payload.event_id || payload.id;
    const eventType = payload.event;

    // Idempotency: Check if webhook event was already processed
    if (eventId) {
      const existingTx = await prisma.paymentTransaction.findUnique({
        where: { webhookEventId: eventId }
      });
      if (existingTx) {
        return { received: true, alreadyProcessed: true };
      }

      const existingAudit = await prisma.auditLog.findFirst({
        where: {
          action: 'RAZORPAY_WEBHOOK_PROCESSED',
          resourceId: eventId
        }
      });
      if (existingAudit) {
        return { received: true, alreadyProcessed: true };
      }
    }

    if (eventType === 'order.paid' || eventType === 'payment.captured') {
      const paymentEntity = payload.payload?.payment?.entity;
      const orderEntity = payload.payload?.order?.entity;
      const orderId = paymentEntity?.order_id || orderEntity?.id;
      const paymentId = paymentEntity?.id || null;

      // Reject non-captured/non-paid statuses if explicitly included
      if (
        (paymentEntity?.status && !['captured', 'paid'].includes(paymentEntity.status)) ||
        (orderEntity?.status && orderEntity.status !== 'paid')
      ) {
        return { received: true, event: eventType, ignored: true, reason: 'Payment not captured/paid' };
      }

      if (orderId) {
        const transaction = await prisma.paymentTransaction.findUnique({
          where: { orderId },
          include: { plan: true }
        });

        if (transaction) {
          // Verify paid amount & currency match stored order transaction
          const paidAmount = paymentEntity?.amount ?? orderEntity?.amount_paid ?? orderEntity?.amount;
          const paidCurrency = paymentEntity?.currency ?? orderEntity?.currency;
          if (paidAmount !== undefined && paidAmount < transaction.amount) {
            const err = new Error('Webhook payment amount mismatch.');
            err.statusCode = 400;
            throw err;
          }
          if (paidCurrency && paidCurrency !== transaction.currency) {
            const err = new Error('Webhook payment currency mismatch.');
            err.statusCode = 400;
            throw err;
          }

          if (transaction.status === 'SUCCESS') {
            // Already verified via client or previous webhook; store webhookEventId for deduplication
            if (eventId && !transaction.webhookEventId) {
              await prisma.paymentTransaction.update({
                where: { id: transaction.id },
                data: { webhookEventId: eventId }
              });
            }
            return { received: true, alreadyProcessed: true };
          }

          const cycle = transaction.billingCycle || 'YEARLY';
          const durationDays = cycle === 'MONTHLY' ? 30 : 365;
          const now = new Date();
          const expiresAt = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);
          const periodEndsAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

          await prisma.paymentTransaction.update({
            where: { id: transaction.id },
            data: {
              status: 'SUCCESS',
              paymentId: paymentId || transaction.paymentId,
              webhookEventId: eventId
            }
          });

          await prisma.userSubscription.upsert({
            where: { userId: transaction.userId },
            create: {
              userId: transaction.userId,
              planId: transaction.planId,
              status: 'ACTIVE',
              billingCycle: cycle,
              startsAt: now,
              expiresAt,
              currentPeriodStartsAt: now,
              currentPeriodEndsAt: periodEndsAt,
              monthlyAutomatedWhatsAppCount: 0,
              gracePeriodEndsAt: null,
              paymentProvider: 'RAZORPAY',
              paymentId
            },
            update: {
              planId: transaction.planId,
              status: 'ACTIVE',
              billingCycle: cycle,
              startsAt: now,
              expiresAt,
              currentPeriodStartsAt: now,
              currentPeriodEndsAt: periodEndsAt,
              monthlyAutomatedWhatsAppCount: 0,
              gracePeriodEndsAt: null,
              cancelledAt: null,
              paymentProvider: 'RAZORPAY',
              paymentId
            }
          });

          await prisma.subscriptionHistory.create({
            data: {
              userId: transaction.userId,
              planId: transaction.planId,
              status: 'ACTIVE',
              startsAt: now,
              expiresAt,
              reason: 'WEBHOOK_PAYMENT_CAPTURED',
              notes: `Webhook confirmed ${cycle.toLowerCase()} payment for order ${orderId}`,
              performedBy: 'SYSTEM'
            }
          });
        }
      }
    } else if (eventType === 'payment.authorized') {
      // Authorized but NOT captured: keep transaction PENDING and do NOT activate subscription
      return { received: true, event: eventType, activated: false, status: 'PENDING' };
    } else if (eventType === 'payment.failed') {
      const entity = payload.payload?.payment?.entity;
      const orderId = entity?.order_id;
      const paymentId = entity?.id;
      const errorDescription = entity?.error_description || entity?.error_reason || 'Payment failed';

      if (orderId) {
        const transaction = await prisma.paymentTransaction.findUnique({
          where: { orderId }
        });

        // Only mark FAILED if currently PENDING - do not overwrite SUCCESS
        if (transaction && transaction.status === 'PENDING') {
          let metadata = {};
          try {
            metadata = JSON.parse(transaction.metadata || '{}');
          } catch {
            metadata = {};
          }

          await prisma.paymentTransaction.update({
            where: { id: transaction.id },
            data: {
              status: 'FAILED',
              paymentId: paymentId || transaction.paymentId,
              webhookEventId: eventId,
              metadata: JSON.stringify({
                ...metadata,
                failureReason: errorDescription,
                failedAt: new Date().toISOString()
              })
            }
          });
        }
      }
    } else if (eventType === 'payment.refunded' || eventType === 'refund.processed') {
      const paymentEntity = payload.payload?.payment?.entity;
      const refundEntity = payload.payload?.refund?.entity;
      const paymentId = paymentEntity?.id || refundEntity?.payment_id;
      const orderId = paymentEntity?.order_id;

      const transaction = await prisma.paymentTransaction.findFirst({
        where: {
          OR: [
            ...(paymentId ? [{ paymentId }] : []),
            ...(orderId ? [{ orderId }] : [])
          ]
        }
      });

      if (transaction) {
        await prisma.paymentTransaction.update({
          where: { id: transaction.id },
          data: { status: 'REFUNDED', webhookEventId: eventId }
        });

        const activeSub = await prisma.userSubscription.findUnique({
          where: { userId: transaction.userId }
        });
        if (activeSub && (!paymentId || activeSub.paymentId === paymentId)) {
          const now = new Date();
          await prisma.userSubscription.update({
            where: { id: activeSub.id },
            data: { status: 'EXPIRED', expiresAt: now }
          });
          await prisma.subscriptionHistory.create({
            data: {
              userId: transaction.userId,
              planId: activeSub.planId,
              status: 'EXPIRED',
              startsAt: activeSub.startsAt,
              expiresAt: now,
              reason: 'WEBHOOK_REFUND_PROCESSED',
              notes: `Subscription deactivated due to payment refund (${paymentId || orderId})`,
              performedBy: 'SYSTEM'
            }
          });
        }
      }
    } else if (
      eventType === 'subscription.pending' ||
      eventType === 'subscription.halted' ||
      eventType === 'subscription.cancelled' ||
      eventType === 'subscription.completed' ||
      eventType === 'subscription.expired' ||
      eventType === 'subscription.activated' ||
      eventType === 'subscription.charged'
    ) {
      const subEntity = payload.payload?.subscription?.entity;
      const rzpSubId = subEntity?.id;
      const notesUserId = subEntity?.notes?.userId;

      if (rzpSubId || notesUserId) {
        const userSub = await prisma.userSubscription.findFirst({
          where: rzpSubId ? { razorpaySubscriptionId: rzpSubId } : { userId: notesUserId }
        });

        if (userSub) {
          const now = new Date();
          if (eventType === 'subscription.halted' || eventType === 'subscription.completed' || eventType === 'subscription.expired') {
            await prisma.userSubscription.update({
              where: { id: userSub.id },
              data: { status: 'EXPIRED', autoRenew: false }
            });
          } else if (eventType === 'subscription.pending') {
            // Pending renewal/charge must not extend access beyond entitled period
            if (new Date(userSub.expiresAt).getTime() <= now.getTime()) {
              await prisma.userSubscription.update({
                where: { id: userSub.id },
                data: { status: 'EXPIRED' }
              });
            }
          } else if (eventType === 'subscription.cancelled') {
            const periodEnd = subEntity?.current_end ? new Date(subEntity.current_end * 1000) : userSub.expiresAt;
            await prisma.userSubscription.update({
              where: { id: userSub.id },
              data: {
                status: 'CANCELLED',
                cancelledAt: now,
                autoRenew: false,
                expiresAt: periodEnd
              }
            });
          } else if (eventType === 'subscription.activated' || eventType === 'subscription.charged') {
            if (subEntity?.status === 'active') {
              const resolvedCycle =
                subEntity?.notes?.billingCycle?.toUpperCase() === 'YEARLY' || userSub.billingCycle === 'YEARLY'
                  ? 'YEARLY'
                  : 'MONTHLY';
              const fallbackDays = resolvedCycle === 'YEARLY' ? 365 : 30;
              const periodStart = subEntity?.current_start ? new Date(subEntity.current_start * 1000) : now;
              const expiresAt = subEntity?.current_end
                ? new Date(subEntity.current_end * 1000)
                : new Date(now.getTime() + fallbackDays * 24 * 60 * 60 * 1000);
              // Campaign quotas ALWAYS reset monthly (30 days), even for Annual subscribers
              const monthlyEnd = new Date(
                Math.min(expiresAt.getTime(), periodStart.getTime() + 30 * 24 * 60 * 60 * 1000)
              );

              await prisma.userSubscription.update({
                where: { id: userSub.id },
                data: {
                  status: 'ACTIVE',
                  billingCycle: resolvedCycle,
                  startsAt: periodStart,
                  expiresAt,
                  currentPeriodStartsAt: periodStart,
                  currentPeriodEndsAt: monthlyEnd,
                  monthlyAutomatedWhatsAppCount: 0,
                  cancelledAt: null
                }
              });

              await prisma.subscriptionHistory.create({
                data: {
                  userId: userSub.userId,
                  planId: userSub.planId,
                  status: 'ACTIVE',
                  startsAt: periodStart,
                  expiresAt,
                  reason: eventType === 'subscription.charged' ? 'RENEWAL' : 'RAZORPAY_PAYMENT',
                  notes: `Razorpay ${eventType} verified (${resolvedCycle})`,
                  performedBy: 'SYSTEM'
                }
              });
            }
          }
        }
      }
    }

    if (eventId) {
      await prisma.auditLog.create({
        data: {
          action: 'RAZORPAY_WEBHOOK_PROCESSED',
          resourceType: 'WebhookEvent',
          resourceId: eventId,
          metadata: JSON.stringify({ eventType })
        }
      });
    }

    return { received: true, event: eventType };
  }

  /**
   * Records a user-initiated payment failure or modal dismissal safely
   */
  async recordPaymentFailure(userId, { orderId, paymentId, reason, description }) {
    if (!orderId) {
      const err = new Error('Order ID is required to record payment failure.');
      err.statusCode = 400;
      throw err;
    }

    const transaction = await prisma.paymentTransaction.findUnique({
      where: { orderId }
    });

    if (!transaction) {
      const err = new Error('Payment order record not found.');
      err.statusCode = 404;
      throw err;
    }

    if (transaction.userId !== userId) {
      const err = new Error('Unauthorized transaction ownership verification.');
      err.statusCode = 403;
      throw err;
    }

    // If transaction is already SUCCESS, idempotently retain SUCCESS
    if (transaction.status === 'SUCCESS') {
      return { success: true, status: 'SUCCESS', message: 'Transaction already succeeded.' };
    }

    let meta = {};
    try {
      meta = JSON.parse(transaction.metadata || '{}');
    } catch {
      meta = {};
    }

    const updated = await prisma.paymentTransaction.update({
      where: { id: transaction.id },
      data: {
        status: 'FAILED',
        paymentId: paymentId || transaction.paymentId,
        metadata: JSON.stringify({
          ...meta,
          failureReason: description || reason || 'Payment cancelled or failed in checkout',
          failedAt: new Date().toISOString()
        })
      }
    });

    return {
      success: true,
      status: 'FAILED',
      transaction: updated
    };
  }

  /**
   * Retrieves verified payment transactions for a specific user
   */
  async getUserPaymentHistory(userId) {
    return prisma.paymentTransaction.findMany({
      where: { userId },
      include: {
        plan: {
          select: {
            id: true,
            name: true,
            code: true,
            priceYearly: true,
            currency: true
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });
  }

  /**
   * Retrieves all payment transactions for admin review (omits raw signatures)
   */
  async getAllPaymentsAdmin({ page = 1, limit = 20, status, search = '', planCode, billingCycle } = {}) {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;
    const cleanSearch = typeof search === 'string' ? search.trim() : '';

    const where = {
      ...(status ? { status } : {}),
      ...(planCode ? { plan: { code: planCode.toUpperCase() } } : {}),
      ...(billingCycle ? { billingCycle: billingCycle.toUpperCase() } : {}),
      ...(cleanSearch
        ? {
            OR: [
              { orderId: { contains: cleanSearch, mode: 'insensitive' } },
              { paymentId: { contains: cleanSearch, mode: 'insensitive' } },
              {
                user: {
                  OR: [
                    { name: { contains: cleanSearch, mode: 'insensitive' } },
                    { email: { contains: cleanSearch, mode: 'insensitive' } },
                    { mobile: { contains: cleanSearch } }
                  ]
                }
              }
            ]
          }
        : {})
    };

    const [total, payments] = await Promise.all([
      prisma.paymentTransaction.count({ where }),
      prisma.paymentTransaction.findMany({
        where,
        skip,
        take: limitNum,
        select: {
          id: true,
          userId: true,
          planId: true,
          amount: true,
          currency: true,
          orderId: true,
          paymentId: true,
          status: true,
          paymentProvider: true,
          billingCycle: true,
          createdAt: true,
          updatedAt: true,
          plan: {
            select: {
              id: true,
              name: true,
              code: true,
              priceMonthly: true,
              priceYearly: true,
              currency: true
            }
          },
          user: {
            select: {
              id: true,
              mobile: true,
              name: true,
              email: true
            }
          }
        },
        orderBy: { createdAt: 'desc' }
      })
    ]);

    return {
      payments,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum) || 1
      }
    };
  }
}

export const paymentService = new PaymentService();
export default paymentService;

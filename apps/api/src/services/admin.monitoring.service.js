import prisma from '../database/prisma.js';
import subscriptionService from './subscription.service.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CUID_REGEX = /^c[a-z0-9]{15,}$/i;

export function isValidEntityId(id) {
  return typeof id === 'string' && (UUID_REGEX.test(id) || CUID_REGEX.test(id));
}

export function assertValidEntityId(id, label = 'ID') {
  if (!isValidEntityId(id)) {
    const err = new Error(`Invalid ${label} format.`);
    err.statusCode = 400;
    throw err;
  }
}

export function buildActivePaidSubscriptionWhere(now = new Date()) {
  return {
    status: 'ACTIVE',
    expiresAt: { gte: now },
    plan: {
      isActive: true,
      isLegacy: false,
      code: { notIn: ['FREE', 'TRIAL'] }
    }
  };
}

function sanitizeMetadata(raw) {
  if (!raw) return null;
  let parsed = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return raw.slice(0, 240);
    }
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return parsed;
  }
  const clean = {};
  for (const [k, v] of Object.entries(parsed)) {
    if (/secret|password|token|signature|otp|apiKey|keySecret|webhookSecret/i.test(k)) {
      continue;
    }
    clean[k] = v;
  }
  return clean;
}

function parsePagination(query = {}, defaultLimit = 20) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || defaultLimit));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

export class AdminMonitoringService {
  /**
   * Records read inspection of a host account in AuditLog without modifying user data.
   */
  async recordAdminInspection(adminId, userId, scope = 'OVERVIEW') {
    try {
      await prisma.auditLog.create({
        data: {
          actorId: adminId,
          action: 'ADMIN_USER_INSPECTED',
          resourceType: 'User',
          resourceId: userId,
          metadata: JSON.stringify({ scope, timestamp: new Date().toISOString() })
        }
      });
    } catch (err) {
      console.error('[AdminMonitoringService] Audit log error:', err.message);
    }
  }

  /**
   * Lists ALL registered users with filtering, sorting, last activity, and counts.
   */
  async listUsersDirectory(query = {}) {
    const {
      search = '',
      role,
      status,
      plan,
      subStatus,
      dateFrom,
      dateTo,
      sort = 'newest'
    } = query;
    const { page, limit, skip } = parsePagination(query, 20);
    const now = new Date();
    const cleanSearch = typeof search === 'string' ? search.trim() : '';

    const andConditions = [];

    if (cleanSearch) {
      andConditions.push({
        OR: [
          { id: { equals: cleanSearch } },
          { mobile: { contains: cleanSearch } },
          { name: { contains: cleanSearch, mode: 'insensitive' } },
          { email: { contains: cleanSearch, mode: 'insensitive' } }
        ]
      });
    }

    if (role && ['HOST', 'SUPER_ADMIN'].includes(role)) {
      andConditions.push({ role });
    }

    if (status !== undefined && status !== '') {
      andConditions.push({ isActive: status === 'true' || status === true });
    }

    if (plan) {
      if (plan === 'NONE') {
        andConditions.push({ subscription: { is: null } });
      } else if (isValidEntityId(plan)) {
        andConditions.push({ subscription: { is: { planId: plan } } });
      } else {
        andConditions.push({ subscription: { is: { plan: { code: plan.toUpperCase() } } } });
      }
    }

    if (subStatus) {
      if (subStatus === 'NONE') {
        andConditions.push({ subscription: { is: null } });
      } else if (subStatus === 'ACTIVE_VALID') {
        andConditions.push({ subscription: { is: buildActivePaidSubscriptionWhere(now) } });
      } else if (['ACTIVE', 'TRIAL', 'EXPIRED', 'CANCELLED'].includes(subStatus)) {
        andConditions.push({ subscription: { is: { status: subStatus } } });
      }
    }

    if (dateFrom || dateTo) {
      const createdAtFilter = {};
      if (dateFrom) {
        const d = new Date(dateFrom);
        if (!Number.isNaN(d.getTime())) createdAtFilter.gte = d;
      }
      if (dateTo) {
        const d = new Date(dateTo);
        if (!Number.isNaN(d.getTime())) {
          d.setHours(23, 59, 59, 999);
          createdAtFilter.lte = d;
        }
      }
      if (Object.keys(createdAtFilter).length > 0) {
        andConditions.push({ createdAt: createdAtFilter });
      }
    }

    const where = andConditions.length > 0 ? { AND: andConditions } : {};
    const orderBy = { createdAt: sort === 'oldest' ? 'asc' : 'desc' };

    const [total, users] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        select: {
          id: true,
          mobile: true,
          name: true,
          email: true,
          emailVerifiedAt: true,
          role: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
          _count: {
            select: {
              events: true,
              guests: true
            }
          },
          subscription: {
            select: {
              id: true,
              status: true,
              billingCycle: true,
              startsAt: true,
              expiresAt: true,
              autoRenew: true,
              plan: {
                select: {
                  id: true,
                  name: true,
                  code: true,
                  priceMonthly: true,
                  priceYearly: true,
                  isActive: true,
                  isLegacy: true
                }
              }
            }
          }
        }
      })
    ]);

    const userIds = users.map((u) => u.id);
    const lastAuditByUser =
      userIds.length > 0
        ? await prisma.auditLog.groupBy({
            by: ['actorId'],
            where: { actorId: { in: userIds } },
            _max: { createdAt: true }
          })
        : [];
    const lastAuditMap = new Map(
      lastAuditByUser.map((row) => [row.actorId, row._max?.createdAt || null])
    );

    const enrichedUsers = await Promise.all(
      users.map(async (u) => {
        const auditTs = lastAuditMap.get(u.id);
        const lastActivityAt =
          auditTs && new Date(auditTs) > new Date(u.updatedAt) ? auditTs : u.updatedAt;
        const evalState = u.subscription
          ? await subscriptionService.evaluateSubscriptionState(u.subscription)
          : null;
        return {
          ...u,
          lastActivityAt,
          isProfileComplete: Boolean(u.name && u.name.trim().length > 0),
          effectiveSubscriptionStatus: evalState ? evalState.effectiveStatus : 'NONE'
        };
      })
    );

    return {
      users: enrichedUsers,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1
      }
    };
  }

  /**
   * Lists subscriptions with strict valid-active filtering, plan/cycle/payment filters, and latest payment details.
   */
  async listSubscriptionsDirectory(query = {}) {
    const {
      search = '',
      status,
      planId,
      planCode,
      billingCycle,
      paymentStatus
    } = query;
    const { page, limit, skip } = parsePagination(query, 20);
    const now = new Date();
    const cleanSearch = typeof search === 'string' ? search.trim() : '';

    const andConditions = [];

    if (status === 'ACTIVE_VALID') {
      andConditions.push(buildActivePaidSubscriptionWhere(now));
    } else if (status && ['ACTIVE', 'TRIAL', 'EXPIRED', 'CANCELLED'].includes(status)) {
      andConditions.push({ status });
    }

    if (planId && isValidEntityId(planId)) {
      andConditions.push({ planId });
    } else if (planCode) {
      andConditions.push({ plan: { code: planCode.toUpperCase() } });
    }

    if (billingCycle && ['MONTHLY', 'YEARLY'].includes(billingCycle.toUpperCase())) {
      andConditions.push({ billingCycle: billingCycle.toUpperCase() });
    }

    if (cleanSearch) {
      andConditions.push({
        user: {
          OR: [
            { mobile: { contains: cleanSearch } },
            { name: { contains: cleanSearch, mode: 'insensitive' } },
            { email: { contains: cleanSearch, mode: 'insensitive' } }
          ]
        }
      });
    }

    if (paymentStatus && ['PENDING', 'SUCCESS', 'FAILED', 'REFUNDED'].includes(paymentStatus.toUpperCase())) {
      andConditions.push({
        user: {
          paymentTransactions: {
            some: { status: paymentStatus.toUpperCase() }
          }
        }
      });
    }

    const where = andConditions.length > 0 ? { AND: andConditions } : {};

    const [total, subscriptions] = await Promise.all([
      prisma.userSubscription.count({ where }),
      prisma.userSubscription.findMany({
        where,
        skip,
        take: limit,
        orderBy: { updatedAt: 'desc' },
        include: {
          plan: true,
          user: {
            select: {
              id: true,
              mobile: true,
              name: true,
              email: true,
              role: true,
              isActive: true,
              createdAt: true
            }
          }
        }
      })
    ]);

    const userIds = subscriptions.map((s) => s.userId);
    const txns =
      userIds.length > 0
        ? await prisma.paymentTransaction.findMany({
            where: { userId: { in: userIds } },
            orderBy: { createdAt: 'desc' },
            select: {
              id: true,
              userId: true,
              orderId: true,
              paymentId: true,
              amount: true,
              currency: true,
              status: true,
              paymentProvider: true,
              billingCycle: true,
              createdAt: true
            }
          })
        : [];

    const latestTxnByUser = new Map();
    const latestSuccessTxnByUser = new Map();
    for (const t of txns) {
      if (!latestTxnByUser.has(t.userId)) {
        latestTxnByUser.set(t.userId, t);
      }
      if (t.status === 'SUCCESS' && !latestSuccessTxnByUser.has(t.userId)) {
        latestSuccessTxnByUser.set(t.userId, t);
      }
    }

    const enriched = await Promise.all(
      subscriptions.map(async (s) => {
        const evalState = await subscriptionService.evaluateSubscriptionState(s);
        const latestSuccess = latestSuccessTxnByUser.get(s.userId) || null;
        const latestTxn = latestTxnByUser.get(s.userId) || null;
        const isCurrentlyValid = Boolean(
          s.status === 'ACTIVE' &&
            new Date(s.expiresAt) >= now &&
            s.plan?.isActive &&
            !s.plan?.isLegacy &&
            !['FREE', 'TRIAL'].includes(s.plan?.code || '')
        );
        return {
          ...s,
          isCurrentlyValid,
          effectiveStatus: evalState?.effectiveStatus || s.status,
          nextRenewalDate:
            isCurrentlyValid && s.autoRenew
              ? s.currentPeriodEndsAt || s.expiresAt
              : null,
          latestPayment: latestSuccess || latestTxn
        };
      })
    );

    return {
      subscriptions: enriched,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1
      }
    };
  }

  /**
   * Complete individual User Overview (non-secret fields + aggregate counts + evaluated subscription state).
   */
  async getUserOverview(userId, adminId) {
    assertValidEntityId(userId, 'userId');

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        mobile: true,
        name: true,
        email: true,
        emailVerifiedAt: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            events: true,
            guests: true,
            customTemplates: true,
            supportTickets: true,
            paymentTransactions: true,
            subscriptionHistory: true
          }
        },
        subscription: {
          include: { plan: true }
        },
        subscriptionHistory: {
          include: { plan: true },
          orderBy: { createdAt: 'desc' },
          take: 10
        },
        paymentTransactions: {
          select: {
            id: true,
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
              select: { id: true, name: true, code: true, priceMonthly: true, priceYearly: true, currency: true }
            }
          },
          orderBy: { createdAt: 'desc' },
          take: 10
        }
      }
    });

    if (!user) {
      const err = new Error('User not found.');
      err.statusCode = 404;
      throw err;
    }

    if (adminId) {
      await this.recordAdminInspection(adminId, userId, 'OVERVIEW');
    }

    const [invitationCount, rsvpGroups, lastAudit, evalState] = await Promise.all([
      prisma.invitation.count({ where: { event: { userId } } }),
      prisma.rsvpResponse.groupBy({
        by: ['status'],
        where: { invitation: { event: { userId } } },
        _count: { id: true },
        _sum: { attendeeCount: true }
      }),
      prisma.auditLog.findFirst({
        where: { actorId: userId },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true, action: true }
      }),
      user.subscription ? subscriptionService.evaluateSubscriptionState(user.subscription) : null
    ]);

    const acceptedRow = rsvpGroups.find((g) => g.status === 'IN');
    const rejectedRow = rsvpGroups.find((g) => g.status === 'OUT');
    const rsvpAcceptedCount = acceptedRow?._count?.id || 0;
    const rsvpRejectedCount = rejectedRow?._count?.id || 0;
    const totalRsvpResponses = rsvpAcceptedCount + rsvpRejectedCount;
    const totalDeclaredAttendees = acceptedRow?._sum?.attendeeCount || 0;

    const lastActivityAt =
      lastAudit?.createdAt && new Date(lastAudit.createdAt) > new Date(user.updatedAt)
        ? lastAudit.createdAt
        : user.updatedAt;

    return {
      ...user,
      isProfileComplete: Boolean(user.name && user.name.trim().length > 0),
      lastActivityAt,
      lastAuditAction: lastAudit?.action || null,
      effectiveSubscription: evalState,
      stats: {
        savedContacts: user._count.guests,
        events: user._count.events,
        invitations: invitationCount,
        rsvpResponses: totalRsvpResponses,
        rsvpAccepted: rsvpAcceptedCount,
        rsvpRejected: rsvpRejectedCount,
        declaredAttendees: totalDeclaredAttendees
      }
    };
  }

  /**
   * Paginated saved contacts (Guest table) belonging strictly to userId.
   */
  async getUserContacts(userId, query = {}) {
    assertValidEntityId(userId, 'userId');
    await this.ensureUserExists(userId);

    const { search = '', relation, category } = query;
    const { page, limit, skip } = parsePagination(query, 20);
    const cleanSearch = typeof search === 'string' ? search.trim() : '';

    const where = {
      userId,
      ...(relation ? { relation } : {}),
      ...(category ? { category } : {}),
      ...(cleanSearch
        ? {
            OR: [
              { fullName: { contains: cleanSearch, mode: 'insensitive' } },
              { email: { contains: cleanSearch, mode: 'insensitive' } },
              { whatsappNumber: { contains: cleanSearch } }
            ]
          }
        : {})
    };

    const [total, contacts, allForFilters] = await Promise.all([
      prisma.guest.count({ where }),
      prisma.guest.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          userId: true,
          fullName: true,
          whatsappNumber: true,
          email: true,
          address: true,
          relation: true,
          category: true,
          tags: true,
          notes: true,
          birthDate: true,
          anniversaryDate: true,
          isPermanent: true,
          createdAt: true,
          updatedAt: true,
          _count: {
            select: { eventGuests: true }
          }
        }
      }),
      prisma.guest.findMany({
        where: { userId },
        select: { relation: true, category: true }
      })
    ]);

    const relations = [...new Set(allForFilters.map((g) => g.relation).filter(Boolean))].sort();
    const categories = [...new Set(allForFilters.map((g) => g.category).filter(Boolean))].sort();

    return {
      contacts,
      filters: { relations, categories },
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1
      }
    };
  }

  /**
   * Paginated Events belonging strictly to userId, with batched guest/invitation/RSVP metrics (no N+1).
   */
  async getUserEvents(userId, query = {}) {
    assertValidEntityId(userId, 'userId');
    await this.ensureUserExists(userId);

    const { search = '' } = query;
    const { page, limit, skip } = parsePagination(query, 20);
    const cleanSearch = typeof search === 'string' ? search.trim() : '';

    const where = {
      userId,
      ...(cleanSearch
        ? {
            OR: [
              { name: { contains: cleanSearch, mode: 'insensitive' } },
              { venue: { contains: cleanSearch, mode: 'insensitive' } }
            ]
          }
        : {})
    };

    const [total, events] = await Promise.all([
      prisma.event.count({ where }),
      prisma.event.findMany({
        where,
        skip,
        take: limit,
        orderBy: { eventDate: 'desc' },
        select: {
          id: true,
          userId: true,
          name: true,
          eventType: true,
          eventDate: true,
          eventTime: true,
          venue: true,
          description: true,
          rsvpDeadlineType: true,
          rsvpDeadlineDate: true,
          rsvpDeadlineDaysBefore: true,
          createdAt: true,
          updatedAt: true,
          _count: {
            select: {
              eventGuests: true,
              invitations: true
            }
          }
        }
      })
    ]);

    const eventIds = events.map((e) => e.id);
    const invitations =
      eventIds.length > 0
        ? await prisma.invitation.findMany({
            where: { eventId: { in: eventIds } },
            select: {
              eventId: true,
              whatsappStatus: true,
              rsvpResponse: {
                select: { status: true, attendeeCount: true }
              }
            }
          })
        : [];

    const statsByEvent = new Map();
    for (const eid of eventIds) {
      statsByEvent.set(eid, {
        invitationsSent: 0,
        rsvpAccepted: 0,
        rsvpRejected: 0,
        rsvpPending: 0,
        declaredAttendees: 0
      });
    }
    for (const inv of invitations) {
      const bucket = statsByEvent.get(inv.eventId);
      if (!bucket) continue;
      if (inv.whatsappStatus === 'SENT') bucket.invitationsSent++;
      if (!inv.rsvpResponse) {
        bucket.rsvpPending++;
      } else if (inv.rsvpResponse.status === 'IN') {
        bucket.rsvpAccepted++;
        bucket.declaredAttendees += inv.rsvpResponse.attendeeCount ?? 1;
      } else if (inv.rsvpResponse.status === 'OUT') {
        bucket.rsvpRejected++;
      }
    }

    const now = new Date();
    const enrichedEvents = events.map((ev) => {
      const st = statsByEvent.get(ev.id) || {
        invitationsSent: 0,
        rsvpAccepted: 0,
        rsvpRejected: 0,
        rsvpPending: 0,
        declaredAttendees: 0
      };
      return {
        ...ev,
        eventStatus: new Date(ev.eventDate) >= now ? 'UPCOMING' : 'PAST',
        totalGuestsAssigned: ev._count.eventGuests,
        invitationsGenerated: ev._count.invitations,
        ...st
      };
    });

    return {
      events: enrichedEvents,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1
      }
    };
  }

  /**
   * Event Details + paginated EventGuest list with RSVP & invitation delivery status.
   */
  async getEventGuestsAdmin(eventId, query = {}) {
    assertValidEntityId(eventId, 'eventId');

    const event = await prisma.event.findUnique({
      where: { id: eventId },
      include: {
        user: {
          select: { id: true, name: true, email: true, mobile: true, role: true }
        }
      }
    });

    if (!event) {
      const err = new Error('Event not found.');
      err.statusCode = 404;
      throw err;
    }

    const { search = '', rsvpStatus, whatsappStatus } = query;
    const { page, limit, skip } = parsePagination(query, 25);
    const cleanSearch = typeof search === 'string' ? search.trim() : '';

    const andConditions = [{ eventId }];

    if (cleanSearch) {
      andConditions.push({
        OR: [
          { name: { contains: cleanSearch, mode: 'insensitive' } },
          { email: { contains: cleanSearch, mode: 'insensitive' } },
          { whatsappNumber: { contains: cleanSearch } },
          { relation: { contains: cleanSearch, mode: 'insensitive' } }
        ]
      });
    }

    if (whatsappStatus && ['PENDING', 'SENT'].includes(whatsappStatus)) {
      andConditions.push({
        invitation: { is: { whatsappStatus } }
      });
    }

    if (rsvpStatus === 'PENDING') {
      andConditions.push({
        OR: [
          { invitation: { is: null } },
          { invitation: { is: { rsvpResponse: { is: null } } } }
        ]
      });
    } else if (rsvpStatus && ['IN', 'OUT'].includes(rsvpStatus)) {
      andConditions.push({
        invitation: {
          is: {
            rsvpResponse: { is: { status: rsvpStatus } }
          }
        }
      });
    }

    const where = { AND: andConditions };

    const [total, guests, allEventInvites, totalAssigned] = await Promise.all([
      prisma.eventGuest.count({ where }),
      prisma.eventGuest.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          eventId: true,
          guestId: true,
          name: true,
          whatsappNumber: true,
          email: true,
          address: true,
          relation: true,
          createdAt: true,
          updatedAt: true,
          invitation: {
            select: {
              id: true,
              whatsappStatus: true,
              sentAt: true,
              createdAt: true,
              updatedAt: true,
              rsvpResponse: {
                select: {
                  id: true,
                  status: true,
                  attendeeCount: true,
                  companionCount: true,
                  respondedAt: true,
                  updatedAt: true
                }
              }
            }
          }
        }
      }),
      prisma.invitation.findMany({
        where: { eventId },
        select: {
          whatsappStatus: true,
          rsvpResponse: { select: { status: true, attendeeCount: true } }
        }
      }),
      prisma.eventGuest.count({ where: { eventId } })
    ]);

    let sentCount = 0;
    let accepted = 0;
    let rejected = 0;
    let pending = 0;
    let declaredAttendees = 0;
    for (const inv of allEventInvites) {
      if (inv.whatsappStatus === 'SENT') sentCount++;
      if (!inv.rsvpResponse) pending++;
      else if (inv.rsvpResponse.status === 'IN') {
        accepted++;
        declaredAttendees += inv.rsvpResponse.attendeeCount ?? 1;
      } else if (inv.rsvpResponse.status === 'OUT') {
        rejected++;
      }
    }

    return {
      event,
      summary: {
        totalAssigned,
        invitationsGenerated: allEventInvites.length,
        invitationsSent: sentCount,
        accepted,
        rejected,
        pending,
        declaredAttendees
      },
      guests,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1
      }
    };
  }

  /**
   * Paginated Invitations created by host userId (read-only monitoring; omits token/share actions).
   */
  async getUserInvitations(userId, query = {}) {
    assertValidEntityId(userId, 'userId');
    await this.ensureUserExists(userId);

    const { search = '', eventId, whatsappStatus, rsvpStatus } = query;
    const { page, limit, skip } = parsePagination(query, 20);
    const cleanSearch = typeof search === 'string' ? search.trim() : '';

    const andConditions = [{ event: { userId } }];

    if (eventId && isValidEntityId(eventId)) {
      andConditions.push({ eventId });
    }
    if (whatsappStatus && ['PENDING', 'SENT'].includes(whatsappStatus)) {
      andConditions.push({ whatsappStatus });
    }
    if (rsvpStatus === 'PENDING') {
      andConditions.push({ rsvpResponse: { is: null } });
    } else if (rsvpStatus && ['IN', 'OUT'].includes(rsvpStatus)) {
      andConditions.push({ rsvpResponse: { is: { status: rsvpStatus } } });
    }
    if (cleanSearch) {
      andConditions.push({
        OR: [
          { event: { name: { contains: cleanSearch, mode: 'insensitive' } } },
          { eventGuest: { name: { contains: cleanSearch, mode: 'insensitive' } } },
          { eventGuest: { email: { contains: cleanSearch, mode: 'insensitive' } } },
          { eventGuest: { whatsappNumber: { contains: cleanSearch } } }
        ]
      });
    }

    const where = { AND: andConditions };

    const [total, invitations, automatedLogs] = await Promise.all([
      prisma.invitation.count({ where }),
      prisma.invitation.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          eventId: true,
          eventGuestId: true,
          templateId: true,
          whatsappStatus: true,
          sentAt: true,
          createdAt: true,
          updatedAt: true,
          event: {
            select: { id: true, name: true, eventType: true, eventDate: true }
          },
          eventGuest: {
            select: { id: true, guestId: true, name: true, email: true, whatsappNumber: true, relation: true }
          },
          template: {
            select: { id: true, title: true }
          },
          rsvpResponse: {
            select: { id: true, status: true, attendeeCount: true, respondedAt: true, updatedAt: true }
          }
        }
      }),
      prisma.automatedWhatsAppLog.findMany({
        where: { userId },
        select: { invitationId: true, status: true, createdAt: true }
      })
    ]);

    const autoMap = new Map();
    for (const log of automatedLogs) {
      if (!log.invitationId) continue;
      if (!autoMap.has(log.invitationId)) autoMap.set(log.invitationId, []);
      autoMap.get(log.invitationId).push({ status: log.status, createdAt: log.createdAt });
    }

    const enriched = invitations.map((inv) => {
      const autoEvents = autoMap.get(inv.id) || [];
      return {
        ...inv,
        sendingMethod: autoEvents.length > 0 ? 'Automated WhatsApp' : 'Manual WhatsApp Click-to-Chat',
        deliveryStatus:
          autoEvents.length > 0
            ? autoEvents[0].status
            : inv.whatsappStatus === 'SENT'
            ? 'MARKED_SENT'
            : 'PENDING',
        automatedDeliveryCount: autoEvents.length
      };
    });

    return {
      invitations: enriched,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1
      }
    };
  }

  /**
   * User RSVP Analytics (strictly actual RsvpResponse & attendeeCount fields; never inferred).
   */
  async getUserRsvpAnalytics(userId, query = {}) {
    assertValidEntityId(userId, 'userId');
    await this.ensureUserExists(userId);

    const { eventId } = query;
    const { page, limit, skip } = parsePagination(query, 25);

    const events = await prisma.event.findMany({
      where: { userId },
      orderBy: { eventDate: 'desc' },
      select: {
        id: true,
        name: true,
        eventType: true,
        eventDate: true,
        _count: { select: { eventGuests: true, invitations: true } }
      }
    });

    const allInvites = await prisma.invitation.findMany({
      where: { event: { userId } },
      select: {
        eventId: true,
        rsvpResponse: {
          select: { status: true, attendeeCount: true }
        }
      }
    });

    const eventMap = new Map();
    for (const ev of events) {
      eventMap.set(ev.id, {
        eventId: ev.id,
        eventName: ev.name,
        eventType: ev.eventType,
        eventDate: ev.eventDate,
        totalInvited: ev._count.invitations,
        accepted: 0,
        rejected: 0,
        notResponded: 0,
        declaredAttendees: 0
      });
    }

    const totals = {
      totalInvited: 0,
      accepted: 0,
      rejected: 0,
      notResponded: 0,
      declaredAttendees: 0
    };

    for (const inv of allInvites) {
      totals.totalInvited++;
      const row = eventMap.get(inv.eventId);
      if (!inv.rsvpResponse) {
        totals.notResponded++;
        if (row) row.notResponded++;
      } else if (inv.rsvpResponse.status === 'IN') {
        const count = inv.rsvpResponse.attendeeCount ?? 1;
        totals.accepted++;
        totals.declaredAttendees += count;
        if (row) {
          row.accepted++;
          row.declaredAttendees += count;
        }
      } else if (inv.rsvpResponse.status === 'OUT') {
        totals.rejected++;
        if (row) row.rejected++;
      }
    }

    const responseWhere = {
      event: { userId },
      ...(eventId && isValidEntityId(eventId) ? { eventId } : {})
    };

    const [responsesTotal, responses] = await Promise.all([
      prisma.invitation.count({ where: responseWhere }),
      prisma.invitation.findMany({
        where: responseWhere,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          whatsappStatus: true,
          sentAt: true,
          event: { select: { id: true, name: true, eventDate: true } },
          eventGuest: { select: { id: true, name: true, email: true, whatsappNumber: true, relation: true } },
          rsvpResponse: {
            select: {
              id: true,
              status: true,
              attendeeCount: true,
              companionCount: true,
              respondedAt: true,
              updatedAt: true
            }
          }
        }
      })
    ]);

    return {
      totals,
      eventBreakdown: Array.from(eventMap.values()),
      responses,
      pagination: {
        total: responsesTotal,
        page,
        limit,
        totalPages: Math.ceil(responsesTotal / limit) || 1
      }
    };
  }

  /**
   * User Subscriptions + History.
   */
  async getUserSubscriptionsAndHistory(userId, query = {}) {
    assertValidEntityId(userId, 'userId');
    await this.ensureUserExists(userId);

    const { page, limit, skip } = parsePagination(query, 20);

    const [current, total, history] = await Promise.all([
      prisma.userSubscription.findUnique({
        where: { userId },
        include: { plan: true }
      }),
      prisma.subscriptionHistory.count({ where: { userId } }),
      prisma.subscriptionHistory.findMany({
        where: { userId },
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          plan: { select: { id: true, name: true, code: true, priceMonthly: true, priceYearly: true } }
        }
      })
    ]);

    const evaluatedCurrent = current
      ? await subscriptionService.evaluateSubscriptionState(current)
      : null;

    return {
      currentSubscription: current ? { ...current, evaluatedState: evaluatedCurrent } : null,
      history,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1
      }
    };
  }

  /**
   * User Payment Transactions (strictly excludes cryptographic signatures/secrets).
   */
  async getUserPayments(userId, query = {}) {
    assertValidEntityId(userId, 'userId');
    await this.ensureUserExists(userId);

    const { page, limit, skip } = parsePagination(query, 20);

    const [total, payments] = await Promise.all([
      prisma.paymentTransaction.count({ where: { userId } }),
      prisma.paymentTransaction.findMany({
        where: { userId },
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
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
          metadata: true,
          createdAt: true,
          updatedAt: true,
          plan: {
            select: { id: true, name: true, code: true, priceMonthly: true, priceYearly: true, currency: true }
          }
        }
      })
    ]);

    return {
      payments: payments.map((p) => ({
        ...p,
        metadata: sanitizeMetadata(p.metadata)
      })),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1
      }
    };
  }

  /**
   * Chronological Activity Timeline reconstructed strictly from recorded AuditLog, ConsentAuditEvent,
   * SubscriptionHistory, PaymentTransaction, and domain records for userId (never fabricated).
   */
  async getUserActivityTimeline(userId, query = {}) {
    assertValidEntityId(userId, 'userId');
    const user = await this.ensureUserExists(userId);

    const { page, limit, skip } = parsePagination(query, 30);

    const [
      auditLogs,
      consentEvents,
      subHistory,
      payments,
      guests,
      events,
      invitations,
      rsvps
    ] = await Promise.all([
      prisma.auditLog.findMany({
        where: {
          OR: [{ actorId: userId }, { resourceType: 'User', resourceId: userId }]
        },
        orderBy: { createdAt: 'desc' },
        take: 150
      }),
      prisma.consentAuditEvent.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 100
      }),
      prisma.subscriptionHistory.findMany({
        where: { userId },
        include: { plan: { select: { name: true, code: true } } },
        orderBy: { createdAt: 'desc' },
        take: 100
      }),
      prisma.paymentTransaction.findMany({
        where: { userId },
        include: { plan: { select: { name: true, code: true } } },
        orderBy: { createdAt: 'desc' },
        take: 100
      }),
      prisma.guest.findMany({
        where: { userId },
        select: { id: true, fullName: true, relation: true, createdAt: true, updatedAt: true },
        orderBy: { createdAt: 'desc' },
        take: 100
      }),
      prisma.event.findMany({
        where: { userId },
        select: { id: true, name: true, eventType: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: 100
      }),
      prisma.invitation.findMany({
        where: { event: { userId } },
        select: {
          id: true,
          eventId: true,
          whatsappStatus: true,
          sentAt: true,
          createdAt: true,
          event: { select: { name: true } },
          eventGuest: { select: { id: true, name: true } }
        },
        orderBy: { createdAt: 'desc' },
        take: 150
      }),
      prisma.rsvpResponse.findMany({
        where: { invitation: { event: { userId } } },
        select: {
          id: true,
          invitationId: true,
          status: true,
          attendeeCount: true,
          respondedAt: true,
          updatedAt: true,
          invitation: {
            select: {
              eventId: true,
              event: { select: { name: true } },
              eventGuest: { select: { name: true } }
            }
          }
        },
        orderBy: { updatedAt: 'desc' },
        take: 150
      })
    ]);

    const timeline = [];

    // 1. Account creation baseline (always recorded on User)
    timeline.push({
      id: `user-created-${user.id}`,
      name: 'Account Created',
      action: 'USER_ACCOUNT_CREATED',
      source: 'DOMAIN_RECORD',
      timestamp: user.createdAt,
      resourceType: 'User',
      resourceId: user.id,
      metadata: { email: user.email, role: user.role }
    });

    if (user.emailVerifiedAt) {
      timeline.push({
        id: `email-verified-${user.id}`,
        name: 'Email Verified',
        action: 'EMAIL_VERIFIED',
        source: 'DOMAIN_RECORD',
        timestamp: user.emailVerifiedAt,
        resourceType: 'User',
        resourceId: user.id,
        metadata: { email: user.email }
      });
    }

    for (const log of auditLogs) {
      timeline.push({
        id: `audit-${log.id}`,
        name: log.action.replace(/_/g, ' '),
        action: log.action,
        source: 'AUDIT_LOG',
        timestamp: log.createdAt,
        resourceType: log.resourceType,
        resourceId: log.resourceId,
        metadata: sanitizeMetadata(log.metadata)
      });
    }

    for (const c of consentEvents) {
      timeline.push({
        id: `consent-${c.id}`,
        name: `Consent ${c.action}: ${c.consentType.replace(/_/g, ' ')}`,
        action: `CONSENT_${c.action}`,
        source: 'CONSENT_AUDIT',
        timestamp: c.createdAt,
        resourceType: 'UserConsent',
        resourceId: c.id,
        metadata: { consentType: c.consentType, policyVersion: c.policyVersion, source: c.source }
      });
    }

    for (const h of subHistory) {
      timeline.push({
        id: `subhist-${h.id}`,
        name: `Subscription ${h.status} (${h.plan?.name || 'Plan'})`,
        action: h.reason,
        source: 'SUBSCRIPTION_HISTORY',
        timestamp: h.createdAt,
        resourceType: 'SubscriptionHistory',
        resourceId: h.id,
        metadata: { planCode: h.plan?.code, status: h.status, notes: h.notes, performedBy: h.performedBy }
      });
    }

    for (const p of payments) {
      timeline.push({
        id: `pay-${p.id}`,
        name: `Payment ${p.status} (₹${(p.amount / 100).toLocaleString('en-IN')})`,
        action: `PAYMENT_${p.status}`,
        source: 'PAYMENT_TRANSACTION',
        timestamp: p.createdAt,
        resourceType: 'PaymentTransaction',
        resourceId: p.id,
        metadata: { orderId: p.orderId, paymentId: p.paymentId, planCode: p.plan?.code, billingCycle: p.billingCycle }
      });
    }

    for (const g of guests) {
      timeline.push({
        id: `guest-add-${g.id}`,
        name: `Contact Added: ${g.fullName}`,
        action: 'CONTACT_CREATED',
        source: 'DOMAIN_RECORD',
        timestamp: g.createdAt,
        resourceType: 'Guest',
        resourceId: g.id,
        metadata: { relation: g.relation || null }
      });
    }

    for (const ev of events) {
      timeline.push({
        id: `event-add-${ev.id}`,
        name: `Event Created: ${ev.name}`,
        action: 'EVENT_CREATED',
        source: 'DOMAIN_RECORD',
        timestamp: ev.createdAt,
        resourceType: 'Event',
        resourceId: ev.id,
        metadata: { eventType: ev.eventType }
      });
    }

    for (const inv of invitations) {
      timeline.push({
        id: `inv-create-${inv.id}`,
        name: `Invitation Created for ${inv.eventGuest?.name || 'Guest'}`,
        action: 'INVITATION_CREATED',
        source: 'DOMAIN_RECORD',
        timestamp: inv.createdAt,
        resourceType: 'Invitation',
        resourceId: inv.id,
        metadata: { eventId: inv.eventId, eventName: inv.event?.name }
      });
      if (inv.sentAt) {
        timeline.push({
          id: `inv-sent-${inv.id}`,
          name: `Invitation Marked Sent (${inv.eventGuest?.name || 'Guest'})`,
          action: 'INVITATION_SENT',
          source: 'DOMAIN_RECORD',
          timestamp: inv.sentAt,
          resourceType: 'Invitation',
          resourceId: inv.id,
          metadata: { eventId: inv.eventId, eventName: inv.event?.name, method: 'WhatsApp' }
        });
      }
    }

    for (const r of rsvps) {
      timeline.push({
        id: `rsvp-sub-${r.id}`,
        name: `RSVP ${r.status === 'IN' ? 'Accepted' : 'Declined'} (${r.invitation?.eventGuest?.name || 'Guest'})`,
        action: 'RSVP_SUBMITTED',
        source: 'DOMAIN_RECORD',
        timestamp: r.respondedAt,
        resourceType: 'RsvpResponse',
        resourceId: r.id,
        metadata: {
          eventId: r.invitation?.eventId,
          eventName: r.invitation?.event?.name,
          attendeeCount: r.attendeeCount
        }
      });
      if (new Date(r.updatedAt).getTime() - new Date(r.respondedAt).getTime() > 1000) {
        timeline.push({
          id: `rsvp-upd-${r.id}`,
          name: `RSVP Updated (${r.invitation?.eventGuest?.name || 'Guest'})`,
          action: 'RSVP_UPDATED',
          source: 'DOMAIN_RECORD',
          timestamp: r.updatedAt,
          resourceType: 'RsvpResponse',
          resourceId: r.id,
          metadata: {
            eventId: r.invitation?.eventId,
            status: r.status,
            attendeeCount: r.attendeeCount
          }
        });
      }
    }

    timeline.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    const total = timeline.length;
    const paged = timeline.slice(skip, skip + limit);

    return {
      items: paged,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1
      }
    };
  }

  async ensureUserExists(userId) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, role: true, createdAt: true, emailVerifiedAt: true }
    });
    if (!user) {
      const err = new Error('User not found.');
      err.statusCode = 404;
      throw err;
    }
    return user;
  }
}

export const adminMonitoringService = new AdminMonitoringService();
export default adminMonitoringService;

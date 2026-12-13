import { Router } from 'express';
import { z } from 'zod';
import { AccessRequestStatus, AppModule } from '../types/enums.js';
import { requireAuth, requirePlatformAdmin } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Errors } from '../utils/errors.js';
import { idParamSchema } from '../validators/formValidators.js';
import {
  BusinessMembership,
  ModuleAccessRequest,
  User,
  parseObjectId,
} from '../models/index.js';

const reviewDecisionSchema = z
  .object({
    adminNote: z.string().trim().max(500).optional(),
  })
  .strict();

const updatePermissionsSchema = z
  .object({
    whatsapp: z.boolean().optional(),
    booking: z.boolean().optional(),
    booking_resavenue: z.boolean().optional(),
    booking_manual: z.boolean().optional(),
    food_order: z.boolean().optional(),
    room_query: z.boolean().optional(),
  })
  .strict();

const router = Router();
router.use(requireAuth, requirePlatformAdmin);

router.get(
  '/overview',
  asyncHandler(async (_req, res) => {
    const [users, memberships, requests] = await Promise.all([
      User.find({})
        .select('email fullName emailVerifiedAt isPlatformAdmin modulePermissions lastLoginAt createdAt')
        .sort({ createdAt: -1 })
        .lean(),
      BusinessMembership.find({})
        .populate({ path: 'businessId', select: 'name category slug archivedAt' })
        .lean(),
      ModuleAccessRequest.find({})
        .populate({ path: 'userId', select: 'email fullName' })
        .populate({ path: 'businessId', select: 'name category' })
        .sort({ createdAt: -1 })
        .limit(150)
        .lean(),
    ]);

    const bizByUser = new Map<string, Array<{ id: string; name: string; category: string; role: string }>>();
    for (const m of memberships) {
      const biz = m.businessId as any;
      if (!biz || biz.archivedAt) continue;
      const uid = String(m.userId);
      const list = bizByUser.get(uid) ?? [];
      list.push({
        id: String(biz._id),
        name: biz.name,
        category: biz.category,
        role: m.role,
      });
      bizByUser.set(uid, list);
    }

    const formattedUsers = users.map((u) => {
      const uid = String(u._id);
      const isAdmin = Boolean(u.isPlatformAdmin);
      return {
        id: uid,
        email: u.email,
        fullName: u.fullName,
        emailVerified: Boolean(u.emailVerifiedAt),
        isPlatformAdmin: isAdmin,
        modulePermissions: isAdmin
          ? {
              whatsapp: true,
              booking: true,
              booking_resavenue: true,
              booking_manual: true,
              food_order: true,
              room_query: true,
            }
          : {
              whatsapp: Boolean(u.modulePermissions?.whatsapp),
              booking: Boolean(
                u.modulePermissions?.booking ||
                  u.modulePermissions?.booking_resavenue ||
                  u.modulePermissions?.booking_manual,
              ),
              booking_resavenue: Boolean(u.modulePermissions?.booking_resavenue),
              booking_manual: Boolean(u.modulePermissions?.booking_manual),
              food_order: Boolean(u.modulePermissions?.food_order),
              room_query: Boolean(u.modulePermissions?.room_query),
            },
        businesses: bizByUser.get(uid) ?? [],
        lastLoginAt: u.lastLoginAt,
        createdAt: u.createdAt,
      };
    });

    const validModules = new Set<string>(Object.values(AppModule));
    const formattedRequests = requests
      .filter((r) => validModules.has(r.module))
      .map((r) => {
        const u = r.userId as any;
        const b = r.businessId as any;
        return {
          id: String(r._id),
          module: r.module,
          status: r.status,
          note: r.note,
          adminNote: r.adminNote,
          createdAt: r.createdAt,
          reviewedAt: r.reviewedAt,
          user: u ? { id: String(u._id), email: u.email, fullName: u.fullName } : null,
          business: b ? { id: String(b._id), name: b.name, category: b.category } : null,
        };
      });

    const pendingRequests = formattedRequests.filter((r) => r.status === AccessRequestStatus.PENDING);

    res.json({
      stats: {
        totalUsers: formattedUsers.length,
        pendingRequests: pendingRequests.length,
        whatsappEnabledUsers: formattedUsers.filter((u) => u.modulePermissions.whatsapp).length,
        bookingEnabledUsers: formattedUsers.filter((u) => u.modulePermissions.booking).length,
        foodOrderEnabledUsers: formattedUsers.filter((u) => u.modulePermissions.food_order).length,
        roomQueryEnabledUsers: formattedUsers.filter((u) => u.modulePermissions.room_query).length,
      },
      pendingRequests,
      recentRequests: formattedRequests.slice(0, 30),
      users: formattedUsers,
    });
  }),
);

router.post(
  '/requests/:id/approve',
  validate({ params: idParamSchema, body: reviewDecisionSchema }),
  asyncHandler(async (req, res) => {
    const reqId = parseObjectId(String(req.params.id), 'requestId');
    const accessReq = await ModuleAccessRequest.findById(reqId);
    if (!accessReq) {
      throw Errors.notFound('Access request not found');
    }

    const adminId = parseObjectId(req.auth!.userId, 'adminId');
    accessReq.status = AccessRequestStatus.APPROVED;
    accessReq.adminNote = req.body.adminNote?.trim() || null;
    accessReq.reviewedBy = adminId;
    accessReq.reviewedAt = new Date();
    await accessReq.save();

    const fieldPath = `modulePermissions.${accessReq.module}`;
    const setFields: Record<string, boolean> = { [fieldPath]: true };
    if (accessReq.module === AppModule.BOOKING) {
      setFields['modulePermissions.booking_resavenue'] = true;
      setFields['modulePermissions.booking_manual'] = true;
    } else if (
      accessReq.module === AppModule.BOOKING_RESAVENUE ||
      accessReq.module === AppModule.BOOKING_MANUAL
    ) {
      setFields['modulePermissions.booking'] = true;
    }
    await User.updateOne({ _id: accessReq.userId }, { $set: setFields });

    res.json({
      request: {
        id: accessReq.id,
        status: accessReq.status,
        module: accessReq.module,
        reviewedAt: accessReq.reviewedAt,
      },
    });
  }),
);

router.post(
  '/requests/:id/reject',
  validate({ params: idParamSchema, body: reviewDecisionSchema }),
  asyncHandler(async (req, res) => {
    const reqId = parseObjectId(String(req.params.id), 'requestId');
    const accessReq = await ModuleAccessRequest.findById(reqId);
    if (!accessReq) {
      throw Errors.notFound('Access request not found');
    }

    const adminId = parseObjectId(req.auth!.userId, 'adminId');
    accessReq.status = AccessRequestStatus.REJECTED;
    accessReq.adminNote = req.body.adminNote?.trim() || null;
    accessReq.reviewedBy = adminId;
    accessReq.reviewedAt = new Date();
    await accessReq.save();

    res.json({
      request: {
        id: accessReq.id,
        status: accessReq.status,
        module: accessReq.module,
        reviewedAt: accessReq.reviewedAt,
      },
    });
  }),
);

router.patch(
  '/users/:id/permissions',
  validate({ params: idParamSchema, body: updatePermissionsSchema }),
  asyncHandler(async (req, res) => {
    const targetUserId = parseObjectId(String(req.params.id), 'userId');
    const user = await User.findById(targetUserId);
    if (!user) {
      throw Errors.notFound('User not found');
    }
    if (user.isPlatformAdmin) {
      throw Errors.badRequest('Platform owner always retains full access to all modules.');
    }

    const updates = req.body as z.infer<typeof updatePermissionsSchema>;
    const adminId = parseObjectId(req.auth!.userId, 'adminId');

    for (const mod of [
      AppModule.WHATSAPP,
      AppModule.BOOKING,
      AppModule.BOOKING_RESAVENUE,
      AppModule.BOOKING_MANUAL,
      AppModule.FOOD_ORDER,
      AppModule.ROOM_QUERY,
    ]) {
      const nextVal = updates[mod];
      if (typeof nextVal === 'boolean') {
        user.modulePermissions[mod] = nextVal;
        if (mod === AppModule.BOOKING) {
          if (typeof updates.booking_resavenue !== 'boolean') {
            user.modulePermissions.booking_resavenue = nextVal;
          }
          if (typeof updates.booking_manual !== 'boolean') {
            user.modulePermissions.booking_manual = nextVal;
          }
        }
        if (nextVal) {
          await ModuleAccessRequest.updateMany(
            { userId: user._id, module: mod, status: AccessRequestStatus.PENDING },
            {
              $set: {
                status: AccessRequestStatus.APPROVED,
                reviewedBy: adminId,
                reviewedAt: new Date(),
              },
            },
          );
        }
      }
    }
    if (
      typeof updates.booking_resavenue === 'boolean' ||
      typeof updates.booking_manual === 'boolean'
    ) {
      user.modulePermissions.booking = Boolean(
        user.modulePermissions.booking_resavenue || user.modulePermissions.booking_manual,
      );
      if (user.modulePermissions.booking) {
        await ModuleAccessRequest.updateMany(
          { userId: user._id, module: AppModule.BOOKING, status: AccessRequestStatus.PENDING },
          {
            $set: {
              status: AccessRequestStatus.APPROVED,
              reviewedBy: adminId,
              reviewedAt: new Date(),
            },
          },
        );
      }
    }

    user.markModified('modulePermissions');
    await user.save();

    res.json({
      user: {
        id: user.id,
        email: user.email,
        modulePermissions: {
          whatsapp: Boolean(user.modulePermissions.whatsapp),
          booking: Boolean(user.modulePermissions.booking),
          booking_resavenue: Boolean(user.modulePermissions.booking_resavenue),
          booking_manual: Boolean(user.modulePermissions.booking_manual),
          food_order: Boolean(user.modulePermissions.food_order),
          room_query: Boolean(user.modulePermissions.room_query),
        },
      },
    });
  }),
);

export default router;

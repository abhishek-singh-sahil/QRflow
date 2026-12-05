import { Router } from 'express';
import { z } from 'zod';
import { AccessRequestStatus, AppModule } from '../types/enums.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Errors } from '../utils/errors.js';
import { ModuleAccessRequest, parseObjectId } from '../models/index.js';

const requestAccessSchema = z
  .object({
    module: z.nativeEnum(AppModule),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

const router = Router();
router.use(requireAuth);

router.get(
  '/my-requests',
  asyncHandler(async (req, res) => {
    const userId = parseObjectId(req.auth!.userId, 'userId');
    const requests = await ModuleAccessRequest.find({ userId })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    const latestByModule: Record<string, any> = {};
    for (const r of requests) {
      if (!latestByModule[r.module]) {
        latestByModule[r.module] = {
          id: String(r._id),
          module: r.module,
          status: r.status,
          note: r.note,
          adminNote: r.adminNote,
          createdAt: r.createdAt,
          reviewedAt: r.reviewedAt,
        };
      }
    }

    res.json({
      modulePermissions: req.auth!.modulePermissions,
      isPlatformAdmin: req.auth!.isPlatformAdmin,
      latestByModule,
    });
  }),
);

router.post(
  '/request',
  validate({ body: requestAccessSchema }),
  asyncHandler(async (req, res) => {
    const { module, note } = req.body as z.infer<typeof requestAccessSchema>;
    const auth = req.auth!;

    if (auth.isPlatformAdmin || auth.modulePermissions[module]) {
      throw Errors.conflict(`You already have access to the ${module} module.`);
    }

    const userId = parseObjectId(auth.userId, 'userId');
    const businessId = parseObjectId(auth.businessId, 'businessId');

    const existingPending = await ModuleAccessRequest.findOne({
      userId,
      module,
      status: AccessRequestStatus.PENDING,
    });

    if (existingPending) {
      throw Errors.conflict(`A request for ${module} is already pending owner approval.`);
    }

    const created = await ModuleAccessRequest.create({
      userId,
      businessId,
      module,
      status: AccessRequestStatus.PENDING,
      note: note?.trim() || null,
    });

    res.status(201).json({
      request: {
        id: created.id,
        module: created.module,
        status: created.status,
        note: created.note,
        createdAt: created.createdAt,
      },
    });
  }),
);

export default router;

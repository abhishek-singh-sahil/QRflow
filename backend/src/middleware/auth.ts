import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Errors } from '../utils/errors.js';
import { AppModule, MembershipRole } from '../types/enums.js';
import type { ModulePermissions } from '../types/express.d.ts';
import {
  Business,
  BusinessMembership,
  Session,
  User,
  parseObjectId,
} from '../models/index.js';

export interface AccessTokenPayload {
  sub: string;
  sid: string;
  bid: string;
  type: 'access';
}

export const ACCESS_COOKIE_NAME = 'qrflow_access';
export const REFRESH_COOKIE_NAME = 'qrflow_refresh';

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const cookieToken = req.cookies?.[ACCESS_COOKIE_NAME] as string | undefined;
    const authHeader = req.headers.authorization;
    const bearerToken =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : undefined;

    const token = cookieToken || bearerToken;
    if (!token) {
      return next(Errors.unauthorized());
    }

    let payload: AccessTokenPayload;
    try {
      payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
    } catch {
      return next(Errors.unauthorized('Session expired or invalid'));
    }

    if (payload.type !== 'access' || !payload.sub || !payload.sid || !payload.bid) {
      return next(Errors.unauthorized('Invalid authentication token'));
    }

    const sessionObjectId = parseObjectId(payload.sid, 'session');
    const userObjectId = parseObjectId(payload.sub, 'user');

    const session = await Session.findOne({
      _id: sessionObjectId,
      userId: userObjectId,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    });

    if (!session) {
      return next(Errors.unauthorized('Session is no longer active'));
    }

    const user = await User.findById(userObjectId).select(
      'email fullName isPlatformAdmin modulePermissions',
    );
    if (!user) {
      return next(Errors.unauthorized('User account not found'));
    }

    const requestedBusinessIdRaw =
      (req.headers['x-business-id'] as string | undefined) ||
      session.activeBusinessId?.toString() ||
      payload.bid;

    const businessObjectId = parseObjectId(requestedBusinessIdRaw, 'businessId');

    const membership = await BusinessMembership.findOne({
      userId: user._id,
      businessId: businessObjectId,
    });

    if (!membership) {
      return next(Errors.forbidden('No access to the selected business'));
    }

    const business = await Business.findOne({
      _id: businessObjectId,
      archivedAt: null,
    }).select('_id');

    if (!business) {
      return next(Errors.forbidden('No access to the selected business'));
    }

    const isPlatformAdmin = Boolean(user.isPlatformAdmin);
    const resAv = Boolean(user.modulePermissions?.booking_resavenue);
    const manualBk = Boolean(user.modulePermissions?.booking_manual);
    const modulePermissions: ModulePermissions = isPlatformAdmin
      ? {
          whatsapp: true,
          booking: true,
          booking_resavenue: true,
          booking_manual: true,
          food_order: true,
          room_query: true,
        }
      : {
          whatsapp: Boolean(user.modulePermissions?.whatsapp),
          booking: Boolean(user.modulePermissions?.booking || resAv || manualBk),
          booking_resavenue: resAv,
          booking_manual: manualBk,
          food_order: Boolean(user.modulePermissions?.food_order),
          room_query: Boolean(user.modulePermissions?.room_query),
        };

    req.auth = {
      userId: user.id,
      sessionId: session.id,
      email: user.email,
      fullName: user.fullName,
      businessId: business.id,
      role: membership.role,
      isPlatformAdmin,
      modulePermissions,
    };

    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...roles: MembershipRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) {
      return next(Errors.unauthorized());
    }
    if (!roles.includes(req.auth.role)) {
      return next(Errors.forbidden('Insufficient permissions for this action'));
    }
    next();
  };
}

export function requireModule(module: AppModule) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) {
      return next(Errors.unauthorized());
    }
    if (req.auth.isPlatformAdmin || req.auth.modulePermissions[module]) {
      return next();
    }
    return next(
      Errors.forbidden(
        `Access to the ${module} module is locked. Request access from your Overview dashboard.`,
      ),
    );
  };
}

export function requirePlatformAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!req.auth) {
    return next(Errors.unauthorized());
  }
  if (!req.auth.isPlatformAdmin) {
    return next(Errors.forbidden('Owner admin access is required'));
  }
  next();
}

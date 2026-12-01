import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Errors } from '../utils/errors.js';
import { MembershipRole } from '../types/enums.js';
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

    const user = await User.findById(userObjectId).select('email fullName');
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

    req.auth = {
      userId: user.id,
      sessionId: session.id,
      email: user.email,
      fullName: user.fullName,
      businessId: business.id,
      role: membership.role,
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

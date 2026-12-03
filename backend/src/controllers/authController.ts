import type { Request, Response } from 'express';
import { env } from '../config/env.js';
import { Errors } from '../utils/errors.js';
import { ACCESS_COOKIE_NAME, REFRESH_COOKIE_NAME } from '../middleware/auth.js';
import * as authService from '../services/authService.js';
import { sanitizeText } from '../utils/sanitize.js';
import { recordAudit } from '../services/auditService.js';
import { Business, BusinessMembership, parseObjectId } from '../models/index.js';

function setAuthCookies(
  res: Response,
  tokens: { accessToken: string; refreshToken?: string },
) {
  const sameSiteMode: 'none' | 'lax' = env.isProduction ? 'none' : 'lax';

  res.cookie(ACCESS_COOKIE_NAME, tokens.accessToken, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: sameSiteMode,
    path: '/',
    maxAge: 15 * 60 * 1000,
  });

  if (tokens.refreshToken) {
    res.cookie(REFRESH_COOKIE_NAME, tokens.refreshToken, {
      httpOnly: true,
      secure: env.isProduction,
      sameSite: sameSiteMode,
      path: '/api/auth',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
  }
}

function clearAuthCookies(res: Response) {
  const sameSiteMode: 'none' | 'lax' = env.isProduction ? 'none' : 'lax';
  res.clearCookie(ACCESS_COOKIE_NAME, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: sameSiteMode,
    path: '/',
  });
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: sameSiteMode,
    path: '/api/auth',
  });
}

export async function register(req: Request, res: Response) {
  const result = await authService.registerOwner({
    ...req.body,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });
  setAuthCookies(res, result.tokens);
  res.status(201).json({
    user: result.user,
    activeBusiness: result.activeBusiness,
  });
}

export async function login(req: Request, res: Response) {
  const result = await authService.loginUser({
    ...req.body,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });
  setAuthCookies(res, result.tokens);
  res.json({
    user: result.user,
    activeBusiness: result.activeBusiness,
    businesses: result.businesses,
  });
}

export async function refresh(req: Request, res: Response) {
  const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  if (!refreshToken) {
    throw Errors.unauthorized('Refresh session missing');
  }
  const tokens = await authService.rotateRefreshToken(refreshToken, req.ip);
  setAuthCookies(res, tokens);
  res.json({ refreshed: true });
}

export async function logout(req: Request, res: Response) {
  if (req.auth) {
    await authService.logoutSession(req.auth.sessionId, req.auth.userId, req.ip);
  }
  clearAuthCookies(res);
  res.json({ loggedOut: true });
}

export async function revokeAllSessions(req: Request, res: Response) {
  await authService.revokeAllUserSessions(req.auth!.userId);
  clearAuthCookies(res);
  res.json({ revoked: true });
}

export async function forgotPassword(req: Request, res: Response) {
  await authService.requestPasswordReset(req.body.email, req.ip);
  res.json({
    message: 'If an account exists for that email, a password reset link has been sent.',
  });
}

export async function resetPassword(req: Request, res: Response) {
  await authService.resetPasswordWithToken(req.body.token, req.body.password, req.ip);
  clearAuthCookies(res);
  res.json({ message: 'Password updated successfully. Please sign in again.' });
}

export async function verifyEmail(req: Request, res: Response) {
  await authService.verifyEmailWithToken(req.body.token, req.ip);
  res.json({ message: 'Email address verified successfully.' });
}

export async function me(req: Request, res: Response) {
  const profile = await authService.getCurrentUserProfile(
    req.auth!.userId,
    req.auth!.businessId,
  );
  res.json(profile);
}

export async function switchBusiness(req: Request, res: Response) {
  const result = await authService.switchActiveBusiness(
    req.auth!.userId,
    req.auth!.sessionId,
    req.body.businessId,
  );
  setAuthCookies(res, { accessToken: result.accessToken });
  res.json({ activeBusiness: result.business });
}

export async function createBusiness(req: Request, res: Response) {
  const result = await authService.createAdditionalBusiness(
    req.auth!.userId,
    req.auth!.sessionId,
    req.body,
  );
  setAuthCookies(res, { accessToken: result.accessToken });
  res.status(201).json({ business: result.business });
}

export async function updateCurrentBusiness(req: Request, res: Response) {
  const data = req.body;
  const bizObjId = parseObjectId(req.auth!.businessId, 'businessId');
  const updates: Record<string, unknown> = {};

  if (data.name !== undefined) updates.name = sanitizeText(data.name);
  if (data.category !== undefined) updates.category = data.category;
  if (data.brandColor !== undefined) updates.brandColor = data.brandColor;
  if (data.accentColor !== undefined) updates.accentColor = data.accentColor;
  if (data.timezone !== undefined) updates.timezone = data.timezone;
  if (data.retentionDays !== undefined) updates.retentionDays = data.retentionDays;
  if (data.privacyNotice !== undefined) {
    updates.privacyNotice = data.privacyNotice ? sanitizeText(data.privacyNotice) : null;
  }

  const updated = await Business.findByIdAndUpdate(
    bizObjId,
    { $set: updates },
    { new: true },
  );

  await recordAudit({
    businessId: req.auth!.businessId,
    userId: req.auth!.userId,
    action: 'BUSINESS_SETTINGS_UPDATED',
    resourceType: 'Business',
    resourceId: req.auth!.businessId,
    ipAddress: req.ip,
  });

  res.json({ business: updated ? updated.toJSON() : null });
}

export async function listTeamMembers(req: Request, res: Response) {
  const bizObjId = parseObjectId(req.auth!.businessId, 'businessId');
  const members = await BusinessMembership.find({ businessId: bizObjId })
    .sort({ createdAt: 1 })
    .populate({ path: 'userId', select: 'email fullName lastLoginAt' });

  res.json({
    members: members
      .filter((m) => Boolean(m.userId))
      .map((m) => {
        const u = m.userId as any;
        return {
          id: m.id,
          userId: u.id,
          email: u.email,
          fullName: u.fullName,
          role: m.role,
          lastLoginAt: u.lastLoginAt,
        };
      }),
  });
}

export async function addTeamMember(req: Request, res: Response) {
  const member = await authService.addBusinessStaffMember(
    req.auth!.businessId,
    req.auth!.userId,
    req.body,
  );
  res.status(201).json({ member });
}

export async function googleLoginStatus(_req: Request, res: Response) {
  res.json({ enabled: env.googleConfigured });
}

export async function googleLoginStart(req: Request, res: Response) {
  const { authUrl, nonce } = await authService.createGoogleLoginUrl();
  res.cookie(authService.GOOGLE_AUTH_STATE_COOKIE, nonce, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: env.isProduction ? 'none' : 'lax',
    path: '/api/auth/google/callback',
    maxAge: 10 * 60 * 1000,
  });

  if (req.query.mode === 'json') {
    return res.json({ authUrl });
  }
  res.redirect(authUrl);
}

export async function googleLoginCallback(req: Request, res: Response) {
  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const state = typeof req.query.state === 'string' ? req.query.state : '';
  const error = typeof req.query.error === 'string' ? req.query.error : '';

  if (error) {
    return res.redirect(`${env.APP_URL}/login?authError=${encodeURIComponent(error)}`);
  }
  if (!code || !state) {
    return res.redirect(
      `${env.APP_URL}/login?authError=${encodeURIComponent('Missing Google Sign-In callback parameters')}`,
    );
  }

  const cookieNonce = req.cookies?.[authService.GOOGLE_AUTH_STATE_COOKIE] as string | undefined;
  res.clearCookie(authService.GOOGLE_AUTH_STATE_COOKIE, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: env.isProduction ? 'none' : 'lax',
    path: '/api/auth/google/callback',
  });

  try {
    const result = await authService.handleGoogleLoginCallback({
      code,
      state,
      cookieNonce,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    const exchangeCode = await authService.createGoogleAuthExchangeCode(
      result.user.id,
      result.activeBusiness.id,
    );
    return res.redirect(`${env.APP_URL}/login?googleCode=${encodeURIComponent(exchangeCode)}`);
  } catch (err: any) {
    const oauthErr = err?.response?.data?.error;
    const oauthDesc = err?.response?.data?.error_description;
    const message =
      oauthDesc || oauthErr || (err instanceof Error ? err.message : 'Google Sign-In failed');
    return res.redirect(`${env.APP_URL}/login?authError=${encodeURIComponent(String(message))}`);
  }
}

export async function googleLoginExchange(req: Request, res: Response) {
  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
  if (!code) {
    throw Errors.badRequest('Missing Google sign-in exchange code');
  }
  const result = await authService.exchangeGoogleAuthCode({
    code,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });
  setAuthCookies(res, result.tokens);
  res.json({
    user: result.user,
    activeBusiness: result.activeBusiness,
    businesses: result.businesses,
  });
}

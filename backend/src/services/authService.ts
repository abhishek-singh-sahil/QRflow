import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { google } from 'googleapis';
import { env } from '../config/env.js';
import { runInTransaction } from '../config/database.js';
import { Errors } from '../utils/errors.js';
import {
  createPkcePair,
  generateRandomToken,
  sha256,
  signHmac,
  verifyHmac,
} from '../utils/crypto.js';
import { sanitizeText, slugify } from '../utils/sanitize.js';
import { BusinessCategory, MembershipRole } from '../types/enums.js';
import {
  Business,
  BusinessMembership,
  EmailVerificationToken,
  OAuthState,
  PasswordResetToken,
  Session,
  User,
  parseObjectId,
} from '../models/index.js';
import { recordAudit } from './auditService.js';
import { sendEmail } from './emailService.js';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;
const ACCESS_TTL_SECONDS = 15 * 60;
const REFRESH_TTL_DAYS = 7;

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
}

async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

function signAccessToken(userId: string, sessionId: string, businessId: string): string {
  return jwt.sign(
    {
      sub: userId,
      sid: sessionId,
      bid: businessId,
      type: 'access',
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: ACCESS_TTL_SECONDS },
  );
}

async function createUniqueSlug(businessName: string): Promise<string> {
  const base = slugify(businessName);
  const existing = await Business.findOne({ slug: base }).select('_id');
  if (!existing) return base;
  return `${base}-${generateRandomToken(4).toLowerCase()}`;
}

function formatUserPayload(user: {
  id: string;
  email: string;
  fullName: string;
  emailVerifiedAt: Date | null;
  isPlatformAdmin?: boolean;
  modulePermissions?: {
    whatsapp?: boolean;
    booking?: boolean;
    booking_resavenue?: boolean;
    booking_manual?: boolean;
    food_order?: boolean;
    room_query?: boolean;
  };
}) {
  const isPlatformAdmin = Boolean(user.isPlatformAdmin);
  const resAv = Boolean(user.modulePermissions?.booking_resavenue);
  const manualBk = Boolean(user.modulePermissions?.booking_manual);
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    emailVerified: Boolean(user.emailVerifiedAt),
    isPlatformAdmin,
    modulePermissions: isPlatformAdmin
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
        },
  };
}

export async function registerOwner(input: {
  fullName: string;
  email: string;
  password: string;
  businessName: string;
  businessCategory: BusinessCategory;
  timezone: string;
  ipAddress?: string;
  userAgent?: string;
}) {
  const existing = await User.findOne({ email: input.email }).select('_id');
  if (existing) {
    throw Errors.conflict('An account with this email already exists');
  }

  const passwordHash = await hashPassword(input.password);
  const slug = await createUniqueSlug(input.businessName);
  const verificationRaw = generateRandomToken(32);
  const verificationHash = sha256(verificationRaw);
  const refreshRaw = generateRandomToken(48);
  const refreshHash = sha256(refreshRaw);

  const result = await runInTransaction(async (tx) => {
    const [user] = await User.create(
      [
        {
          email: input.email,
          passwordHash,
          fullName: sanitizeText(input.fullName),
        },
      ],
      { session: tx },
    );

    const [business] = await Business.create(
      [
        {
          name: sanitizeText(input.businessName),
          slug,
          category: input.businessCategory,
          timezone: input.timezone,
        },
      ],
      { session: tx },
    );

    await BusinessMembership.create(
      [
        {
          userId: user!._id,
          businessId: business!._id,
          role: MembershipRole.OWNER,
        },
      ],
      { session: tx },
    );

    await EmailVerificationToken.create(
      [
        {
          userId: user!._id,
          tokenHash: verificationHash,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      ],
      { session: tx },
    );

    const [sessionDoc] = await Session.create(
      [
        {
          userId: user!._id,
          activeBusinessId: business!._id,
          refreshTokenHash: refreshHash,
          ipAddress: input.ipAddress ?? null,
          userAgent: input.userAgent?.slice(0, 255) ?? null,
          expiresAt: new Date(Date.now() + REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000),
        },
      ],
      { session: tx },
    );

    return { user: user!, business: business!, session: sessionDoc! };
  });

  const verifyUrl = `${env.APP_URL}/verify-email?token=${encodeURIComponent(verificationRaw)}`;
  await sendEmail({
    to: result.user.email,
    subject: 'Verify your QRFlow account',
    text: `Welcome to QRFlow. Verify your email address: ${verifyUrl}`,
    html: `<p>Welcome to QRFlow.</p><p>Verify your email address by visiting: <a href="${verifyUrl}">${verifyUrl}</a></p>`,
    meta: { verificationToken: verificationRaw },
  });

  await recordAudit({
    businessId: result.business.id,
    userId: result.user.id,
    action: 'AUTH_REGISTER',
    resourceType: 'User',
    resourceId: result.user.id,
    ipAddress: input.ipAddress,
  });

  const accessToken = signAccessToken(
    result.user.id,
    result.session.id,
    result.business.id,
  );

  return {
    user: formatUserPayload(result.user),
    activeBusiness: {
      id: result.business.id,
      name: result.business.name,
      slug: result.business.slug,
      category: result.business.category,
      role: MembershipRole.OWNER,
    },
    tokens: {
      accessToken,
      refreshToken: refreshRaw,
      expiresInSeconds: ACCESS_TTL_SECONDS,
    } as TokenPair,
  };
}

export async function loginUser(input: {
  email: string;
  password: string;
  ipAddress?: string;
  userAgent?: string;
}) {
  const user = await User.findOne({ email: input.email });
  if (!user) {
    throw Errors.unauthorized('Invalid email or password');
  }

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    throw Errors.tooManyRequests(
      'Account temporarily locked due to repeated failed login attempts. Try again later.',
      'ACCOUNT_LOCKED',
    );
  }

  if (!user.passwordHash) {
    throw Errors.unauthorized('This account uses Google Sign-In. Please continue with Google.');
  }

  const valid = await verifyPassword(user.passwordHash, input.password);
  if (!valid) {
    const nextFailures = user.failedLoginAttempts + 1;
    const shouldLock = nextFailures >= MAX_FAILED_ATTEMPTS;
    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          failedLoginAttempts: nextFailures,
          lockedUntil: shouldLock
            ? new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000)
            : null,
        },
      },
    );

    await recordAudit({
      userId: user.id,
      action: shouldLock ? 'AUTH_LOCKOUT' : 'AUTH_LOGIN_FAILED',
      resourceType: 'User',
      resourceId: user.id,
      ipAddress: input.ipAddress,
    });

    if (shouldLock) {
      throw Errors.tooManyRequests(
        'Account temporarily locked due to repeated failed login attempts. Try again later.',
        'ACCOUNT_LOCKED',
      );
    }
    throw Errors.unauthorized('Invalid email or password');
  }

  const memberships = await BusinessMembership.find({ userId: user._id })
    .sort({ createdAt: 1 })
    .populate({ path: 'businessId', match: { archivedAt: null } });

  const activeMemberships = memberships.filter((m) => Boolean(m.businessId));
  const primaryMembership = activeMemberships[0];
  if (!primaryMembership) {
    throw Errors.forbidden('No active business associated with this account');
  }

  const primaryBiz = primaryMembership.businessId as unknown as {
    id: string;
    _id: any;
    name: string;
    slug: string;
    category: BusinessCategory;
    logoUrl: string | null;
    brandColor: string;
  };

  const refreshRaw = generateRandomToken(48);
  const refreshHash = sha256(refreshRaw);

  const sessionDoc = await runInTransaction(async (tx) => {
    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          failedLoginAttempts: 0,
          lockedUntil: null,
          lastLoginAt: new Date(),
        },
      },
      { session: tx },
    );

    const [createdSession] = await Session.create(
      [
        {
          userId: user._id,
          activeBusinessId: primaryBiz._id,
          refreshTokenHash: refreshHash,
          ipAddress: input.ipAddress ?? null,
          userAgent: input.userAgent?.slice(0, 255) ?? null,
          expiresAt: new Date(Date.now() + REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000),
        },
      ],
      { session: tx },
    );

    return createdSession!;
  });

  await recordAudit({
    businessId: primaryBiz.id,
    userId: user.id,
    action: 'AUTH_LOGIN',
    resourceType: 'Session',
    resourceId: sessionDoc.id,
    ipAddress: input.ipAddress,
  });

  const accessToken = signAccessToken(user.id, sessionDoc.id, primaryBiz.id);

  return {
    user: formatUserPayload(user),
    activeBusiness: {
      id: primaryBiz.id,
      name: primaryBiz.name,
      slug: primaryBiz.slug,
      category: primaryBiz.category,
      logoUrl: primaryBiz.logoUrl,
      brandColor: primaryBiz.brandColor,
      role: primaryMembership.role,
    },
    businesses: activeMemberships.map((m) => {
      const b = m.businessId as unknown as {
        id: string;
        name: string;
        slug: string;
        category: BusinessCategory;
      };
      return {
        id: b.id,
        name: b.name,
        slug: b.slug,
        category: b.category,
        role: m.role,
      };
    }),
    tokens: {
      accessToken,
      refreshToken: refreshRaw,
      expiresInSeconds: ACCESS_TTL_SECONDS,
    } as TokenPair,
  };
}

export async function rotateRefreshToken(refreshRaw: string, ipAddress?: string) {
  const tokenHash = sha256(refreshRaw);
  const sessionDoc = await Session.findOne({ refreshTokenHash: tokenHash });

  if (!sessionDoc) {
    throw Errors.unauthorized('Invalid refresh session');
  }

  // Token reuse detection: revoke all sessions for this user
  if (sessionDoc.revokedAt) {
    await Session.updateMany(
      { userId: sessionDoc.userId, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
    await recordAudit({
      userId: sessionDoc.userId.toString(),
      action: 'AUTH_REFRESH_TOKEN_REUSE_DETECTED',
      resourceType: 'User',
      resourceId: sessionDoc.userId.toString(),
      ipAddress,
    });
    throw Errors.unauthorized('Session invalidated for security');
  }

  if (sessionDoc.expiresAt <= new Date()) {
    throw Errors.unauthorized('Session expired');
  }

  const memberships = await BusinessMembership.find({ userId: sessionDoc.userId }).populate({
    path: 'businessId',
    match: { archivedAt: null },
  });
  const activeMemberships = memberships.filter((m) => Boolean(m.businessId));

  const chosen =
    activeMemberships.find(
      (m) => m.businessId && String((m.businessId as any)._id) === sessionDoc.activeBusinessId?.toString(),
    ) ?? activeMemberships[0];

  if (!chosen) {
    throw Errors.forbidden('No active business membership');
  }

  const businessId = String((chosen.businessId as any)._id);
  const nextRefreshRaw = generateRandomToken(48);
  const nextRefreshHash = sha256(nextRefreshRaw);

  const newSession = await runInTransaction(async (tx) => {
    await Session.updateOne(
      { _id: sessionDoc._id },
      { $set: { revokedAt: new Date() } },
      { session: tx },
    );

    const [created] = await Session.create(
      [
        {
          userId: sessionDoc.userId,
          activeBusinessId: parseObjectId(businessId, 'businessId'),
          refreshTokenHash: nextRefreshHash,
          ipAddress: ipAddress ?? sessionDoc.ipAddress,
          userAgent: sessionDoc.userAgent,
          expiresAt: new Date(Date.now() + REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000),
        },
      ],
      { session: tx },
    );

    return created!;
  });

  const accessToken = signAccessToken(
    sessionDoc.userId.toString(),
    newSession.id,
    businessId,
  );

  return {
    accessToken,
    refreshToken: nextRefreshRaw,
    expiresInSeconds: ACCESS_TTL_SECONDS,
  } as TokenPair;
}

export async function logoutSession(sessionId: string, userId: string, ipAddress?: string) {
  await Session.updateMany(
    {
      _id: parseObjectId(sessionId, 'sessionId'),
      userId: parseObjectId(userId, 'userId'),
      revokedAt: null,
    },
    { $set: { revokedAt: new Date() } },
  );
  await recordAudit({
    userId,
    action: 'AUTH_LOGOUT',
    resourceType: 'Session',
    resourceId: sessionId,
    ipAddress,
  });
}

export async function revokeAllUserSessions(userId: string) {
  await Session.updateMany(
    { userId: parseObjectId(userId, 'userId'), revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );
}

export async function requestPasswordReset(email: string, ipAddress?: string) {
  const user = await User.findOne({ email });
  if (!user) {
    return;
  }

  const rawToken = generateRandomToken(32);
  const tokenHash = sha256(rawToken);

  await PasswordResetToken.create({
    userId: user._id,
    tokenHash,
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  });

  const resetUrl = `${env.APP_URL}/reset-password?token=${encodeURIComponent(rawToken)}`;
  await sendEmail({
    to: user.email,
    subject: 'Reset your QRFlow password',
    text: `Reset your password using this single-use link (valid for 1 hour): ${resetUrl}`,
    html: `<p>Reset your password using this single-use link (valid for 1 hour): <a href="${resetUrl}">${resetUrl}</a></p>`,
    meta: { resetToken: rawToken },
  });

  await recordAudit({
    userId: user.id,
    action: 'AUTH_PASSWORD_RESET_REQUEST',
    resourceType: 'User',
    resourceId: user.id,
    ipAddress,
  });
}

export async function resetPasswordWithToken(
  rawToken: string,
  newPassword: string,
  ipAddress?: string,
) {
  const tokenHash = sha256(rawToken);
  const record = await PasswordResetToken.findOne({ tokenHash });

  if (!record || record.usedAt || record.expiresAt <= new Date()) {
    throw Errors.badRequest(
      'Password reset token is invalid or expired',
      undefined,
      'INVALID_TOKEN',
    );
  }

  const passwordHash = await hashPassword(newPassword);

  await runInTransaction(async (tx) => {
    await PasswordResetToken.updateOne(
      { _id: record._id },
      { $set: { usedAt: new Date() } },
      { session: tx },
    );

    await User.updateOne(
      { _id: record.userId },
      {
        $set: {
          passwordHash,
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      },
      { session: tx },
    );

    await Session.updateMany(
      { userId: record.userId, revokedAt: null },
      { $set: { revokedAt: new Date() } },
      { session: tx },
    );
  });

  await recordAudit({
    userId: record.userId.toString(),
    action: 'AUTH_PASSWORD_RESET_COMPLETE',
    resourceType: 'User',
    resourceId: record.userId.toString(),
    ipAddress,
  });
}

export async function verifyEmailWithToken(rawToken: string, ipAddress?: string) {
  const tokenHash = sha256(rawToken);
  const record = await EmailVerificationToken.findOne({ tokenHash });

  if (!record || record.usedAt || record.expiresAt <= new Date()) {
    throw Errors.badRequest(
      'Verification token is invalid or expired',
      undefined,
      'INVALID_TOKEN',
    );
  }

  await runInTransaction(async (tx) => {
    await EmailVerificationToken.updateOne(
      { _id: record._id },
      { $set: { usedAt: new Date() } },
      { session: tx },
    );

    await User.updateOne(
      { _id: record.userId },
      { $set: { emailVerifiedAt: new Date() } },
      { session: tx },
    );
  });

  await recordAudit({
    userId: record.userId.toString(),
    action: 'AUTH_EMAIL_VERIFIED',
    resourceType: 'User',
    resourceId: record.userId.toString(),
    ipAddress,
  });
}

export async function getCurrentUserProfile(userId: string, activeBusinessId: string) {
  const user = await User.findById(parseObjectId(userId, 'userId')).select(
    'email fullName emailVerifiedAt isPlatformAdmin modulePermissions createdAt',
  );
  if (!user) throw Errors.notFound('User not found');

  const memberships = await BusinessMembership.find({ userId: user._id })
    .sort({ createdAt: 1 })
    .populate({ path: 'businessId', match: { archivedAt: null } });

  const valid = memberships.filter((m) => Boolean(m.businessId));
  const active =
    valid.find((m) => String((m.businessId as any)._id) === activeBusinessId) ?? valid[0];

  if (!active) throw Errors.forbidden('No active business');

  const activeBiz = active.businessId as any;

  return {
    user: formatUserPayload(user),
    activeBusiness: {
      id: activeBiz.id,
      name: activeBiz.name,
      slug: activeBiz.slug,
      category: activeBiz.category,
      logoUrl: activeBiz.logoUrl,
      brandColor: activeBiz.brandColor,
      accentColor: activeBiz.accentColor,
      timezone: activeBiz.timezone,
      retentionDays: activeBiz.retentionDays,
      privacyNotice: activeBiz.privacyNotice,
      role: active.role,
    },
    businesses: valid.map((m) => {
      const b = m.businessId as any;
      return {
        id: b.id,
        name: b.name,
        slug: b.slug,
        category: b.category,
        role: m.role,
      };
    }),
  };
}

export async function switchActiveBusiness(
  userId: string,
  sessionId: string,
  businessId: string,
) {
  const userObjId = parseObjectId(userId, 'userId');
  const bizObjId = parseObjectId(businessId, 'businessId');

  const membership = await BusinessMembership.findOne({
    userId: userObjId,
    businessId: bizObjId,
  });
  if (!membership) {
    throw Errors.forbidden('Access denied to requested business');
  }

  const business = await Business.findOne({ _id: bizObjId, archivedAt: null });
  if (!business) {
    throw Errors.forbidden('Access denied to requested business');
  }

  await Session.updateOne(
    { _id: parseObjectId(sessionId, 'sessionId') },
    { $set: { activeBusinessId: business._id } },
  );

  const accessToken = signAccessToken(userId, sessionId, business.id);
  return {
    accessToken,
    business: {
      id: business.id,
      name: business.name,
      slug: business.slug,
      category: business.category,
      logoUrl: business.logoUrl,
      brandColor: business.brandColor,
      role: membership.role,
    },
  };
}

export async function createAdditionalBusiness(
  userId: string,
  sessionId: string,
  input: { name: string; category: BusinessCategory; timezone: string },
) {
  const slug = await createUniqueSlug(input.name);
  const userObjId = parseObjectId(userId, 'userId');
  const sessionObjId = parseObjectId(sessionId, 'sessionId');

  const business = await runInTransaction(async (tx) => {
    const [created] = await Business.create(
      [
        {
          name: sanitizeText(input.name),
          slug,
          category: input.category,
          timezone: input.timezone,
        },
      ],
      { session: tx },
    );

    await BusinessMembership.create(
      [
        {
          userId: userObjId,
          businessId: created!._id,
          role: MembershipRole.OWNER,
        },
      ],
      { session: tx },
    );

    await Session.updateOne(
      { _id: sessionObjId },
      { $set: { activeBusinessId: created!._id } },
      { session: tx },
    );

    return created!;
  });

  const accessToken = signAccessToken(userId, sessionId, business.id);
  return { business: business.toJSON(), accessToken };
}

export async function addBusinessStaffMember(
  businessId: string,
  actorUserId: string,
  input: { fullName: string; email: string; password: string; role: MembershipRole },
) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const existingUser = await User.findOne({ email: input.email });
  let targetUser = existingUser;

  if (existingUser) {
    const existingMember = await BusinessMembership.findOne({
      userId: existingUser._id,
      businessId: bizObjId,
    });
    if (existingMember) {
      throw Errors.conflict('User is already a member of this business');
    }
  } else {
    const passwordHash = await hashPassword(input.password);
    targetUser = await User.create({
      email: input.email,
      fullName: sanitizeText(input.fullName),
      passwordHash,
    });
  }

  const membership = await BusinessMembership.create({
    userId: targetUser!._id,
    businessId: bizObjId,
    role: input.role,
  });

  await recordAudit({
    businessId,
    userId: actorUserId,
    action: 'TEAM_MEMBER_ADDED',
    resourceType: 'BusinessMembership',
    resourceId: membership.id,
    metadata: { role: input.role },
  });

  return {
    id: membership.id,
    userId: targetUser!.id,
    email: targetUser!.email,
    fullName: targetUser!.fullName,
    role: membership.role,
  };
}

export const GOOGLE_AUTH_STATE_COOKIE = 'qrflow_auth_oauth_state';

interface GoogleAuthStatePayload {
  nonce: string;
  codeVerifier: string;
  exp: number;
}

export type GoogleCodeExchanger = (params: {
  code: string;
  codeVerifier: string;
}) => Promise<{
  googleId: string;
  email: string;
  emailVerified: boolean;
  fullName: string;
}>;

let customGoogleCodeExchanger: GoogleCodeExchanger | null = null;

export function setGoogleAuthCodeExchanger(fn: GoogleCodeExchanger | null) {
  customGoogleCodeExchanger = fn;
}

function getGoogleLoginRedirectUri(): string {
  return `${env.API_URL}/api/auth/google/callback`;
}

function createGoogleAuthOAuthClient() {
  if (!env.googleConfigured) {
    throw Errors.badRequest(
      'Google Sign-In is not configured on this server.',
      undefined,
      'GOOGLE_NOT_CONFIGURED',
    );
  }
  return new google.auth.OAuth2(
    env.GOOGLE_CLIENT_ID,
    env.GOOGLE_CLIENT_SECRET,
    getGoogleLoginRedirectUri(),
  );
}

export async function createGoogleLoginUrl() {
  const oauth2Client = createGoogleAuthOAuthClient();
  const { codeVerifier, codeChallenge } = createPkcePair();
  const nonce = generateRandomToken(16);
  const exp = Date.now() + 10 * 60 * 1000;

  await OAuthState.create({
    nonceHash: sha256(nonce),
    userId: null,
    businessId: null,
    expiresAt: new Date(exp),
  });

  const payload: GoogleAuthStatePayload = { nonce, codeVerifier, exp };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signHmac(encoded, env.COOKIE_SECRET);
  const state = `${encoded}.${sig}`;

  const authUrl = oauth2Client.generateAuthUrl({
    access_type: 'online',
    prompt: 'select_account',
    scope: ['openid', 'email', 'profile'],
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256' as any,
  });

  return { authUrl, nonce };
}

export async function handleGoogleLoginCallback(params: {
  code: string;
  state: string;
  cookieNonce?: string;
  ipAddress?: string;
  userAgent?: string;
}) {
  const parts = params.state.split('.');
  if (parts.length !== 2) {
    throw Errors.badRequest('Invalid Google OAuth state format');
  }
  const [encoded, sig] = parts as [string, string];
  if (!verifyHmac(encoded, sig, env.COOKIE_SECRET)) {
    throw Errors.forbidden('Google OAuth state signature failed');
  }

  let payload: GoogleAuthStatePayload;
  try {
    payload = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as GoogleAuthStatePayload;
  } catch {
    throw Errors.badRequest('Malformed Google OAuth state payload');
  }

  if (payload.exp < Date.now()) {
    throw Errors.badRequest('Google Sign-In session expired. Please try again.');
  }

  if (params.cookieNonce && params.cookieNonce !== payload.nonce) {
    throw Errors.forbidden('Google OAuth CSRF check failed');
  }

  const consumed = await OAuthState.findOneAndDelete({
    nonceHash: sha256(payload.nonce),
    expiresAt: { $gt: new Date() },
  });
  if (!consumed) {
    throw Errors.forbidden('Google Sign-In session expired or already used. Please try again.');
  }

  let profile: {
    googleId: string;
    email: string;
    emailVerified: boolean;
    fullName: string;
  };

  if (customGoogleCodeExchanger) {
    profile = await customGoogleCodeExchanger({
      code: params.code,
      codeVerifier: payload.codeVerifier,
    });
  } else {
    const oauth2Client = createGoogleAuthOAuthClient();
    const { tokens } = await oauth2Client.getToken({
      code: params.code,
      codeVerifier: payload.codeVerifier,
    });
    if (!tokens.id_token) {
      throw Errors.badRequest('Google did not return an identity token');
    }
    const ticket = await oauth2Client.verifyIdToken({
      idToken: tokens.id_token,
      audience: env.GOOGLE_CLIENT_ID,
    });
    const idPayload = ticket.getPayload();
    if (!idPayload?.sub || !idPayload.email) {
      throw Errors.badRequest('Unable to read Google account profile');
    }
    profile = {
      googleId: idPayload.sub,
      email: idPayload.email.toLowerCase().trim(),
      emailVerified: Boolean(idPayload.email_verified),
      fullName: sanitizeText(idPayload.name || idPayload.email.split('@')[0] || 'QRFlow User'),
    };
  }

  if (!profile.emailVerified) {
    throw Errors.forbidden('Your Google email address must be verified before signing in.');
  }

  const cleanEmail = profile.email.toLowerCase().trim();
  const cleanName = sanitizeText(profile.fullName) || 'QRFlow User';

  let existingUser = await User.findOne({
    $or: [{ googleId: profile.googleId }, { email: cleanEmail }],
  });

  let isNewUser = false;
  let activeBusinessDoc: any = null;
  let activeRole: MembershipRole = MembershipRole.OWNER;
  const refreshRaw = generateRandomToken(48);
  const refreshHash = sha256(refreshRaw);
  let sessionId = '';

  if (existingUser) {
    await User.updateOne(
      { _id: existingUser._id },
      {
        $set: {
          googleId: profile.googleId,
          emailVerifiedAt: existingUser.emailVerifiedAt ?? new Date(),
          failedLoginAttempts: 0,
          lockedUntil: null,
          lastLoginAt: new Date(),
        },
      },
    );

    const memberships = await BusinessMembership.find({ userId: existingUser._id })
      .sort({ createdAt: 1 })
      .populate('businessId');

    const activeMembership = memberships.find((m) => {
      const b = m.businessId as any;
      return b && !b.archivedAt;
    });

    if (activeMembership) {
      activeBusinessDoc = activeMembership.businessId as any;
      activeRole = activeMembership.role;
    } else {
      const firstName = cleanName.split(/\s+/)[0] || 'My';
      const bizName = `${firstName}'s Workspace`;
      const slug = await createUniqueSlug(bizName);
      activeBusinessDoc = await Business.create({
        name: bizName,
        slug,
        category: BusinessCategory.HOSPITALITY,
        timezone: 'Asia/Kolkata',
      });
      await BusinessMembership.create({
        userId: existingUser._id,
        businessId: activeBusinessDoc._id,
        role: MembershipRole.OWNER,
      });
    }

    const sessionDoc = await Session.create({
      userId: existingUser._id,
      activeBusinessId: activeBusinessDoc._id,
      refreshTokenHash: refreshHash,
      ipAddress: params.ipAddress ?? null,
      userAgent: params.userAgent?.slice(0, 255) ?? null,
      expiresAt: new Date(Date.now() + REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000),
    });
    sessionId = sessionDoc.id;
  } else {
    isNewUser = true;
    const firstName = cleanName.split(/\s+/)[0] || 'My';
    const bizName = `${firstName}'s Workspace`;
    const slug = await createUniqueSlug(bizName);

    const created = await runInTransaction(async (tx) => {
      const [u] = await User.create(
        [
          {
            email: cleanEmail,
            googleId: profile.googleId,
            passwordHash: null,
            fullName: cleanName,
            emailVerifiedAt: new Date(),
            lastLoginAt: new Date(),
          },
        ],
        { session: tx },
      );

      const [biz] = await Business.create(
        [
          {
            name: bizName,
            slug,
            category: BusinessCategory.HOSPITALITY,
            timezone: 'Asia/Kolkata',
          },
        ],
        { session: tx },
      );

      await BusinessMembership.create(
        [
          {
            userId: u!._id,
            businessId: biz!._id,
            role: MembershipRole.OWNER,
          },
        ],
        { session: tx },
      );

      const [sess] = await Session.create(
        [
          {
            userId: u!._id,
            activeBusinessId: biz!._id,
            refreshTokenHash: refreshHash,
            ipAddress: params.ipAddress ?? null,
            userAgent: params.userAgent?.slice(0, 255) ?? null,
            expiresAt: new Date(Date.now() + REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000),
          },
        ],
        { session: tx },
      );

      return { user: u!, business: biz!, session: sess! };
    });

    existingUser = created.user;
    activeBusinessDoc = created.business;
    sessionId = created.session.id;
  }

  await recordAudit({
    businessId: activeBusinessDoc.id,
    userId: existingUser.id,
    action: isNewUser ? 'AUTH_GOOGLE_REGISTER' : 'AUTH_GOOGLE_LOGIN',
    resourceType: 'User',
    resourceId: existingUser.id,
    ipAddress: params.ipAddress,
  });

  const accessToken = signAccessToken(existingUser.id, sessionId, activeBusinessDoc.id);

  return {
    isNewUser,
    user: {
      id: existingUser.id,
      email: existingUser.email,
      fullName: existingUser.fullName,
      emailVerified: true,
    },
    activeBusiness: {
      id: activeBusinessDoc.id,
      name: activeBusinessDoc.name,
      slug: activeBusinessDoc.slug,
      category: activeBusinessDoc.category,
      role: activeRole,
    },
    tokens: {
      accessToken,
      refreshToken: refreshRaw,
      expiresInSeconds: ACCESS_TTL_SECONDS,
    } as TokenPair,
  };
}

export async function createGoogleAuthExchangeCode(
  userId: string,
  businessId: string,
): Promise<string> {
  const rawCode = generateRandomToken(32);
  await OAuthState.create({
    nonceHash: sha256(rawCode),
    userId: parseObjectId(userId, 'userId'),
    businessId: parseObjectId(businessId, 'businessId'),
    expiresAt: new Date(Date.now() + 2 * 60 * 1000),
  });
  return rawCode;
}

export async function exchangeGoogleAuthCode(params: {
  code: string;
  ipAddress?: string;
  userAgent?: string;
}) {
  const consumed = await OAuthState.findOneAndDelete({
    nonceHash: sha256(params.code),
    userId: { $ne: null },
    businessId: { $ne: null },
    expiresAt: { $gt: new Date() },
  });
  if (!consumed || !consumed.userId || !consumed.businessId) {
    throw Errors.unauthorized('Google Sign-In session expired. Please try again.');
  }

  const [user, business, memberships] = await Promise.all([
    User.findById(consumed.userId),
    Business.findOne({ _id: consumed.businessId, archivedAt: null }),
    BusinessMembership.find({ userId: consumed.userId }).populate('businessId'),
  ]);

  if (!user || !business) {
    throw Errors.unauthorized('Account or workspace not found');
  }

  const businesses = memberships
    .filter((m) => {
      const b = m.businessId as any;
      return b && !b.archivedAt;
    })
    .map((m) => {
      const b = m.businessId as any;
      return {
        id: b.id,
        name: b.name,
        slug: b.slug,
        category: b.category,
        role: m.role,
      };
    });

  const activeEntry =
    businesses.find((b) => b.id === business.id) ?? {
      id: business.id,
      name: business.name,
      slug: business.slug,
      category: business.category,
      role: MembershipRole.OWNER,
    };

  const refreshRaw = generateRandomToken(48);
  const refreshHash = sha256(refreshRaw);
  const sessionDoc = await Session.create({
    userId: user._id,
    activeBusinessId: business._id,
    refreshTokenHash: refreshHash,
    ipAddress: params.ipAddress ?? null,
    userAgent: params.userAgent?.slice(0, 255) ?? null,
    expiresAt: new Date(Date.now() + REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000),
  });

  const accessToken = signAccessToken(user.id, sessionDoc.id, business.id);

  return {
    user: formatUserPayload(user),
    activeBusiness: activeEntry,
    businesses,
    tokens: {
      accessToken,
      refreshToken: refreshRaw,
      expiresInSeconds: ACCESS_TTL_SECONDS,
    } as TokenPair,
  };
}

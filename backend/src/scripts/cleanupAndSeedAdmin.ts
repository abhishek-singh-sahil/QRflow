import 'dotenv/config';
import argon2 from 'argon2';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import {
  AuditLog,
  Business,
  BusinessLocation,
  BusinessMembership,
  EmailVerificationToken,
  Form,
  GoogleIntegration,
  ModuleAccessRequest,
  OAuthState,
  PasswordResetToken,
  PaymentConfig,
  PaymentSubmission,
  QRCode,
  Session,
  SpreadsheetConnection,
  Submission,
  SyncJob,
  User,
  WhatsAppConfig,
  WhatsAppLead,
} from '../models/index.js';
import { BusinessCategory, MembershipRole } from '../types/enums.js';

const OWNER_EMAIL = 'abhishek2026jmt@gmail.com';
const OWNER_PASSWORD = process.env.ADMIN_SEED_PASSWORD || 'Admin@QRFlow2026';

async function main() {
  await connectDatabase();

  let owner = await User.findOne({ email: OWNER_EMAIL });
  const passwordHash = await argon2.hash(OWNER_PASSWORD, { type: argon2.argon2id });

  if (!owner) {
    owner = await User.create({
      email: OWNER_EMAIL,
      fullName: 'Abhishek Singh',
      passwordHash,
      emailVerifiedAt: new Date(),
      isPlatformAdmin: true,
      modulePermissions: {
        whatsapp: true,
        booking: true,
        booking_resavenue: true,
        booking_manual: true,
        food_order: true,
        room_query: true,
      },
    });

    const biz = await Business.create({
      name: 'QRFlow Owner Workspace',
      slug: `qrflow-owner-${Date.now().toString(36)}`,
      category: BusinessCategory.HOSPITALITY,
    });

    await BusinessMembership.create({
      userId: owner._id,
      businessId: biz._id,
      role: MembershipRole.OWNER,
    });
    console.log(`Created owner admin user ${OWNER_EMAIL} and default workspace.`);
  } else {
    owner.passwordHash = passwordHash;
    owner.emailVerifiedAt = owner.emailVerifiedAt ?? new Date();
    owner.isPlatformAdmin = true;
    owner.modulePermissions = {
      whatsapp: true,
      booking: true,
      booking_resavenue: true,
      booking_manual: true,
      food_order: true,
      room_query: true,
    };
    owner.failedLoginAttempts = 0;
    owner.lockedUntil = null;
    owner.markModified('modulePermissions');
    await owner.save();
    console.log(`Updated existing owner admin user ${OWNER_EMAIL}.`);
  }

  const memberships = await BusinessMembership.find({ userId: owner._id }).lean();
  const keepBusinessIds = memberships.map((m) => m.businessId);

  const deletedResults = {
    users: (await User.deleteMany({ _id: { $ne: owner._id } })).deletedCount,
    businesses: (await Business.deleteMany({ _id: { $nin: keepBusinessIds } })).deletedCount,
    memberships: (await BusinessMembership.deleteMany({ userId: { $ne: owner._id } })).deletedCount,
    locations: (await BusinessLocation.deleteMany({ businessId: { $nin: keepBusinessIds } })).deletedCount,
    forms: (await Form.deleteMany({ businessId: { $nin: keepBusinessIds } })).deletedCount,
    qrCodes: (await QRCode.deleteMany({ businessId: { $nin: keepBusinessIds } })).deletedCount,
    submissions: (await Submission.deleteMany({ businessId: { $nin: keepBusinessIds } })).deletedCount,
    googleIntegrations: (await GoogleIntegration.deleteMany({ businessId: { $nin: keepBusinessIds } })).deletedCount,
    spreadsheetConnections: (await SpreadsheetConnection.deleteMany({ businessId: { $nin: keepBusinessIds } })).deletedCount,
    syncJobs: (await SyncJob.deleteMany({ businessId: { $nin: keepBusinessIds } })).deletedCount,
    auditLogs: (await AuditLog.deleteMany({ businessId: { $nin: keepBusinessIds } })).deletedCount,
    paymentConfigs: (await PaymentConfig.deleteMany({ businessId: { $nin: keepBusinessIds } })).deletedCount,
    paymentSubmissions: (await PaymentSubmission.deleteMany({ businessId: { $nin: keepBusinessIds } })).deletedCount,
    whatsAppConfigs: (await WhatsAppConfig.deleteMany({ businessId: { $nin: keepBusinessIds } })).deletedCount,
    whatsAppLeads: (await WhatsAppLead.deleteMany({ businessId: { $nin: keepBusinessIds } })).deletedCount,
    accessRequests: (await ModuleAccessRequest.deleteMany({ userId: { $ne: owner._id } })).deletedCount,
    sessions: (await Session.deleteMany({ userId: { $ne: owner._id } })).deletedCount,
    oauthStates: (await OAuthState.deleteMany({ userId: { $ne: owner._id } })).deletedCount,
    emailTokens: (await EmailVerificationToken.deleteMany({ userId: { $ne: owner._id } })).deletedCount,
    resetTokens: (await PasswordResetToken.deleteMany({ userId: { $ne: owner._id } })).deletedCount,
  };

  console.log('Database cleanup & owner admin seed completed:');
  console.log(JSON.stringify({ keptOwnerEmail: OWNER_EMAIL, keptBusinesses: keepBusinessIds.length, deletedResults }, null, 2));

  await disconnectDatabase();
}

main().catch(async (err) => {
  console.error('Cleanup & seed failed:', err);
  await disconnectDatabase().catch(() => undefined);
  process.exit(1);
});

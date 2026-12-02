import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { connectDatabase, disconnectDatabase } from '../../src/config/database.js';
import * as models from '../../src/models/index.js';

let replSet: MongoMemoryReplSet | null = null;

export async function startTestDatabase(): Promise<string> {
  process.env.NODE_ENV = 'test';

  if (!replSet) {
    replSet = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: 'wiredTiger' },
    });
  }

  const uri = replSet.getUri('qrflow_test');
  process.env.MONGODB_URI = uri;
  await connectDatabase(uri);

  // Ensure indexes (including unique partial indexes) are created before tests run
  await Promise.all([
    models.User.init(),
    models.EmailVerificationToken.init(),
    models.PasswordResetToken.init(),
    models.Business.init(),
    models.BusinessMembership.init(),
    models.BusinessLocation.init(),
    models.Session.init(),
    models.Form.init(),
    models.QRCode.init(),
    models.Submission.init(),
    models.GoogleIntegration.init(),
    models.SpreadsheetConnection.init(),
    models.SyncJob.init(),
    models.AuditLog.init(),
    models.OAuthState.init(),
    models.PaymentConfig.init(),
    models.PaymentSubmission.init(),
    models.WhatsAppConfig.init(),
    models.WhatsAppLead.init(),
  ]);

  return uri;
}

export async function resetDatabaseData(): Promise<void> {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key]!.deleteMany({});
  }
}

export async function stopTestDatabase(): Promise<void> {
  await disconnectDatabase();
  if (replSet) {
    await replSet.stop();
    replSet = null;
  }
}

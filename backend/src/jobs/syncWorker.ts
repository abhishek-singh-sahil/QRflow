import cron, { type ScheduledTask } from 'node-cron';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { runInTransaction } from '../config/database.js';
import { GoogleIntegrationStatus, SyncJobStatus, SyncStatus } from '../types/enums.js';
import {
  Form,
  GoogleIntegration,
  SpreadsheetConnection,
  Submission,
  SyncJob,
  parseObjectId,
} from '../models/index.js';
import { appendRowToGoogleSheet, type SheetAppendInput } from '../integrations/googleSheets.js';
import { processPendingPaymentSyncs } from '../services/paymentService.js';
import { processPendingWhatsAppSyncs, processScheduledWhatsAppReplies } from '../services/whatsappService.js';
import { processScheduledPrintJobs } from '../services/receptionAutomationService.js';

export type SheetsAppendFn = (input: SheetAppendInput) => Promise<{ alreadyPresent: boolean }>;

let customAppendAdapter: SheetsAppendFn | null = null;
let timerHandle: NodeJS.Timeout | null = null;
let printCronHandle: ScheduledTask | null = null;
let isRunning = false;
let rerunRequested = false;

export function setSheetsAppendAdapter(fn: SheetsAppendFn | null) {
  customAppendAdapter = fn;
}

export function categorizeSyncError(err: unknown): {
  category: string;
  message: string;
  isRevoked: boolean;
} {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();

  if (
    lower.includes('invalid_grant') ||
    lower.includes('revoked') ||
    lower.includes('token has been expired')
  ) {
    return {
      category: 'TOKEN_REVOKED',
      message: 'Google OAuth authorization expired or was revoked. Reconnect Google account.',
      isRevoked: true,
    };
  }
  if (lower.includes('429') || lower.includes('rate limit') || lower.includes('quota')) {
    return {
      category: 'RATE_LIMITED',
      message: 'Google Sheets API rate limit reached. Retrying automatically.',
      isRevoked: false,
    };
  }
  if (lower.includes('403') || lower.includes('permission')) {
    return {
      category: 'PERMISSION_DENIED',
      message: 'Insufficient permission to write to the connected spreadsheet.',
      isRevoked: false,
    };
  }
  if (lower.includes('404') || lower.includes('not found')) {
    return {
      category: 'SPREADSHEET_NOT_FOUND',
      message: 'Target Google spreadsheet or tab was not found.',
      isRevoked: false,
    };
  }
  if (
    lower.includes('econnreset') ||
    lower.includes('etimedout') ||
    lower.includes('network') ||
    lower.includes('503') ||
    lower.includes('500')
  ) {
    return {
      category: 'NETWORK_ERROR',
      message: 'Temporary Google API network or service unavailability.',
      isRevoked: false,
    };
  }

  return {
    category: 'SYNC_ERROR',
    message: 'Google Sheets synchronization failed temporarily.',
    isRevoked: false,
  };
}

export function computeNextRetryDelayMs(retryCount: number): number {
  const baseMs = 5000;
  const maxMs = 30 * 60 * 1000;
  const exponential = Math.min(maxMs, baseMs * Math.pow(2, retryCount));
  const jitter = Math.floor(Math.random() * 2000);
  return exponential + jitter;
}

export function formatSubmissionForSheet(
  submission: {
    id: string;
    submittedAt: Date;
    locationLabel: string | null;
    answers: Record<string, unknown>;
  },
  fields: Array<{ key: string; label: string }>,
): { headers: string[]; rowValues: Array<string | number | boolean> } {
  const headers = ['Submission ID', 'Submitted At', 'Location', ...fields.map((f) => f.label)];
  const answers = submission.answers ?? {};

  const rowValues: Array<string | number | boolean> = [
    submission.id,
    submission.submittedAt.toISOString(),
    submission.locationLabel ?? '',
    ...fields.map((f) => {
      const val = answers[f.key];
      if (val === undefined || val === null) return '';
      if (Array.isArray(val)) return val.join(', ');
      if (typeof val === 'boolean') return val ? 'Yes' : 'No';
      return String(val);
    }),
  ];

  return { headers, rowValues };
}

export async function processSyncJobById(jobId: string): Promise<boolean> {
  const jobObjId = parseObjectId(jobId, 'jobId');
  const now = new Date();

  const claimed = await SyncJob.findOneAndUpdate(
    {
      _id: jobObjId,
      status: { $in: [SyncJobStatus.PENDING, SyncJobStatus.FAILED] },
    },
    {
      $set: {
        status: SyncJobStatus.PROCESSING,
        lastAttemptAt: now,
      },
    },
    { new: true },
  );

  if (!claimed) return false;

  const [submission, conn] = await Promise.all([
    Submission.findById(claimed.submissionId),
    SpreadsheetConnection.findById(claimed.spreadsheetConnectionId),
  ]);

  if (!submission || !conn || !conn.isActive) {
    await SyncJob.updateOne(
      { _id: claimed._id },
      {
        $set: {
          status: SyncJobStatus.DEAD_LETTER,
          errorCategory: 'CONNECTION_INACTIVE',
          lastErrorMessage: 'Spreadsheet connection is inactive',
        },
      },
    );
    return false;
  }

  const form = await Form.findById(conn.formId);
  const fields = [...(form?.fields ?? [])]
    .sort((a, b) => a.order - b.order)
    .map((f) => ({ key: f.key, label: f.label }));

  const { headers, rowValues } = formatSubmissionForSheet(
    {
      id: submission.id,
      submittedAt: submission.submittedAt,
      locationLabel: submission.locationLabel,
      answers: submission.answers,
    },
    fields,
  );

  const appendFn = customAppendAdapter ?? appendRowToGoogleSheet;

  try {
    await appendFn({
      businessId: claimed.businessId.toString(),
      spreadsheetId: conn.spreadsheetId,
      sheetName: conn.sheetName,
      submissionId: submission.id,
      headers,
      rowValues,
      headerSynced: conn.headerSynced,
    });

    await runInTransaction(async (tx) => {
      await SyncJob.updateOne(
        { _id: claimed._id },
        {
          $set: {
            status: SyncJobStatus.SYNCED,
            syncedAt: new Date(),
            errorCategory: null,
            lastErrorMessage: null,
          },
        },
        { session: tx },
      );

      await Submission.updateOne(
        { _id: submission._id },
        { $set: { syncStatus: SyncStatus.SYNCED } },
        { session: tx },
      );

      await SpreadsheetConnection.updateOne(
        { _id: conn._id },
        { $set: { headerSynced: true } },
        { session: tx },
      );
    });

    return true;
  } catch (err) {
    const categorized = categorizeSyncError(err);
    const nextRetryCount = claimed.retryCount + 1;
    const deadLetter = nextRetryCount >= claimed.maxRetries;

    await runInTransaction(async (tx) => {
      await SyncJob.updateOne(
        { _id: claimed._id },
        {
          $set: {
            status: deadLetter ? SyncJobStatus.DEAD_LETTER : SyncJobStatus.FAILED,
            retryCount: nextRetryCount,
            nextRunAt: new Date(Date.now() + computeNextRetryDelayMs(nextRetryCount)),
            errorCategory: categorized.category,
            lastErrorMessage: categorized.message,
          },
        },
        { session: tx },
      );

      await Submission.updateOne(
        { _id: submission._id },
        { $set: { syncStatus: SyncStatus.FAILED } },
        { session: tx },
      );

      if (categorized.isRevoked) {
        await GoogleIntegration.updateMany(
          { businessId: claimed.businessId },
          {
            $set: {
              status: GoogleIntegrationStatus.REVOKED,
              lastError: categorized.message,
            },
          },
          { session: tx },
        );
      }
    });

    logger.warn(
      { jobId: claimed.id, category: categorized.category, retryCount: nextRetryCount },
      'Google Sheets sync job failed',
    );
    return false;
  }
}

export async function processDueSyncJobs(limit = 20): Promise<number> {
  if (isRunning) {
    rerunRequested = true;
    return 0;
  }
  isRunning = true;
  let processed = 0;

  try {
    do {
      rerunRequested = false;
      const dueJobs = await SyncJob.find({
        status: { $in: [SyncJobStatus.PENDING, SyncJobStatus.FAILED] },
        nextRunAt: { $lte: new Date() },
      })
        .sort({ nextRunAt: 1 })
        .limit(limit)
        .select('_id');

      for (const job of dueJobs) {
        await processSyncJobById(job.id);
        processed++;
      }

      try {
        processed += await processPendingPaymentSyncs(limit);
      } catch (err) {
        logger.warn({ err }, 'Pending payment sheet sync cycle failed');
      }

      try {
        processed += await processPendingWhatsAppSyncs(limit);
      } catch (err) {
        logger.warn({ err }, 'Pending WhatsApp sheet sync cycle failed');
      }
    } while (rerunRequested);
  } finally {
    isRunning = false;
  }

  return processed;
}

export function kickSyncWorker(): void {
  if (env.isTest) return;
  setImmediate(() => {
    void processDueSyncJobs().catch((err) => {
      logger.error({ err }, 'Sync worker cycle failed');
    });
  });
}

export function startSyncWorker(): void {
  if (timerHandle || env.isTest) return;
  timerHandle = setInterval(() => {
    void processDueSyncJobs().catch((err) => {
      logger.error({ err }, 'Sync worker interval failed');
    });
  }, env.SYNC_WORKER_INTERVAL_MS);

  if (!printCronHandle) {
    printCronHandle = cron.schedule('*/15 * * * * *', () => {
      void processScheduledPrintJobs().catch((err) => {
        logger.error({ err }, 'Scheduled print cron failed');
      });
      void processScheduledWhatsAppReplies().catch((err) => {
        logger.error({ err }, 'Scheduled WhatsApp reply cron failed');
      });
    });
  }
}

export function stopSyncWorker(): void {
  if (timerHandle) {
    clearInterval(timerHandle);
    timerHandle = null;
  }
  if (printCronHandle) {
    printCronHandle.stop();
    printCronHandle = null;
  }
}

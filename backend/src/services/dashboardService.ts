import { FormStatus, SyncJobStatus, SyncStatus } from '../types/enums.js';
import {
  Form,
  GoogleIntegration,
  QRCode,
  SpreadsheetConnection,
  Submission,
  SyncJob,
  parseObjectId,
} from '../models/index.js';

export async function getDashboardStats(businessId: string) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const publishedFormsDocs = await Form.find({
    businessId: bizObjId,
    archivedAt: null,
    status: FormStatus.PUBLISHED,
  }).select('_id');
  const publishedFormIds = publishedFormsDocs.map((f) => f._id);

  const [
    totalForms,
    publishedForms,
    totalSubmissions,
    submissionsToday,
    activeQrCodes,
    pendingSyncs,
    failedSyncs,
    syncedCount,
    googleIntegration,
    recentFormsDocs,
    recentSubmissionsDocs,
  ] = await Promise.all([
    Form.countDocuments({ businessId: bizObjId, archivedAt: null }),
    Form.countDocuments({
      businessId: bizObjId,
      archivedAt: null,
      status: FormStatus.PUBLISHED,
    }),
    Submission.countDocuments({ businessId: bizObjId, archivedAt: null }),
    Submission.countDocuments({
      businessId: bizObjId,
      archivedAt: null,
      submittedAt: { $gte: startOfToday },
    }),
    QRCode.countDocuments({
      businessId: bizObjId,
      isActive: true,
      formId: { $in: publishedFormIds },
    }),
    SyncJob.countDocuments({
      businessId: bizObjId,
      status: { $in: [SyncJobStatus.PENDING, SyncJobStatus.PROCESSING] },
    }),
    SyncJob.countDocuments({
      businessId: bizObjId,
      status: { $in: [SyncJobStatus.FAILED, SyncJobStatus.DEAD_LETTER] },
    }),
    Submission.countDocuments({
      businessId: bizObjId,
      archivedAt: null,
      syncStatus: SyncStatus.SYNCED,
    }),
    GoogleIntegration.findOne({ businessId: bizObjId }).select(
      'status googleAccountEmail lastError updatedAt',
    ),
    Form.find({ businessId: bizObjId, archivedAt: null })
      .sort({ updatedAt: -1 })
      .limit(5),
    Submission.find({ businessId: bizObjId, archivedAt: null })
      .sort({ submittedAt: -1 })
      .limit(6)
      .populate({ path: 'formId', select: 'title' }),
  ]);

  const recentFormIds = recentFormsDocs.map((f) => f._id);
  const [formSubCounts, formQrCounts, formConns] = await Promise.all([
    Submission.aggregate<{ _id: any; count: number }>([
      { $match: { businessId: bizObjId, formId: { $in: recentFormIds } } },
      { $group: { _id: '$formId', count: { $sum: 1 } } },
    ]),
    QRCode.aggregate<{ _id: any; count: number }>([
      { $match: { businessId: bizObjId, formId: { $in: recentFormIds } } },
      { $group: { _id: '$formId', count: { $sum: 1 } } },
    ]),
    SpreadsheetConnection.find({ businessId: bizObjId, formId: { $in: recentFormIds } }).select(
      'formId spreadsheetTitle sheetName',
    ),
  ]);

  const subMap = new Map(formSubCounts.map((s) => [String(s._id), s.count]));
  const qrMap = new Map(formQrCounts.map((q) => [String(q._id), q.count]));
  const connMap = new Map(formConns.map((c) => [c.formId.toString(), c.toJSON()]));

  const recentForms = recentFormsDocs.map((f) => ({
    ...f.toJSON(),
    _count: {
      submissions: subMap.get(f.id) ?? 0,
      qrCodes: qrMap.get(f.id) ?? 0,
    },
    spreadsheetConnection: connMap.get(f.id) ?? null,
  }));

  const recentSubmissions = recentSubmissionsDocs.map((s) => {
    const json = s.toJSON() as any;
    const populatedForm = s.formId as unknown as { id?: string; title?: string } | null;
    json.form =
      populatedForm && typeof populatedForm === 'object' && 'title' in populatedForm
        ? { id: populatedForm.id, title: populatedForm.title }
        : null;
    return json;
  });

  return {
    stats: {
      totalForms,
      publishedForms,
      totalSubmissions,
      submissionsToday,
      activeQrCodes,
      sync: {
        pending: pendingSyncs,
        failed: failedSyncs,
        synced: syncedCount,
      },
    },
    googleIntegration: googleIntegration
      ? {
          connected: googleIntegration.status === 'CONNECTED',
          status: googleIntegration.status,
          email: googleIntegration.googleAccountEmail,
          lastError: googleIntegration.lastError,
        }
      : {
          connected: false,
          status: 'DISCONNECTED',
          email: null,
          lastError: null,
        },
    recentForms,
    recentSubmissions,
  };
}

export async function getSubmissionActivity(businessId: string, days = 14) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const clampedDays = Math.min(Math.max(days, 7), 90);
  const startDate = new Date();
  startDate.setHours(0, 0, 0, 0);
  startDate.setDate(startDate.getDate() - (clampedDays - 1));

  const submissions = await Submission.find({
    businessId: bizObjId,
    archivedAt: null,
    submittedAt: { $gte: startDate },
  }).select('submittedAt');

  const countByDay = new Map<string, number>();
  for (let i = 0; i < clampedDays; i++) {
    const d = new Date(startDate);
    d.setDate(startDate.getDate() + i);
    countByDay.set(d.toISOString().slice(0, 10), 0);
  }

  for (const sub of submissions) {
    const key = sub.submittedAt.toISOString().slice(0, 10);
    countByDay.set(key, (countByDay.get(key) ?? 0) + 1);
  }

  return Array.from(countByDay.entries()).map(([date, count]) => ({
    date,
    count,
  }));
}

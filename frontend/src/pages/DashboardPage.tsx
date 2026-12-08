import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Plus,
  FileSpreadsheet,
  QrCode,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Lock,
  Clock,
  IndianRupee,
  MessageSquare,
  Send,
  Phone,
} from 'lucide-react';
import { apiRequest } from '../services/apiClient';
import { useAuth } from '../hooks/useAuth';
import { Button, Card, Badge, SkeletonDashboard } from '../components/ui';
import type {
  FormRecord,
  ModuleAccessRequestRecord,
  ModuleKey,
  ModulePermissions,
  SubmissionRecord,
} from '../types';

interface DashboardStatsResponse {
  stats: {
    totalForms: number;
    publishedForms: number;
    totalSubmissions: number;
    submissionsToday: number;
    activeQrCodes: number;
    sync: {
      pending: number;
      failed: number;
      synced: number;
    };
  };
  googleIntegration: {
    connected: boolean;
    status: string;
    email: string | null;
    lastError: string | null;
  };
  recentForms: FormRecord[];
  recentSubmissions: SubmissionRecord[];
}

interface AccessStatusResponse {
  modulePermissions: ModulePermissions;
  isPlatformAdmin: boolean;
  latestByModule: Partial<Record<ModuleKey, ModuleAccessRequestRecord>>;
}

const MODULE_CARDS: Array<{
  key: ModuleKey;
  title: string;
  subtitle: string;
  route: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    key: 'form',
    title: 'Forms & QR Model',
    subtitle:
      'Create custom QR forms, table/room QR cards, and sync guest submissions to Google Sheets.',
    route: '/forms',
    icon: FileSpreadsheet,
  },
  {
    key: 'payment',
    title: 'QR Payments Model',
    subtitle:
      'Collect customer name & mobile before launching their UPI app with zero gateway fees.',
    route: '/payments',
    icon: IndianRupee,
  },
  {
    key: 'whatsapp',
    title: 'WhatsApp QR Model',
    subtitle:
      'Capture direct WhatsApp chat leads via QR scan and log them automatically to Sheets.',
    route: '/whatsapp',
    icon: MessageSquare,
  },
];

export default function DashboardPage() {
  const { user, activeBusiness, hasModuleAccess, refreshProfile } = useAuth();
  const queryClient = useQueryClient();
  const [notes, setNotes] = useState<Partial<Record<ModuleKey, string>>>({});
  const [requestingModule, setRequestingModule] = useState<ModuleKey | null>(null);
  const [requestFeedback, setRequestFeedback] = useState<string | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);

  const formUnlocked = hasModuleAccess('form');

  const accessQuery = useQuery({
    queryKey: ['my-access-requests', user?.id],
    queryFn: () => apiRequest<AccessStatusResponse>('/access/my-requests'),
    enabled: Boolean(user?.id),
  });

  const statsQuery = useQuery({
    queryKey: ['dashboard-stats', activeBusiness?.id],
    queryFn: () => apiRequest<DashboardStatsResponse>('/dashboard/stats'),
    enabled: Boolean(activeBusiness?.id),
  });

  const activityQuery = useQuery({
    queryKey: ['dashboard-activity', activeBusiness?.id],
    queryFn: () =>
      apiRequest<{ activity: Array<{ date: string; count: number }> }>(
        '/dashboard/activity?days=14',
      ),
    enabled: Boolean(activeBusiness?.id) && formUnlocked,
  });

  const requestMutation = useMutation({
    mutationFn: async (module: ModuleKey) => {
      setRequestingModule(module);
      setRequestError(null);
      setRequestFeedback(null);
      return apiRequest('/access/request', {
        method: 'POST',
        body: JSON.stringify({
          module,
          note: notes[module]?.trim() || undefined,
        }),
      });
    },
    onSuccess: (_data, module) => {
      setRequestFeedback(
        `Access request for ${MODULE_CARDS.find((m) => m.key === module)?.title} sent to the owner for approval.`,
      );
      setNotes((prev) => ({ ...prev, [module]: '' }));
      void queryClient.invalidateQueries({ queryKey: ['my-access-requests'] });
      void refreshProfile();
    },
    onError: (err: any) => {
      setRequestError(err?.message || 'Could not submit access request.');
    },
    onSettled: () => {
      setRequestingModule(null);
    },
  });

  if (statsQuery.isLoading || accessQuery.isLoading) {
    return <SkeletonDashboard />;
  }

  const todayStr = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const data = statsQuery.data;
  const activity = activityQuery.data?.activity ?? [];
  const maxCount = Math.max(1, ...activity.map((a) => a.count));
  const latestByModule = accessQuery.data?.latestByModule ?? {};
  const allUnlocked =
    hasModuleAccess('form') && hasModuleAccess('payment') && hasModuleAccess('whatsapp');

  return (
    <div className="space-y-8">
      {/* Top Greeting Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#D4C0A5] pb-5">
        <div>
          <p className="text-xs uppercase tracking-[0.15em] text-[#958273] font-medium">
            {todayStr}
          </p>
          <h1 className="font-editorial text-3xl font-semibold text-[#34251E] mt-1">
            Welcome back, {user?.fullName?.split(' ')[0]}
          </h1>
          <p className="text-sm text-[#49352A]/80 mt-0.5">
            {activeBusiness?.name} · Workspace Overview
          </p>
        </div>

        <div className="flex items-center gap-2">
          {user?.isPlatformAdmin && (
            <Link to="/admin">
              <Button variant="secondary">Owner Admin Panel</Button>
            </Link>
          )}
          {formUnlocked && (
            <Link to="/forms?create=true">
              <Button>
                <Plus className="w-4 h-4" />
                Create New Form
              </Button>
            </Link>
          )}
        </div>
      </div>

      {/* Module Access Cards (shown prominently when any model is locked, or compactly if all unlocked) */}
      {!allUnlocked && (
        <section className="space-y-4">
          <div>
            <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
              Request Access to QRFlow Data Models
            </h2>
            <p className="text-sm text-[#958273] mt-0.5">
              Choose which customer-capture models you want enabled for your business. Once approved by the owner, they appear in your sidebar automatically.
            </p>
          </div>

          <Card className="p-5 sm:p-6 bg-[#34251E] text-[#F7F3EC] border-[#49352A] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-xs uppercase tracking-[0.16em] text-[#D4C0A5] font-semibold">
                Contact Owner for Pricing &amp; Instant Permission Grants
              </p>
              <p className="font-editorial text-2xl sm:text-3xl font-bold text-white">
                Abhishek Singh Sahil
              </p>
              <p className="text-2xl sm:text-3xl font-extrabold text-[#E8DCC8] tracking-wide tabular-nums">
                <a href="tel:+916204635073" className="hover:underline">
                  +91 6204635073
                </a>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <a
                href="tel:+916204635073"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#E8DCC8] text-[#34251E] font-semibold text-sm hover:bg-white transition-colors"
              >
                <Phone className="w-4 h-4" />
                Call Now
              </a>
              <a
                href="https://wa.me/916204635073"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#47785B] text-white font-semibold text-sm hover:bg-[#3a634b] transition-colors"
              >
                <MessageSquare className="w-4 h-4" />
                WhatsApp Owner
              </a>
            </div>
          </Card>

          {requestFeedback && (
            <div className="p-3.5 rounded-lg border border-[#47785B]/40 bg-[#47785B]/10 text-sm text-[#47785B]">
              {requestFeedback}
            </div>
          )}
          {requestError && (
            <div className="p-3.5 rounded-lg border border-[#B94A48]/40 bg-[#B94A48]/10 text-sm text-[#B94A48]">
              {requestError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {MODULE_CARDS.map((mod) => {
              const Icon = mod.icon;
              const unlocked = hasModuleAccess(mod.key);
              const latestReq = latestByModule[mod.key];
              const isPending = !unlocked && latestReq?.status === 'PENDING';
              const isRejected = !unlocked && latestReq?.status === 'REJECTED';

              return (
                <Card key={mod.key} className="p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="w-10 h-10 rounded-lg bg-[#F7F3EC] border border-[#D4C0A5] flex items-center justify-center text-[#49352A]">
                        <Icon className="w-5 h-5" />
                      </div>
                      {unlocked ? (
                        <Badge tone="success">Unlocked</Badge>
                      ) : isPending ? (
                        <Badge tone="warning">Pending Approval</Badge>
                      ) : isRejected ? (
                        <Badge tone="error">Rejected</Badge>
                      ) : (
                        <Badge tone="neutral">Locked</Badge>
                      )}
                    </div>

                    <div>
                      <h3 className="font-semibold text-[#34251E] text-base">{mod.title}</h3>
                      <p className="text-xs text-[#958273] mt-1 leading-relaxed">{mod.subtitle}</p>
                    </div>
                  </div>

                  {unlocked ? (
                    <Link to={mod.route}>
                      <Button variant="outline" className="w-full">
                        Open {mod.title.replace(' Model', '')}
                        <ArrowRight className="w-4 h-4" />
                      </Button>
                    </Link>
                  ) : isPending ? (
                    <div className="flex items-center gap-2 text-xs text-[#49352A] bg-[#F7F3EC] border border-[#D4C0A5] rounded px-3 py-2.5">
                      <Clock className="w-4 h-4 shrink-0 text-[#958273]" />
                      <span>Waiting for owner approval</span>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <input
                        type="text"
                        placeholder="Optional note (e.g. Hotel reception)"
                        value={notes[mod.key] ?? ''}
                        onChange={(e) =>
                          setNotes((prev) => ({ ...prev, [mod.key]: e.target.value }))
                        }
                        className="w-full bg-[#F7F3EC] border border-[#D4C0A5] rounded px-3 py-2 text-xs text-[#302720] placeholder-[#958273] focus:outline-none focus:border-[#49352A]"
                      />
                      <Button
                        className="w-full"
                        loading={requestingModule === mod.key}
                        loadingText="Sending request..."
                        onClick={() => requestMutation.mutate(mod.key)}
                      >
                        {isRejected ? <Send className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                        {isRejected ? 'Request Again' : 'Request Access'}
                      </Button>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </section>
      )}

      {/* Sync Warning Banner if needed */}
      {formUnlocked && data && data.stats.sync.failed > 0 && (
        <div className="p-4 rounded-lg border border-[#B94A48]/40 bg-[#B94A48]/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-sm text-[#B94A48]">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <span>
              {data.stats.sync.failed} submission(s) could not sync to Google Sheets yet. Guest entries remain safely saved in MongoDB.
            </span>
          </div>
          <Link to="/submissions?syncStatus=FAILED">
            <Button size="sm" variant="outline">
              Review Failed Syncs
            </Button>
          </Link>
        </div>
      )}

      {/* KPI Grid (only full form KPIs if Form module unlocked) */}
      {formUnlocked && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <Card className="p-5">
            <p className="text-xs text-[#958273] uppercase tracking-wider">Total Forms</p>
            <p className="text-3xl font-semibold text-[#34251E] mt-2 tabular-nums">
              {data?.stats.totalForms ?? '—'}
            </p>
            <p className="text-xs text-[#958273] mt-1">
              {data?.stats.publishedForms ?? 0} published
            </p>
          </Card>

          <Card className="p-5">
            <p className="text-xs text-[#958273] uppercase tracking-wider">Total Submissions</p>
            <p className="text-3xl font-semibold text-[#34251E] mt-2 tabular-nums">
              {data?.stats.totalSubmissions ?? '—'}
            </p>
            <p className="text-xs text-[#47785B] mt-1">
              {data?.stats.sync.synced ?? 0} synced to Sheets
            </p>
          </Card>

          <Card className="p-5">
            <p className="text-xs text-[#958273] uppercase tracking-wider">Submissions Today</p>
            <p className="text-3xl font-semibold text-[#34251E] mt-2 tabular-nums">
              {data?.stats.submissionsToday ?? '—'}
            </p>
            <p className="text-xs text-[#958273] mt-1">Since midnight</p>
          </Card>

          <Card className="p-5">
            <p className="text-xs text-[#958273] uppercase tracking-wider">Active QR Codes</p>
            <p className="text-3xl font-semibold text-[#34251E] mt-2 tabular-nums">
              {data?.stats.activeQrCodes ?? '—'}
            </p>
            <p className="text-xs text-[#958273] mt-1">Across tables &amp; rooms</p>
          </Card>

          <Card className="p-5 col-span-2 lg:col-span-1">
            <p className="text-xs text-[#958273] uppercase tracking-wider">Google Sheets</p>
            <div className="mt-2 flex items-center gap-2">
              {data?.googleIntegration.connected ? (
                <Badge tone="success">Connected</Badge>
              ) : (
                <Badge tone="warning">Not Connected</Badge>
              )}
            </div>
            <p className="text-xs text-[#958273] mt-2 truncate">
              {data?.googleIntegration.email ?? 'Connect in Settings'}
            </p>
          </Card>
        </div>
      )}

      {/* Activity Chart & Google Integration Card */}
      <div className="grid lg:grid-cols-12 gap-6">
        {formUnlocked && (
          <Card className="lg:col-span-8 p-6">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
                  14-Day Submission Activity
                </h2>
                <p className="text-xs text-[#958273]">Daily guest responses received</p>
              </div>
            </div>

            <div className="h-44 flex items-end gap-2 pt-4 border-b border-[#E8DCC8] pb-2">
              {activity.map((day) => {
                const heightPct = Math.max(4, Math.round((day.count / maxCount) * 100));
                return (
                  <div
                    key={day.date}
                    className="flex-1 flex flex-col items-center justify-end gap-1.5 h-full group"
                    title={`${day.date}: ${day.count} submissions`}
                  >
                    <span className="text-[10px] text-[#958273] opacity-0 group-hover:opacity-100 tabular-nums">
                      {day.count}
                    </span>
                    <div
                      style={{ height: `${heightPct}%` }}
                      className={`w-full rounded-t transition-colors ${
                        day.count > 0 ? 'bg-[#49352A]' : 'bg-[#E8DCC8]'
                      }`}
                    />
                  </div>
                );
              })}
            </div>
            <div className="flex justify-between text-[11px] text-[#958273] mt-2">
              <span>{activity[0]?.date ?? ''}</span>
              <span>{activity[activity.length - 1]?.date ?? ''}</span>
            </div>
          </Card>
        )}

        <Card className={`${formUnlocked ? 'lg:col-span-4' : 'lg:col-span-12'} p-6 flex flex-col justify-between`}>
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <FileSpreadsheet className="w-5 h-5 text-[#49352A]" />
              <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
                Google Sheets Sync
              </h2>
            </div>
            {data?.googleIntegration.connected ? (
              <div className="space-y-2 text-sm">
                <div className="flex items-center gap-2 text-[#47785B] font-medium">
                  <CheckCircle2 className="w-4 h-4" />
                  Connected to {data.googleIntegration.email}
                </div>
                <p className="text-xs text-[#958273]">
                  Pending queue: {data.stats.sync.pending} · Synced: {data.stats.sync.synced}
                </p>
              </div>
            ) : (
              <p className="text-sm text-[#958273]">
                Connect your Google account to automatically stream every submission into a selected or newly created spreadsheet.
              </p>
            )}
          </div>

          <Link to="/integrations" className="mt-6 block">
            <Button variant="outline" className="w-full">
              {data?.googleIntegration.connected ? 'Manage Sheets Integration' : 'Connect Google Sheets'}
              <ArrowRight className="w-4 h-4" />
            </Button>
          </Link>
        </Card>
      </div>

      {/* Recent Forms & Recent Submissions */}
      {formUnlocked && (
        <div className="grid lg:grid-cols-2 gap-6">
          <Card className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
                Recent Forms
              </h2>
              <Link to="/forms" className="text-xs font-medium text-[#49352A] hover:underline">
                View all
              </Link>
            </div>

            <div className="divide-y divide-[#E8DCC8]">
              {(data?.recentForms ?? []).length === 0 ? (
                <p className="text-sm text-[#958273] py-6">
                  No forms yet. Create your first hospitality feedback form to generate a QR code.
                </p>
              ) : (
                data?.recentForms.map((form) => (
                  <div key={form.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        to={`/forms/${form.id}/builder`}
                        className="text-sm font-medium text-[#34251E] hover:underline truncate block"
                      >
                        {form.title}
                      </Link>
                      <p className="text-xs text-[#958273]">
                        {form._count?.submissions ?? 0} submissions · {form._count?.qrCodes ?? 0} QR codes
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge tone={form.status === 'PUBLISHED' ? 'success' : 'neutral'}>
                        {form.status}
                      </Badge>
                      <Link to={`/forms/${form.id}/qr`} title="QR Studio">
                        <QrCode className="w-4 h-4 text-[#49352A]" />
                      </Link>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>

          <Card className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
                Recent Submissions
              </h2>
              <Link to="/submissions" className="text-xs font-medium text-[#49352A] hover:underline">
                View all
              </Link>
            </div>

            <div className="divide-y divide-[#E8DCC8]">
              {(data?.recentSubmissions ?? []).length === 0 ? (
                <p className="text-sm text-[#958273] py-6">
                  Guest submissions will appear here immediately after scanning a QR code.
                </p>
              ) : (
                data?.recentSubmissions.map((sub) => (
                  <div key={sub.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#34251E] truncate">
                        {sub.form?.title ?? 'Form Submission'}
                      </p>
                      <p className="text-xs text-[#958273]">
                        {sub.locationLabel ? `${sub.locationLabel} · ` : ''}
                        {new Date(sub.submittedAt).toLocaleString()}
                      </p>
                    </div>
                    <Badge
                      tone={
                        sub.syncStatus === 'SYNCED'
                          ? 'success'
                          : sub.syncStatus === 'FAILED'
                            ? 'error'
                            : 'neutral'
                      }
                    >
                      {sub.syncStatus}
                    </Badge>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

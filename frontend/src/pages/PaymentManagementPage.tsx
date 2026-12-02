import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  IndianRupee,
  Download,
  RefreshCw,
  Copy,
  Check,
  ExternalLink,
  Search,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { apiRequest, getApiBaseUrl, ApiError } from '../services/apiClient';
import { useAuth } from '../hooks/useAuth';
import { Button, Card, Input, Badge } from '../components/ui';
import type {
  PaymentConfigRecord,
  PaymentStats,
  PaymentSubmissionRecord,
} from '../types';

export default function PaymentManagementPage() {
  const { activeBusiness } = useAuth();
  const queryClient = useQueryClient();

  const [enabled, setEnabled] = useState(false);
  const [businessName, setBusinessName] = useState('');
  const [upiId, setUpiId] = useState('');
  const [upiPayeeName, setUpiPayeeName] = useState('');
  const [entryFeeAmount, setEntryFeeAmount] = useState(150);
  const [pageHeading, setPageHeading] = useState('Entry Fee Payment');
  const [pageDescription, setPageDescription] = useState('');
  const [spreadsheetIdOrUrl, setSpreadsheetIdOrUrl] = useState('');
  const [sheetName, setSheetName] = useState('Entry Payments');

  const [page, setPage] = useState(1);
  const [syncFilter, setSyncFilter] = useState('');
  const [search, setSearch] = useState('');
  const [sheetTabs, setSheetTabs] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const configQuery = useQuery({
    queryKey: ['payment-config', activeBusiness?.id],
    queryFn: () => apiRequest<{ config: PaymentConfigRecord }>('/payments/config'),
    enabled: Boolean(activeBusiness?.id),
  });

  const googleStatusQuery = useQuery({
    queryKey: ['google-status', activeBusiness?.id],
    queryFn: () => apiRequest<{ connected: boolean }>('/integrations/google/status'),
    enabled: Boolean(activeBusiness?.id),
  });

  const spreadsheetsQuery = useQuery({
    queryKey: ['google-spreadsheets', activeBusiness?.id],
    queryFn: () =>
      apiRequest<{ spreadsheets: Array<{ id: string; name: string; url: string | null }> }>(
        '/integrations/google/spreadsheets',
      ),
    enabled: Boolean(googleStatusQuery.data?.connected),
  });

  const statsQuery = useQuery({
    queryKey: ['payment-stats', activeBusiness?.id],
    queryFn: () => apiRequest<{ stats: PaymentStats }>('/payments/stats'),
    enabled: Boolean(activeBusiness?.id),
    refetchInterval: 10000,
  });

  const qs = new URLSearchParams({ page: String(page), pageSize: '15' });
  if (syncFilter) qs.set('syncStatus', syncFilter);
  if (search) qs.set('search', search);

  const submissionsQuery = useQuery({
    queryKey: ['payment-submissions', activeBusiness?.id, page, syncFilter, search],
    queryFn: () =>
      apiRequest<{
        items: PaymentSubmissionRecord[];
        pagination: { page: number; pageSize: number; total: number; totalPages: number };
      }>(`/payments/submissions?${qs.toString()}`),
    enabled: Boolean(activeBusiness?.id),
    refetchInterval: 10000,
  });

  useEffect(() => {
    const cfg = configQuery.data?.config;
    if (!cfg) return;
    setEnabled(cfg.enabled);
    setBusinessName(cfg.businessName);
    setUpiId(cfg.upiId);
    setUpiPayeeName(cfg.upiPayeeName);
    setEntryFeeAmount(cfg.entryFeeAmount);
    setPageHeading(cfg.pageHeading);
    setPageDescription(cfg.pageDescription);
    setSpreadsheetIdOrUrl(cfg.spreadsheetId ?? '');
    setSheetName(cfg.sheetName);
  }, [configQuery.data]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      await apiRequest('/payments/config', {
        method: 'PUT',
        body: JSON.stringify({
          enabled,
          businessName,
          upiId,
          upiPayeeName,
          entryFeeAmount: Number(entryFeeAmount),
          pageHeading,
          pageDescription,
          spreadsheetIdOrUrl: spreadsheetIdOrUrl.trim() || null,
          sheetName,
        }),
      });
      if (spreadsheetIdOrUrl.trim()) {
        await apiRequest('/payments/sync-unsynced', { method: 'POST' }).catch(() => undefined);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['payment-config'] }),
        queryClient.invalidateQueries({ queryKey: ['payment-submissions'] }),
        queryClient.invalidateQueries({ queryKey: ['payment-stats'] }),
      ]);
      setNotice({ type: 'success', text: 'QR Payment settings saved.' });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to save settings',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerateQr = async () => {
    setNotice(null);
    try {
      await apiRequest('/payments/qr/regenerate', { method: 'POST' });
      await queryClient.invalidateQueries({ queryKey: ['payment-config'] });
      setNotice({ type: 'success', text: 'Payment QR code regenerated.' });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to regenerate QR',
      });
    }
  };

  const handleTestSheet = async () => {
    if (!spreadsheetIdOrUrl.trim()) {
      setNotice({ type: 'error', text: 'Enter a Google Spreadsheet ID or URL first.' });
      return;
    }
    setNotice(null);
    try {
      const res = await apiRequest<{
        spreadsheetId: string;
        title: string;
        url?: string | null;
        sheets: string[];
      }>('/integrations/google/validate-spreadsheet', {
        method: 'POST',
        body: JSON.stringify({ spreadsheetIdOrUrl, sheetName }),
      });
      setNotice({
        type: 'success',
        text: `Connected to "${res.title}" — tab "${sheetName || res.sheets[0]}" is ready.`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to access spreadsheet',
      });
    }
  };

  const handleSyncAllUnsynced = async () => {
    setNotice(null);
    try {
      const res = await apiRequest<{
        totalChecked: number;
        synced: number;
        failed: number;
        lastError: string | null;
      }>('/payments/sync-unsynced', {
        method: 'POST',
        body: JSON.stringify({ includeSynced: true }),
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['payment-submissions'] }),
        queryClient.invalidateQueries({ queryKey: ['payment-stats'] }),
      ]);
      if (res.failed > 0) {
        setNotice({
          type: 'error',
          text: `Synced ${res.synced} of ${res.totalChecked} records. ${res.lastError || ''}`.trim(),
        });
      } else {
        setNotice({
          type: 'success',
          text:
            res.totalChecked === 0
              ? 'All records are already synced to Google Sheets.'
              : `Synced ${res.synced} pending record(s) to Google Sheets.`,
        });
      }
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to sync records',
      });
    }
  };

  const handleRetrySync = async (submissionId: string) => {
    setNotice(null);
    try {
      const res = await apiRequest<{ syncStatus: string; syncError: string | null }>(
        `/payments/submissions/${submissionId}/retry-sync`,
        { method: 'POST' },
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['payment-submissions'] }),
        queryClient.invalidateQueries({ queryKey: ['payment-stats'] }),
      ]);
      setNotice({
        type: res.syncStatus === 'SYNCED' ? 'success' : 'error',
        text:
          res.syncStatus === 'SYNCED'
            ? 'Synced to Google Sheets.'
            : res.syncError || 'Sync retry failed.',
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Retry failed',
      });
    }
  };

  const cfg = configQuery.data?.config;
  const stats = statsQuery.data?.stats;
  const submissions = submissionsQuery.data;

  const isOwner = activeBusiness?.role === 'OWNER';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#D4C0A5] pb-4">
        <div>
          <h1 className="font-editorial text-3xl font-semibold text-[#34251E]">
            QR Payment &amp; Data Collection
          </h1>
          <p className="text-sm text-[#958273] mt-0.5">
            Capture customer entry details before opening UPI apps and sync records in real time to Google Sheets.
          </p>
        </div>
        {cfg && (
          <Badge tone={cfg.enabled ? 'success' : 'warning'}>
            {cfg.enabled ? 'Payment QR Active' : 'Payment QR Disabled'}
          </Badge>
        )}
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded border text-sm ${
            notice.type === 'success'
              ? 'border-[#47785B]/40 bg-[#47785B]/10 text-[#47785B]'
              : 'border-[#B94A48]/40 bg-[#B94A48]/10 text-[#B94A48]'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Statistics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5">
          <p className="text-xs text-[#958273] uppercase tracking-wider">Total Submissions</p>
          <p className="text-3xl font-semibold text-[#34251E] mt-2 tabular-nums">
            {stats?.totalSubmissions ?? '—'}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-[#958273] uppercase tracking-wider">Synced to Sheets</p>
          <p className="text-3xl font-semibold text-[#47785B] mt-2 tabular-nums">
            {stats?.syncedCount ?? '—'}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-[#958273] uppercase tracking-wider">Pending / Failed Sync</p>
          <p className="text-3xl font-semibold text-[#B94A48] mt-2 tabular-nums">
            {stats?.failedSyncCount ?? '—'}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-[#958273] uppercase tracking-wider">Today&apos;s Entries</p>
          <p className="text-3xl font-semibold text-[#34251E] mt-2 tabular-nums">
            {stats?.todayEntries ?? '—'}
          </p>
        </Card>
      </div>

      {/* Config + QR Preview */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-7 p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-[#E8DCC8] pb-3">
            <div className="flex items-center gap-2">
              <IndianRupee className="w-5 h-5 text-[#49352A]" />
              <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
                UPI &amp; Entry Fee Settings
              </h2>
            </div>
            <label className="flex items-center gap-2 text-sm font-medium text-[#34251E] cursor-pointer">
              <input
                type="checkbox"
                checked={enabled}
                disabled={!isOwner}
                onChange={(e) => setEnabled(e.target.checked)}
                className="accent-[#49352A]"
              />
              Enable Payment QR
            </label>
          </div>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <Input
                label="Business Name"
                required
                disabled={!isOwner}
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
              />
              <Input
                label="Entry Fee Amount (INR ₹)"
                type="number"
                min={1}
                required
                disabled={!isOwner}
                value={entryFeeAmount}
                onChange={(e) => setEntryFeeAmount(Number(e.target.value))}
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <Input
                label="Receiving UPI ID"
                placeholder="yourbusiness@okaxis"
                disabled={!isOwner}
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
              />
              <Input
                label="UPI Payee Name"
                placeholder="Merchant Legal / Display Name"
                disabled={!isOwner}
                value={upiPayeeName}
                onChange={(e) => setUpiPayeeName(e.target.value)}
              />
            </div>

            <Input
              label="Payment Page Heading"
              disabled={!isOwner}
              value={pageHeading}
              onChange={(e) => setPageHeading(e.target.value)}
            />

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-[#34251E]">
                Payment Page Description
              </label>
              <textarea
                rows={2}
                disabled={!isOwner}
                value={pageDescription}
                onChange={(e) => setPageDescription(e.target.value)}
                className="w-full bg-white border border-[#D4C0A5] rounded px-3.5 py-2 text-sm focus:outline-none focus:border-[#49352A]"
              />
            </div>

            <div className="pt-3 border-t border-[#E8DCC8] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs uppercase tracking-wider font-semibold text-[#958273]">
                  Google Sheets Destination
                </p>
                <div className="flex items-center gap-3">
                  {cfg?.spreadsheetId && (
                    <a
                      href={
                        cfg.spreadsheetUrl ||
                        `https://docs.google.com/spreadsheets/d/${cfg.spreadsheetId}/edit`
                      }
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#47785B] underline"
                    >
                      <ExternalLink className="w-3 h-3" />
                      Open Sheet{cfg.spreadsheetTitle ? ` (${cfg.spreadsheetTitle})` : ''}
                    </a>
                  )}
                  <Link to="/integrations" className="text-xs text-[#49352A] underline">
                    Manage &amp; Test Sheets
                  </Link>
                </div>
              </div>
              {googleStatusQuery.data?.connected && (spreadsheetsQuery.data?.spreadsheets ?? []).length > 0 && (
                <select
                  value={
                    (spreadsheetsQuery.data?.spreadsheets ?? []).some(
                      (s) => s.id === spreadsheetIdOrUrl,
                    )
                      ? spreadsheetIdOrUrl
                      : ''
                  }
                  disabled={!isOwner}
                  onChange={async (e) => {
                    const id = e.target.value;
                    setSpreadsheetIdOrUrl(id);
                    if (!id) {
                      setSheetTabs([]);
                      return;
                    }
                    try {
                      const info = await apiRequest<{ sheets: string[] }>(
                        `/integrations/google/spreadsheets/${id}/tabs`,
                      );
                      setSheetTabs(info.sheets);
                      if (info.sheets[0]) setSheetName(info.sheets[0]);
                    } catch {
                      setSheetTabs([]);
                    }
                  }}
                  className="w-full bg-white border border-[#D4C0A5] rounded px-3 py-2 text-sm"
                >
                  <option value="">Pick from your Google Spreadsheets...</option>
                  {spreadsheetsQuery.data?.spreadsheets.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              )}
              <div className="grid sm:grid-cols-2 gap-3">
                <Input
                  label="Spreadsheet ID or URL"
                  placeholder="Paste Spreadsheet ID or URL"
                  disabled={!isOwner}
                  value={spreadsheetIdOrUrl}
                  onChange={(e) => setSpreadsheetIdOrUrl(e.target.value)}
                />
                {sheetTabs.length > 0 ? (
                  <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-[#34251E]">
                      Worksheet / Tab Name
                    </label>
                    <select
                      disabled={!isOwner}
                      value={sheetName}
                      onChange={(e) => setSheetName(e.target.value)}
                      className="w-full bg-white border border-[#D4C0A5] rounded px-3 py-2 text-sm"
                    >
                      {sheetTabs.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <Input
                    label="Worksheet / Tab Name"
                    disabled={!isOwner}
                    value={sheetName}
                    onChange={(e) => setSheetName(e.target.value)}
                  />
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleTestSheet()}
                >
                  Test Connection
                </Button>
                {cfg?.spreadsheetId && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleSyncAllUnsynced()}
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Sync Pending Rows
                  </Button>
                )}
              </div>
            </div>

            {isOwner && (
              <div className="flex justify-end">
                <Button type="submit" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Payment Settings'}
                </Button>
              </div>
            )}
          </form>
        </Card>

        {/* QR Preview Card */}
        <Card className="lg:col-span-5 p-6 space-y-4 text-center">
          <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
            Payment Page QR Code
          </h2>
          {cfg?.pngDataUrl && (
            <div className="bg-[#F7F3EC] p-4 rounded-lg border border-[#D4C0A5] inline-block">
              <img src={cfg.pngDataUrl} alt="Payment QR" className="w-48 h-48 mx-auto" />
            </div>
          )}

          <p className="text-xs text-[#958273] break-all">{cfg?.publicUrl}</p>

          <div className="flex flex-wrap justify-center gap-2 pt-2">
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                if (!cfg?.publicUrl) return;
                await navigator.clipboard.writeText(cfg.publicUrl);
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
              }}
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy URL'}
            </Button>

            <a
              href={`${getApiBaseUrl()}/payments/qr/download?format=png`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-[#D4C0A5] bg-white text-[#34251E] hover:bg-[#F7F3EC]"
            >
              <Download className="w-3.5 h-3.5" />
              Download PNG
            </a>

            <a
              href={`${getApiBaseUrl()}/payments/qr/download?format=svg`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-[#D4C0A5] bg-white text-[#34251E] hover:bg-[#F7F3EC]"
            >
              <Download className="w-3.5 h-3.5" />
              SVG
            </a>

            {isOwner && (
              <Button size="sm" variant="secondary" onClick={() => void handleRegenerateQr()}>
                <RefreshCw className="w-3.5 h-3.5" />
                Regenerate
              </Button>
            )}

            {cfg?.enabled && (
              <a
                href={`/pay/${cfg.publicSlug}?t=${encodeURIComponent(cfg.qrToken)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-[#49352A] text-white hover:bg-[#34251E]"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Preview Page
              </a>
            )}
          </div>
        </Card>
      </div>

      {/* Customer Entry Records Table */}
      <Card className="overflow-hidden">
        <div className="p-4 border-b border-[#E8DCC8] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
              Submitted Entry Records
            </h2>
            <p className="text-xs text-[#958273]">
              Live customer records captured and synced to Google Sheets
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-[#958273] absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search name, mobile, ref..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="bg-white border border-[#D4C0A5] rounded pl-9 pr-3 py-1.5 text-sm"
              />
            </div>
            <select
              value={syncFilter}
              onChange={(e) => {
                setSyncFilter(e.target.value);
                setPage(1);
              }}
              className="bg-white border border-[#D4C0A5] rounded px-3 py-1.5 text-sm"
            >
              <option value="">All Sync States</option>
              <option value="SYNCED">Synced</option>
              <option value="PENDING">Pending</option>
              <option value="FAILED">Failed</option>
              <option value="NOT_CONFIGURED">Not Configured</option>
            </select>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                void queryClient.invalidateQueries({ queryKey: ['payment-submissions'] });
                void queryClient.invalidateQueries({ queryKey: ['payment-stats'] });
              }}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F7F3EC] border-b border-[#D4C0A5] text-xs uppercase text-[#958273]">
              <tr>
                <th className="px-4 py-3">Date / Time</th>
                <th className="px-4 py-3">Reference ID</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Mobile</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Sheets Sync</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DCC8]">
              {(submissions?.items ?? []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#958273]">
                    No entry records yet.
                  </td>
                </tr>
              ) : (
                submissions?.items.map((item) => (
                  <tr key={item.id} className="hover:bg-[#F7F3EC]/50">
                    <td className="px-4 py-3 text-xs text-[#49352A] whitespace-nowrap">
                      {new Date(item.submittedAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-xs font-mono text-[#34251E]">
                      {item.referenceId}
                    </td>
                    <td className="px-4 py-3 font-medium text-[#34251E]">
                      {item.customerName}
                    </td>
                    <td className="px-4 py-3 text-[#49352A] tabular-nums">
                      {item.mobileNumber}
                    </td>
                    <td className="px-4 py-3 font-medium tabular-nums">
                      ₹{item.entryAmount}
                    </td>
                    <td className="px-4 py-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Badge
                            tone={
                              item.syncStatus === 'SYNCED'
                                ? 'success'
                                : item.syncStatus === 'FAILED'
                                  ? 'error'
                                  : 'neutral'
                            }
                          >
                            {item.syncStatus}
                          </Badge>
                          {item.syncStatus !== 'SYNCED' && cfg?.spreadsheetId && (
                            <button
                              type="button"
                              onClick={() => void handleRetrySync(item.id)}
                              title={item.syncError || 'Sync record to Google Sheets'}
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-xs text-[#B94A48] hover:bg-[#B94A48]/10 rounded cursor-pointer"
                            >
                              <RefreshCw className="w-3 h-3" />
                              Sync
                            </button>
                          )}
                        </div>
                        {item.syncStatus === 'FAILED' && item.syncError && (
                          <p className="text-[11px] text-[#B94A48] max-w-[220px] break-words">
                            {item.syncError}
                          </p>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {submissions && submissions.pagination.totalPages > 1 && (
          <div className="px-4 py-3 border-t border-[#E8DCC8] flex items-center justify-between text-xs text-[#958273]">
            <span>
              Page {submissions.pagination.page} of {submissions.pagination.totalPages} (
              {submissions.pagination.total} total)
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= submissions.pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

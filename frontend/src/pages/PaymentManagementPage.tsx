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
  CheckCircle2,
  XCircle,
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
  PaymentStatus,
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
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const configQuery = useQuery({
    queryKey: ['payment-config', activeBusiness?.id],
    queryFn: () => apiRequest<{ config: PaymentConfigRecord }>('/payments/config'),
    enabled: Boolean(activeBusiness?.id),
  });

  const statsQuery = useQuery({
    queryKey: ['payment-stats', activeBusiness?.id],
    queryFn: () => apiRequest<{ stats: PaymentStats }>('/payments/stats'),
    enabled: Boolean(activeBusiness?.id),
  });

  const qs = new URLSearchParams({ page: String(page), pageSize: '15' });
  if (statusFilter) qs.set('paymentStatus', statusFilter);
  if (search) qs.set('search', search);

  const submissionsQuery = useQuery({
    queryKey: ['payment-submissions', activeBusiness?.id, page, statusFilter, search],
    queryFn: () =>
      apiRequest<{
        items: PaymentSubmissionRecord[];
        pagination: { page: number; pageSize: number; total: number; totalPages: number };
      }>(`/payments/submissions?${qs.toString()}`),
    enabled: Boolean(activeBusiness?.id),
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
      await queryClient.invalidateQueries({ queryKey: ['payment-config'] });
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

  const handleUpdateStatus = async (submissionId: string, paymentStatus: PaymentStatus) => {
    setNotice(null);
    try {
      await apiRequest(`/payments/submissions/${submissionId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ paymentStatus }),
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['payment-submissions'] }),
        queryClient.invalidateQueries({ queryKey: ['payment-stats'] }),
      ]);
      setNotice({
        type: 'success',
        text: `Updated status to ${paymentStatus === 'PAID' ? 'Paid' : 'Not Paid'}.`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to update status',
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
      await queryClient.invalidateQueries({ queryKey: ['payment-submissions'] });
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
            QR Payment Management
          </h1>
          <p className="text-sm text-[#958273] mt-0.5">
            Collect entry fees via standard UPI apps and verify payments manually before entry.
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
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <Card className="p-5">
          <p className="text-xs text-[#958273] uppercase tracking-wider">Total Submissions</p>
          <p className="text-3xl font-semibold text-[#34251E] mt-2 tabular-nums">
            {stats?.totalSubmissions ?? '—'}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-[#958273] uppercase tracking-wider">Verified Paid</p>
          <p className="text-3xl font-semibold text-[#47785B] mt-2 tabular-nums">
            {stats?.verifiedPaidCount ?? '—'}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-[#958273] uppercase tracking-wider">Pending Verification</p>
          <p className="text-3xl font-semibold text-[#49352A] mt-2 tabular-nums">
            {stats?.pendingVerificationCount ?? '—'}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-[#958273] uppercase tracking-wider">Verified Collected</p>
          <p className="text-3xl font-semibold text-[#34251E] mt-2 tabular-nums">
            ₹{stats?.totalCollectedAmount ?? 0}
          </p>
          <p className="text-[11px] text-[#958273] mt-1">Paid records only</p>
        </Card>
        <Card className="p-5 col-span-2 lg:col-span-1">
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
              <div className="flex items-center justify-between">
                <p className="text-xs uppercase tracking-wider font-semibold text-[#958273]">
                  Google Sheets Destination
                </p>
                <Link to="/integrations" className="text-xs text-[#49352A] underline">
                  Manage &amp; Test Sheets
                </Link>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <Input
                  label="Spreadsheet ID or URL"
                  placeholder="Paste Spreadsheet ID or URL"
                  disabled={!isOwner}
                  value={spreadsheetIdOrUrl}
                  onChange={(e) => setSpreadsheetIdOrUrl(e.target.value)}
                />
                <Input
                  label="Worksheet / Tab Name"
                  disabled={!isOwner}
                  value={sheetName}
                  onChange={(e) => setSheetName(e.target.value)}
                />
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

      {/* Customer Payment Submissions Table */}
      <Card className="overflow-hidden">
        <div className="p-4 border-b border-[#E8DCC8] flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
            Submitted Entry Records
          </h2>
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
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="bg-white border border-[#D4C0A5] rounded px-3 py-1.5 text-sm"
            >
              <option value="">All Statuses</option>
              <option value="PENDING_MANUAL_VERIFICATION">Pending Manual Verification</option>
              <option value="PAID">Paid</option>
              <option value="NOT_PAID">Not Paid</option>
            </select>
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
                <th className="px-4 py-3">Payment Status</th>
                <th className="px-4 py-3">Sheets Sync</th>
                <th className="px-4 py-3 text-right">Manual Verification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DCC8]">
              {(submissions?.items ?? []).length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-[#958273]">
                    No entry payment submissions yet.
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
                      <Badge
                        tone={
                          item.paymentStatus === 'PAID'
                            ? 'success'
                            : item.paymentStatus === 'NOT_PAID'
                              ? 'error'
                              : 'warning'
                        }
                      >
                        {item.paymentStatus === 'PAID'
                          ? 'Paid'
                          : item.paymentStatus === 'NOT_PAID'
                            ? 'Not Paid'
                            : 'Pending Manual Verification'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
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
                        {item.syncStatus === 'FAILED' && (
                          <button
                            type="button"
                            onClick={() => void handleRetrySync(item.id)}
                            title={item.syncError || 'Retry Google Sheets sync'}
                            className="p-1 text-[#B94A48] hover:bg-[#B94A48]/10 rounded cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                      <Button
                        size="sm"
                        variant={item.paymentStatus === 'PAID' ? 'primary' : 'outline'}
                        onClick={() => void handleUpdateStatus(item.id, 'PAID')}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Paid
                      </Button>
                      <Button
                        size="sm"
                        variant={item.paymentStatus === 'NOT_PAID' ? 'danger' : 'outline'}
                        onClick={() => void handleUpdateStatus(item.id, 'NOT_PAID')}
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Not Paid
                      </Button>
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

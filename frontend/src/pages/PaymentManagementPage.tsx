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
  FileSpreadsheet,
  Plus,
  ChevronDown,
  CheckCircle2,
} from 'lucide-react';
import { apiRequest, getApiBaseUrl, ApiError } from '../services/apiClient';
import { useAuth } from '../hooks/useAuth';
import { Button, Card, Input, Badge, SkeletonWorkspaceSplit } from '../components/ui';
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
  const [allowCustomAmount, setAllowCustomAmount] = useState(false);
  const [paymentMode, setPaymentMode] = useState<'UPI_INTENT' | 'PINELABS_PAY_BY_LINK'>('UPI_INTENT');
  const [pineLabsEnvironment, setPineLabsEnvironment] = useState<'UAT' | 'PRODUCTION'>('UAT');
  const [pineLabsMerchantId, setPineLabsMerchantId] = useState('');
  const [pineLabsClientId, setPineLabsClientId] = useState('');
  const [pineLabsSecret, setPineLabsSecret] = useState('');
  const [pineLabsApiBaseUrl, setPineLabsApiBaseUrl] = useState('');
  const [pageHeading, setPageHeading] = useState('Entry Fee Payment');
  const [pageDescription, setPageDescription] = useState('');
  const [spreadsheetIdOrUrl, setSpreadsheetIdOrUrl] = useState('');
  const [sheetName, setSheetName] = useState('Entry Payments');
  const [showAdvancedSheet, setShowAdvancedSheet] = useState(false);

  const [page, setPage] = useState(1);
  const [syncFilter, setSyncFilter] = useState('');
  const [search, setSearch] = useState('');
  const [sheetTabs, setSheetTabs] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [creatingSheet, setCreatingSheet] = useState(false);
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
    setAllowCustomAmount(Boolean(cfg.allowCustomAmount));
    setPaymentMode(cfg.paymentMode || 'UPI_INTENT');
    setPineLabsEnvironment(cfg.pineLabsEnvironment || 'UAT');
    setPineLabsMerchantId(cfg.pineLabsMerchantId ?? '');
    setPineLabsClientId(cfg.pineLabsClientId ?? '');
    setPineLabsApiBaseUrl(cfg.pineLabsApiBaseUrl ?? '');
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
          allowCustomAmount,
          paymentMode,
          pineLabsEnvironment,
          pineLabsMerchantId: pineLabsMerchantId.trim() || null,
          pineLabsClientId: pineLabsClientId.trim() || null,
          ...(pineLabsSecret.trim() ? { pineLabsSecret: pineLabsSecret.trim() } : {}),
          pineLabsApiBaseUrl: pineLabsApiBaseUrl.trim() || null,
          pageHeading,
          pageDescription,
          spreadsheetIdOrUrl: spreadsheetIdOrUrl.trim() || null,
          sheetName,
        }),
      });
      setPineLabsSecret('');
      if (spreadsheetIdOrUrl.trim()) {
        await apiRequest('/payments/sync-unsynced', {
          method: 'POST',
          body: JSON.stringify({ includeSynced: false }),
        }).catch(() => undefined);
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

  const handleCreateGoogleSheet = async () => {
    setCreatingSheet(true);
    setNotice(null);
    try {
      const res = await apiRequest<{
        config: PaymentConfigRecord;
        created: { title: string; sheetName: string };
      }>('/payments/create-sheet', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['payment-config'] }),
        queryClient.invalidateQueries({ queryKey: ['google-spreadsheets'] }),
        queryClient.invalidateQueries({ queryKey: ['payment-submissions'] }),
        queryClient.invalidateQueries({ queryKey: ['payment-stats'] }),
      ]);
      setNotice({
        type: 'success',
        text: `Created and linked "${res.created.title}" (tab: ${res.created.sheetName}).`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text:
          err instanceof ApiError
            ? err.message
            : 'Could not create Google Sheet. Make sure your Google account is connected.',
      });
    } finally {
      setCreatingSheet(false);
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
              : `Synced ${res.synced} record(s) to Google Sheets.`,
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

  if (configQuery.isLoading) {
    return <SkeletonWorkspaceSplit />;
  }

  if (configQuery.isLoading) {
    return <SkeletonWorkspaceSplit />;
  }

  const cfg = configQuery.data?.config;
  const stats = statsQuery.data?.stats;
  const submissions = submissionsQuery.data;
  const isOwner = activeBusiness?.role === 'OWNER';
  const googleConnected = Boolean(googleStatusQuery.data?.connected);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#D4C0A5] pb-5">
        <div>
          <h1 className="font-editorial text-3xl font-semibold text-[#34251E]">
            QR Payment &amp; Data Collection
          </h1>
          <p className="text-sm text-[#958273] mt-1">
            Collect customer Name &amp; Mobile before launching their UPI app, and log every entry to Google Sheets.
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
          className={`p-4 rounded-lg border text-sm font-medium ${
            notice.type === 'success'
              ? 'border-[#47785B]/40 bg-[#47785B]/10 text-[#47785B]'
              : 'border-[#B94A48]/40 bg-[#B94A48]/10 text-[#B94A48]'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* 4 Clean Data Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5">
          <p className="text-xs text-[#958273] uppercase tracking-wider font-medium">
            Total Submissions
          </p>
          <p className="text-3xl font-semibold text-[#34251E] mt-2 tabular-nums">
            {stats?.totalSubmissions ?? '—'}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-[#958273] uppercase tracking-wider font-medium">
            Synced to Sheets
          </p>
          <p className="text-3xl font-semibold text-[#47785B] mt-2 tabular-nums">
            {stats?.syncedCount ?? '—'}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-[#958273] uppercase tracking-wider font-medium">
            Pending / Failed Sync
          </p>
          <p className="text-3xl font-semibold text-[#B94A48] mt-2 tabular-nums">
            {stats?.failedSyncCount ?? '—'}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-[#958273] uppercase tracking-wider font-medium">
            Today&apos;s Entries
          </p>
          <p className="text-3xl font-semibold text-[#34251E] mt-2 tabular-nums">
            {stats?.todayEntries ?? '—'}
          </p>
        </Card>
      </div>

      {/* Main 2-Column Setup + QR Code */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6">
          {/* Step 1: Payment Page & UPI */}
          <Card className="p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8DCC8] pb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#E8DCC8] text-[#34251E] flex items-center justify-center">
                  <IndianRupee className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
                    Step 1 · Payment Page &amp; UPI Details
                  </h2>
                  <p className="text-xs text-[#958273]">
                    Shown to guests when they scan your QR code
                  </p>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#F7F3EC] border border-[#D4C0A5] text-xs font-semibold text-[#34251E] cursor-pointer">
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
                  label="Business Display Name"
                  required
                  disabled={!isOwner}
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                />
                <Input
                  label={allowCustomAmount ? 'Default / Suggested Amount (₹ INR)' : 'Fixed Entry Fee (₹ INR)'}
                  type="number"
                  min={1}
                  required
                  disabled={!isOwner}
                  value={entryFeeAmount}
                  onChange={(e) => setEntryFeeAmount(Number(e.target.value))}
                />
              </div>

              <label className="flex items-center gap-2.5 text-sm text-[#34251E] bg-[#F7F3EC] border border-[#D4C0A5] rounded-lg px-3.5 py-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!isOwner}
                  checked={allowCustomAmount}
                  onChange={(e) => setAllowCustomAmount(e.target.checked)}
                  className="rounded border-[#D4C0A5]"
                />
                <span>
                  <strong>Dynamic Amount:</strong> Let customer enter their own amount on the payment page (ideal for WhatsApp &ldquo;Pay Now&rdquo; &amp; shop counters)
                </span>
              </label>

              {/* Payment Gateway Mode: Direct UPI vs Pine Labs Pay-by-Link */}
              <div className="p-4 rounded-lg border border-[#D4C0A5] bg-[#F7F3EC] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#34251E]">
                      Payment Link Mode
                    </h3>
                    <p className="text-xs text-[#958273]">
                      Use Direct UPI Intent or Pine Labs Pay-by-Link API for verified UPI app payments.
                    </p>
                  </div>
                  <select
                    aria-label="Payment Link Mode"
                    disabled={!isOwner}
                    value={paymentMode}
                    onChange={(e) =>
                      setPaymentMode(e.target.value as 'UPI_INTENT' | 'PINELABS_PAY_BY_LINK')
                    }
                    className="bg-white border border-[#D4C0A5] rounded px-3 py-1.5 text-sm text-[#34251E]"
                  >
                    <option value="UPI_INTENT">Direct UPI App Link (upi://)</option>
                    <option value="PINELABS_PAY_BY_LINK">Pine Labs Pay by Link (Verified Gateway)</option>
                  </select>
                </div>

                {paymentMode === 'PINELABS_PAY_BY_LINK' && (
                  <div className="space-y-3 pt-3 border-t border-[#D4C0A5]/60">
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-[#34251E]">
                          Pine Labs Environment
                        </label>
                        <select
                          disabled={!isOwner}
                          value={pineLabsEnvironment}
                          onChange={(e) =>
                            setPineLabsEnvironment(e.target.value as 'UAT' | 'PRODUCTION')
                          }
                          className="w-full bg-white border border-[#D4C0A5] rounded px-3 py-2 text-sm text-[#34251E]"
                        >
                          <option value="UAT">UAT / Sandbox</option>
                          <option value="PRODUCTION">Production (Live)</option>
                        </select>
                      </div>
                      <Input
                        label="Pine Labs Merchant ID"
                        placeholder="e.g. 123456"
                        disabled={!isOwner}
                        value={pineLabsMerchantId}
                        onChange={(e) => setPineLabsMerchantId(e.target.value)}
                      />
                    </div>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <Input
                        label="Pine Labs Client ID"
                        placeholder="Client ID from Pine Labs"
                        disabled={!isOwner}
                        value={pineLabsClientId}
                        onChange={(e) => setPineLabsClientId(e.target.value)}
                      />
                      <Input
                        label={
                          cfg?.pineLabsSecretHint
                            ? `Client Secret (Saved ••••${cfg.pineLabsSecretHint})`
                            : 'Pine Labs Client Secret'
                        }
                        type="password"
                        placeholder="Paste new secret to update"
                        disabled={!isOwner}
                        value={pineLabsSecret}
                        onChange={(e) => setPineLabsSecret(e.target.value)}
                      />
                    </div>
                    <Input
                      label="Custom API Base URL (Optional)"
                      placeholder="Leave blank for default Pine Labs Plural URL"
                      disabled={!isOwner}
                      value={pineLabsApiBaseUrl}
                      onChange={(e) => setPineLabsApiBaseUrl(e.target.value)}
                    />
                    {cfg?.pineLabsWebhookUrl && (
                      <div className="text-xs bg-white border border-[#D4C0A5] rounded px-3 py-2">
                        <span className="font-medium text-[#34251E]">Pine Labs Webhook URL: </span>
                        <code className="break-all text-[#49352A]">{cfg.pineLabsWebhookUrl}</code>
                      </div>
                    )}
                  </div>
                )}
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
                  placeholder="Name shown in GPay / PhonePe"
                  disabled={!isOwner}
                  value={upiPayeeName}
                  onChange={(e) => setUpiPayeeName(e.target.value)}
                />
              </div>

              <Input
                label="Page Heading"
                disabled={!isOwner}
                value={pageHeading}
                onChange={(e) => setPageHeading(e.target.value)}
              />

              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-[#34251E]">
                  Short Instructions for Guests
                </label>
                <textarea
                  rows={2}
                  disabled={!isOwner}
                  value={pageDescription}
                  onChange={(e) => setPageDescription(e.target.value)}
                  className="w-full bg-white border border-[#D4C0A5] rounded px-3.5 py-2 text-sm focus:outline-none focus:border-[#49352A]"
                />
              </div>

              {/* Step 2: Google Sheets Sync (1-click) */}
              <div className="pt-4 border-t border-[#E8DCC8] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileSpreadsheet className="w-4 h-4 text-[#47785B]" />
                    <h3 className="text-sm font-semibold text-[#34251E]">
                      Step 2 · Google Sheets Auto-Sync
                    </h3>
                  </div>
                  <Link to="/integrations" className="text-xs text-[#49352A] underline">
                    Google Account Settings
                  </Link>
                </div>

                {!googleConnected ? (
                  <div className="p-3.5 rounded-lg border border-[#D4C0A5] bg-[#F7F3EC] flex flex-wrap items-center justify-between gap-3 text-xs">
                    <span className="text-[#49352A]">
                      Connect your Google account first to create and sync a Google Sheet.
                    </span>
                    <Link
                      to="/integrations"
                      className="px-3 py-1.5 rounded bg-[#34251E] text-white font-medium"
                    >
                      Connect Google →
                    </Link>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {cfg?.spreadsheetId ? (
                      <div className="p-3.5 rounded-lg border border-[#47785B]/30 bg-[#47785B]/5 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <CheckCircle2 className="w-4 h-4 text-[#47785B] shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#34251E] truncate">
                              Connected: {cfg.spreadsheetTitle || cfg.spreadsheetId}
                            </p>
                            <p className="text-[11px] text-[#958273]">
                              Tab: <span className="font-medium text-[#34251E]">{cfg.sheetName}</span>
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <a
                            href={
                              cfg.spreadsheetUrl ||
                              `https://docs.google.com/spreadsheets/d/${cfg.spreadsheetId}/edit`
                            }
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#47785B]/40 bg-white text-xs font-medium text-[#47785B] hover:bg-[#47785B]/10"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Open Sheet
                          </a>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void handleSyncAllUnsynced()}
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            Sync Now
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-[#958273]">
                        Click below to automatically create a ready-to-use Google Sheet in your Drive.
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-3">
                      {isOwner && (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={creatingSheet}
                          onClick={() => void handleCreateGoogleSheet()}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          {creatingSheet ? 'Creating Sheet...' : 'Create New Google Sheet'}
                        </Button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowAdvancedSheet((s) => !s)}
                        className="inline-flex items-center gap-1 text-xs text-[#958273] hover:text-[#34251E] cursor-pointer"
                      >
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform ${
                            showAdvancedSheet ? 'rotate-180' : ''
                          }`}
                        />
                        {showAdvancedSheet ? 'Hide existing sheet options' : 'Choose existing QRFlow sheet'}
                      </button>
                    </div>

                    {showAdvancedSheet && (
                      <div className="p-3.5 rounded-lg border border-[#E8DCC8] bg-[#FBF9F5] space-y-3">
                        {(spreadsheetsQuery.data?.spreadsheets ?? []).length > 0 && (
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
                            <option value="">Pick a QRFlow-created Google Sheet...</option>
                            {spreadsheetsQuery.data?.spreadsheets.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          </select>
                        )}
                        <div className="grid sm:grid-cols-2 gap-3">
                          <Input
                            label="Spreadsheet ID"
                            placeholder="Created sheet ID"
                            disabled={!isOwner}
                            value={spreadsheetIdOrUrl}
                            onChange={(e) => setSpreadsheetIdOrUrl(e.target.value)}
                          />
                          {sheetTabs.length > 0 ? (
                            <div className="space-y-1.5">
                              <label className="block text-sm font-medium text-[#34251E]">
                                Tab Name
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
                              label="Tab Name"
                              disabled={!isOwner}
                              value={sheetName}
                              onChange={(e) => setSheetName(e.target.value)}
                            />
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {isOwner && (
                <div className="pt-2 flex justify-end">
                  <Button type="submit" disabled={saving}>
                    {saving ? 'Saving...' : 'Save Payment Settings'}
                  </Button>
                </div>
              )}
            </form>
          </Card>
        </div>

        {/* Step 3: QR Preview Card */}
        <Card className="lg:col-span-5 p-6 space-y-5 text-center sticky top-6">
          <div>
            <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
              Step 3 · Your Payment QR Code
            </h2>
            <p className="text-xs text-[#958273] mt-0.5">
              Print or display this QR at your counter or entry gate
            </p>
          </div>

          {cfg?.pngDataUrl && (
            <div className="bg-[#F7F3EC] p-5 rounded-xl border border-[#D4C0A5] inline-block">
              <img src={cfg.pngDataUrl} alt="Payment QR" className="w-48 h-48 mx-auto" />
            </div>
          )}

          <p className="text-xs text-[#958273] break-all px-2">{cfg?.publicUrl}</p>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <a
              href={`${getApiBaseUrl()}/payments/qr/download?format=png`}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-[#D4C0A5] bg-white text-[#34251E] hover:bg-[#F7F3EC]"
            >
              <Download className="w-3.5 h-3.5" />
              Download PNG
            </a>

            <a
              href={`${getApiBaseUrl()}/payments/qr/download?format=svg`}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-[#D4C0A5] bg-white text-[#34251E] hover:bg-[#F7F3EC]"
            >
              <Download className="w-3.5 h-3.5" />
              Download SVG
            </a>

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
              {copied ? 'Copied' : 'Copy Link'}
            </Button>

            {cfg?.enabled ? (
              <a
                href={`/pay/${cfg.publicSlug}?t=${encodeURIComponent(cfg.qrToken)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-[#49352A] text-white hover:bg-[#34251E]"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Preview Page
              </a>
            ) : (
              <Button size="sm" variant="secondary" disabled>
                Enable to Preview
              </Button>
            )}
          </div>

          {isOwner && (
            <div className="pt-2 border-t border-[#E8DCC8]">
              <Button size="sm" variant="ghost" onClick={() => void handleRegenerateQr()}>
                <RefreshCw className="w-3.5 h-3.5" />
                Regenerate QR Link
              </Button>
            </div>
          )}
        </Card>
      </div>

      {/* Customer Entry Records Table */}
      <Card className="overflow-hidden">
        <div className="p-5 border-b border-[#E8DCC8] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
              Submitted Customer Records
            </h2>
            <p className="text-xs text-[#958273]">
              Real-time entries captured before launching customer UPI apps
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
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
                <th className="px-5 py-3.5">Date / Time</th>
                <th className="px-5 py-3.5">Reference ID</th>
                <th className="px-5 py-3.5">Customer</th>
                <th className="px-5 py-3.5">Mobile</th>
                <th className="px-5 py-3.5">Amount</th>
                <th className="px-5 py-3.5">Sheets Sync</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DCC8]">
              {(submissions?.items ?? []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-[#958273]">
                    No entry records yet. Share or scan your Payment QR code to capture your first customer entry.
                  </td>
                </tr>
              ) : (
                submissions?.items.map((item) => (
                  <tr key={item.id} className="hover:bg-[#F7F3EC]/50">
                    <td className="px-5 py-3.5 text-xs text-[#49352A] whitespace-nowrap">
                      {new Date(item.submittedAt).toLocaleString()}
                    </td>
                    <td className="px-5 py-3.5 text-xs font-mono text-[#34251E]">
                      {item.referenceId}
                    </td>
                    <td className="px-5 py-3.5 font-medium text-[#34251E]">
                      {item.customerName}
                    </td>
                    <td className="px-5 py-3.5 text-[#49352A] tabular-nums">
                      {item.mobileNumber}
                    </td>
                    <td className="px-5 py-3.5 font-medium tabular-nums">
                      ₹{item.entryAmount}
                    </td>
                    <td className="px-5 py-3.5">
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
                          <p className="text-[11px] text-[#B94A48] max-w-[240px] break-words">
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
          <div className="px-5 py-3.5 border-t border-[#E8DCC8] flex items-center justify-between text-xs text-[#958273]">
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

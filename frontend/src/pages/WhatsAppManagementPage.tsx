import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  MessageSquare,
  Download,
  RefreshCw,
  Copy,
  Check,
  ExternalLink,
  Search,
  ChevronLeft,
  ChevronRight,
  KeyRound,
  FileSpreadsheet,
  Plus,
  ChevronDown,
  CheckCircle2,
  Trash2,
  Clock,
} from 'lucide-react';
import { apiRequest, getApiBaseUrl, ApiError } from '../services/apiClient';
import { useAuth } from '../hooks/useAuth';
import { Button, Card, Input, Badge, SkeletonWorkspaceSplit } from '../components/ui';
import type {
  AutoReplySequenceStep,
  WhatsAppConfigRecord,
  WhatsAppLeadRecord,
  WhatsAppStats,
} from '../types';

export default function WhatsAppManagementPage() {
  const { activeBusiness } = useAuth();
  const queryClient = useQueryClient();

  const [enabled, setEnabled] = useState(false);
  const [businessName, setBusinessName] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [defaultMessage, setDefaultMessage] = useState(
    'Hello, I visited your business and would like to connect with you.',
  );
  const [autoReplyMessage, setAutoReplyMessage] = useState(
    'Welcome to Motel Divine! Your check-in is logged and your welcome coupon is on the way.',
  );
  const [autoReplyImageUrl, setAutoReplyImageUrl] = useState('');
  const [uploadingGreetingImg, setUploadingGreetingImg] = useState(false);
  const [autoReplyButtonText, setAutoReplyButtonText] = useState('View Offer');
  const [autoReplySequence, setAutoReplySequence] = useState<AutoReplySequenceStep[]>([]);
  const [provider, setProvider] = useState<'META' | 'DOTPE'>('META');
  const [dotpeWabaNumber, setDotpeWabaNumber] = useState('');
  const [dotpeApiKey, setDotpeApiKey] = useState('');
  const [dotpeUseTemplate, setDotpeUseTemplate] = useState(false);
  const [dotpeTemplateName, setDotpeTemplateName] = useState('');
  const [dotpeTemplateLanguage, setDotpeTemplateLanguage] = useState('en');
  const [dotpeTemplateHeaderParam, setDotpeTemplateHeaderParam] = useState('');
  const [dotpeTemplateBodyParams, setDotpeTemplateBodyParams] = useState<string[]>([]);
  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [wabaId, setWabaId] = useState('');
  const [webhookVerifyToken, setWebhookVerifyToken] = useState('');
  const [appSecret, setAppSecret] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [spreadsheetIdOrUrl, setSpreadsheetIdOrUrl] = useState('');
  const [sheetName, setSheetName] = useState('WhatsApp Leads');
  const [showAdvancedSheet, setShowAdvancedSheet] = useState(false);

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [sheetTabs, setSheetTabs] = useState<string[]>([]);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);
  const [saving, setSaving] = useState(false);
  const [creatingSheet, setCreatingSheet] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const configQuery = useQuery({
    queryKey: ['whatsapp-config', activeBusiness?.id],
    queryFn: () => apiRequest<{ config: WhatsAppConfigRecord }>('/whatsapp/config'),
    enabled: Boolean(activeBusiness?.id),
    refetchInterval: 15000,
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
    queryKey: ['whatsapp-stats', activeBusiness?.id],
    queryFn: () => apiRequest<{ stats: WhatsAppStats }>('/whatsapp/stats'),
    enabled: Boolean(activeBusiness?.id),
    refetchInterval: 10000,
  });

  const qs = new URLSearchParams({ page: String(page), pageSize: '15' });
  if (search) qs.set('search', search);

  const leadsQuery = useQuery({
    queryKey: ['whatsapp-leads', activeBusiness?.id, page, search],
    queryFn: () =>
      apiRequest<{
        items: WhatsAppLeadRecord[];
        pagination: { page: number; pageSize: number; total: number; totalPages: number };
      }>(`/whatsapp/leads?${qs.toString()}`),
    enabled: Boolean(activeBusiness?.id),
    refetchInterval: 10000,
  });

  const dotpeTemplatesQuery = useQuery({
    queryKey: ['dotpe-templates', activeBusiness?.id],
    queryFn: () =>
      apiRequest<{
        templates: Array<{
          eventId: number | null;
          templateName: string;
          templateStatus: string;
          language: string;
          templateCategory: string;
          sampleText: string;
          components?: {
            header?: { format?: string; text?: string; variables?: string[] };
            body?: { text?: string; variables?: string[] };
            footer?: { text?: string };
            buttons?: { cta?: Array<{ text?: string; phone?: string; url?: string; type?: string }> };
          };
        }>;
      }>('/whatsapp/dotpe/templates'),
    enabled:
      Boolean(activeBusiness?.id) &&
      provider === 'DOTPE' &&
      Boolean(configQuery.data?.config?.cloudIntegration?.dotpeApiKeyConfigured),
    retry: false,
  });

  const selectedDotpeTemplate = (dotpeTemplatesQuery.data?.templates ?? []).find(
    (t) => t.templateName === dotpeTemplateName,
  );
  const selectedBodyVars: string[] = (() => {
    const vars = selectedDotpeTemplate?.components?.body?.variables;
    if (Array.isArray(vars) && vars.length > 0) return vars;
    const bodyText = selectedDotpeTemplate?.components?.body?.text || '';
    return Array.from(bodyText.matchAll(/\{\{([^}]+)\}\}/g)).map((m) => m[1]);
  })();
  const selectedHasHeaderParam = Boolean(
    selectedDotpeTemplate?.components?.header &&
      ((selectedDotpeTemplate.components.header.variables?.length ?? 0) > 0 ||
        ['IMAGE', 'VIDEO', 'DOCUMENT'].includes(
          String(selectedDotpeTemplate.components.header.format || '').toUpperCase(),
        )),
  );

  useEffect(() => {
    const cfg = configQuery.data?.config;
    if (!cfg) return;
    setEnabled(cfg.enabled);
    setBusinessName(cfg.businessName);
    setWhatsappNumber(cfg.whatsappNumber);
    setDefaultMessage(cfg.defaultMessage);
    setAutoReplyMessage(
      cfg.autoReplyMessage && !cfg.autoReplyMessage.includes('Tap Pay Now')
        ? cfg.autoReplyMessage
        : 'Welcome to Motel Divine International, {name}! Date: {date}. Your coupon code is {coupon}.',
    );
    setAutoReplyImageUrl(cfg.autoReplyImageUrl ?? '');
    setAutoReplyButtonText(cfg.autoReplyButtonText || 'View Offer');
    setAutoReplySequence(Array.isArray(cfg.autoReplySequence) ? cfg.autoReplySequence : []);
    setProvider(cfg.cloudIntegration?.provider || 'META');
    setDotpeWabaNumber(cfg.cloudIntegration?.dotpeWabaNumber ?? '');
    setDotpeUseTemplate(Boolean(cfg.dotpeUseTemplate));
    setDotpeTemplateName(cfg.dotpeTemplateName ?? '');
    setDotpeTemplateLanguage(cfg.dotpeTemplateLanguage || 'en');
    setDotpeTemplateHeaderParam(cfg.dotpeTemplateHeaderParam ?? '');
    setDotpeTemplateBodyParams(
      Array.isArray(cfg.dotpeTemplateBodyParams) ? cfg.dotpeTemplateBodyParams : [],
    );
    setPhoneNumberId(cfg.phoneNumberId ?? '');
    setWabaId(cfg.wabaId ?? '');
    setWebhookVerifyToken(cfg.webhookVerifyToken ?? '');
    setSpreadsheetIdOrUrl(cfg.spreadsheetId ?? '');
    setSheetName(cfg.sheetName);
  }, [configQuery.data]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      await apiRequest('/whatsapp/config', {
        method: 'PUT',
        body: JSON.stringify({
          enabled,
          businessName,
          whatsappNumber,
          defaultMessage,
          autoReplyMessage,
          autoReplyImageUrl: autoReplyImageUrl.trim() || null,
          autoReplyButtonText: autoReplyButtonText.trim() || 'View Offer',
          autoReplySequence: autoReplySequence.filter((s) => s.message.trim().length > 0),
          ...(webhookVerifyToken.trim().length >= 8
            ? { webhookVerifyToken: webhookVerifyToken.trim() }
            : {}),
          provider,
          dotpeWabaNumber: dotpeWabaNumber.trim() || null,
          ...(dotpeApiKey.trim() ? { dotpeApiKey: dotpeApiKey.trim() } : {}),
          dotpeUseTemplate,
          dotpeTemplateName: dotpeTemplateName.trim() || null,
          dotpeTemplateLanguage: dotpeTemplateLanguage.trim() || 'en',
          dotpeTemplateHeaderParam: dotpeTemplateHeaderParam.trim() || null,
          dotpeTemplateBodyParams,
          phoneNumberId: phoneNumberId.trim() || null,
          wabaId: wabaId.trim() || null,
          ...(appSecret.trim() ? { appSecret: appSecret.trim() } : {}),
          ...(accessToken.trim() ? { accessToken: accessToken.trim() } : {}),
          spreadsheetIdOrUrl: spreadsheetIdOrUrl.trim() || null,
          sheetName,
        }),
      });
      setAppSecret('');
      setAccessToken('');
      setDotpeApiKey('');
      if (spreadsheetIdOrUrl.trim()) {
        await apiRequest('/whatsapp/sync-unsynced', {
          method: 'POST',
          body: JSON.stringify({ includeSynced: false }),
        }).catch(() => undefined);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['whatsapp-config'] }),
        queryClient.invalidateQueries({ queryKey: ['whatsapp-leads'] }),
        queryClient.invalidateQueries({ queryKey: ['whatsapp-stats'] }),
      ]);
      setNotice({ type: 'success', text: 'WhatsApp QR settings saved.' });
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
        config: WhatsAppConfigRecord;
        created: { title: string; sheetName: string };
      }>('/whatsapp/create-sheet', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['whatsapp-config'] }),
        queryClient.invalidateQueries({ queryKey: ['google-spreadsheets'] }),
        queryClient.invalidateQueries({ queryKey: ['whatsapp-leads'] }),
        queryClient.invalidateQueries({ queryKey: ['whatsapp-stats'] }),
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
      await apiRequest('/whatsapp/qr/regenerate', { method: 'POST' });
      await queryClient.invalidateQueries({ queryKey: ['whatsapp-config'] });
      setNotice({ type: 'success', text: 'WhatsApp QR code regenerated.' });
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
      }>('/whatsapp/sync-unsynced', {
        method: 'POST',
        body: JSON.stringify({ includeSynced: true }),
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['whatsapp-leads'] }),
        queryClient.invalidateQueries({ queryKey: ['whatsapp-stats'] }),
      ]);
      if (res.failed > 0) {
        setNotice({
          type: 'error',
          text: `Synced ${res.synced} of ${res.totalChecked} leads. ${res.lastError || ''}`.trim(),
        });
      } else {
        setNotice({
          type: 'success',
          text:
            res.totalChecked === 0
              ? 'All leads are already synced to Google Sheets.'
              : `Synced ${res.synced} lead(s) to Google Sheets.`,
        });
      }
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to sync leads',
      });
    }
  };

  const handleRetrySync = async (leadId: string) => {
    setNotice(null);
    try {
      const res = await apiRequest<{ syncStatus: string; syncError: string | null }>(
        `/whatsapp/leads/${leadId}/retry-sync`,
        { method: 'POST' },
      );
      await queryClient.invalidateQueries({ queryKey: ['whatsapp-leads'] });
      setNotice({
        type: res.syncStatus === 'SYNCED' ? 'success' : 'error',
        text:
          res.syncStatus === 'SYNCED'
            ? 'Lead synced to Google Sheets.'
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
  const leads = leadsQuery.data;
  const isOwner = activeBusiness?.role === 'OWNER';
  const googleConnected = Boolean(googleStatusQuery.data?.connected);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#D4C0A5] pb-5">
        <div>
          <h1 className="font-editorial text-3xl font-semibold text-[#34251E]">
            WhatsApp QR Lead Collection
          </h1>
          <p className="text-sm text-[#958273] mt-1">
            Guests scan to open WhatsApp directly with a pre-filled message, and Cloud webhooks save leads into Google Sheets.
          </p>
        </div>
        {cfg && (
          <Badge tone={cfg.enabled ? 'success' : 'warning'}>
            {cfg.enabled ? 'WhatsApp QR Active' : 'WhatsApp QR Disabled'}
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

      {/* 3 Clean KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-5">
          <p className="text-xs text-[#958273] uppercase tracking-wider font-medium">
            Total WhatsApp Leads
          </p>
          <p className="text-3xl font-semibold text-[#34251E] mt-2 tabular-nums">
            {stats?.totalLeads ?? '—'}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-[#958273] uppercase tracking-wider font-medium">
            Today&apos;s Leads
          </p>
          <p className="text-3xl font-semibold text-[#47785B] mt-2 tabular-nums">
            {stats?.todayLeads ?? '—'}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-[#958273] uppercase tracking-wider font-medium">
            Webhook Status
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <Badge tone={cfg?.cloudIntegration.webhookVerifyTokenConfigured ? 'success' : 'warning'}>
              {cfg?.cloudIntegration.webhookVerifyTokenConfigured ? 'Verify Token Ready' : 'Token Missing'}
            </Badge>
            <Badge tone={cfg?.cloudIntegration.appSecretConfigured ? 'success' : 'warning'}>
              {cfg?.cloudIntegration.appSecretConfigured ? 'App Secret Saved' : 'App Secret Not Set'}
            </Badge>
          </div>
        </Card>
      </div>

      {/* Main 2-Column Setup + QR Preview */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6">
          <Card className="p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8DCC8] pb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#E8DCC8] text-[#34251E] flex items-center justify-center">
                  <MessageSquare className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
                    Step 1 · WhatsApp Number &amp; Message
                  </h2>
                  <p className="text-xs text-[#958273]">
                    Pre-filled chat opened when a guest scans your QR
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
                Enable WhatsApp QR
              </label>
            </div>

            <form onSubmit={handleSave} className="space-y-5">
              <div className="grid sm:grid-cols-2 gap-4">
                <Input
                  label="Business Display Name"
                  required
                  disabled={!isOwner}
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                />
                <Input
                  label="WhatsApp Number (with country code)"
                  placeholder="+919876543210"
                  disabled={!isOwner}
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-[#34251E]">
                  Pre-filled Customer Message
                </label>
                <textarea
                  rows={2}
                  disabled={!isOwner}
                  value={defaultMessage}
                  onChange={(e) => setDefaultMessage(e.target.value)}
                  className="w-full bg-white border border-[#D4C0A5] rounded px-3.5 py-2 text-sm focus:outline-none focus:border-[#49352A]"
                />
              </div>

              <div className="p-4 rounded-lg border border-[#D4C0A5] bg-[#F7F3EC] space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#34251E]">
                      Automatic WhatsApp Greeting Message
                    </h3>
                    <p className="text-xs text-[#958273] mt-0.5">
                      Sent automatically when a guest messages your WhatsApp. Press <strong>Enter</strong> for a new line and use <code>*text*</code> for bold. Supports{' '}
                      <code>{'{name}'}</code>, <code>{'{date}'}</code>, <code>{'{coupon}'}</code>, and{' '}
                      <code>{'{offer}'}</code>.
                    </p>
                  </div>
                  {isOwner && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setAutoReplyMessage(
                          `*Welcome to Motel Divine International, {name}!*\n\nWe are delighted to have you with us on *{date}*.\n\n*Today's Privilege:* {offer}\n*Your Coupon Code:* *{coupon}*\n\nPlease show this message at reception or dining to redeem. Wishing you a wonderful stay!`,
                        )
                      }
                    >
                      Use Suggested Greeting
                    </Button>
                  )}
                </div>
                {provider === 'DOTPE' && (
                  <div className="p-3 rounded-lg border border-[#D4C0A5] bg-white space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#34251E]">
                        DotPe Auto-Reply Mode
                      </span>
                      <div className="inline-flex rounded-lg border border-[#D4C0A5] p-0.5 bg-[#F7F3EC]">
                        <button
                          type="button"
                          onClick={() => setDotpeUseTemplate(false)}
                          className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                            !dotpeUseTemplate
                              ? 'bg-[#34251E] text-white'
                              : 'text-[#6A5243] hover:text-[#34251E]'
                          }`}
                        >
                          Custom Message
                        </button>
                        <button
                          type="button"
                          onClick={() => setDotpeUseTemplate(true)}
                          className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                            dotpeUseTemplate
                              ? 'bg-[#1B7B47] text-white'
                              : 'text-[#6A5243] hover:text-[#34251E]'
                          }`}
                        >
                          Approved DotPe Template (CTA Buttons)
                        </button>
                      </div>
                    </div>

                    {dotpeUseTemplate && (
                      <div className="space-y-3 pt-1 border-t border-[#E8DCC8]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="text-xs font-semibold text-[#34251E]">
                            Select Approved DotPe Template
                          </label>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            loading={dotpeTemplatesQuery.isFetching}
                            onClick={() => void dotpeTemplatesQuery.refetch()}
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            Fetch Approved Templates
                          </Button>
                        </div>

                        {dotpeTemplatesQuery.isError && (
                          <div className="p-2.5 rounded border border-amber-200 bg-amber-50 text-xs text-amber-800">
                            {(dotpeTemplatesQuery.error as any)?.message ||
                              'Save your DotPe API Key below first, then click Fetch Approved Templates.'}
                          </div>
                        )}

                        <select
                          disabled={!isOwner}
                          value={dotpeTemplateName}
                          onChange={(e) => {
                            const name = e.target.value;
                            setDotpeTemplateName(name);
                            const tpl = (dotpeTemplatesQuery.data?.templates ?? []).find(
                              (t) => t.templateName === name,
                            );
                            if (tpl) {
                              setDotpeTemplateLanguage(tpl.language || 'en');
                              const vars = tpl.components?.body?.variables ?? [];
                              setDotpeTemplateBodyParams(vars.map(() => ''));
                            }
                          }}
                          className="w-full bg-white border border-[#D4C0A5] rounded px-3 py-2 text-xs text-[#34251E]"
                        >
                          <option value="">
                            {(dotpeTemplatesQuery.data?.templates ?? []).length === 0
                              ? 'No approved templates loaded yet...'
                              : 'Choose an approved DotPe template...'}
                          </option>
                          {(dotpeTemplatesQuery.data?.templates ?? []).map((t) => (
                            <option key={`${t.templateName}-${t.language}`} value={t.templateName}>
                              {t.templateName} ({t.language}) — {t.templateCategory || 'TEMPLATE'}
                            </option>
                          ))}
                        </select>

                        {selectedDotpeTemplate && (
                          <div className="p-3 rounded-lg bg-[#F7F3EC] border border-[#D4C0A5] space-y-2 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-[#34251E]">
                                Template Preview ({selectedDotpeTemplate.templateName})
                              </span>
                              <Badge tone="success">{selectedDotpeTemplate.templateStatus}</Badge>
                            </div>
                            {selectedDotpeTemplate.components?.header?.text && (
                              <p className="font-semibold text-[#34251E]">
                                Header: {selectedDotpeTemplate.components.header.text}
                              </p>
                            )}
                            <p className="whitespace-pre-line text-[#49352A]">
                              {selectedDotpeTemplate.components?.body?.text ||
                                selectedDotpeTemplate.sampleText}
                            </p>
                            {selectedDotpeTemplate.components?.footer?.text && (
                              <p className="text-[11px] text-[#958273]">
                                {selectedDotpeTemplate.components.footer.text}
                              </p>
                            )}
                            {(selectedDotpeTemplate.components?.buttons?.cta?.length ?? 0) > 0 && (
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {selectedDotpeTemplate.components!.buttons!.cta!.map((btn, i) => (
                                  <span
                                    key={i}
                                    className="inline-flex items-center px-2.5 py-1 rounded bg-white border border-[#1B7B47]/40 text-[#1B7B47] font-semibold text-[11px]"
                                  >
                                    CTA: {btn.text || btn.type || 'Button'}
                                    {btn.phone ? ` (${btn.phone})` : ''}
                                    {btn.url ? ` (${btn.url})` : ''}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {selectedHasHeaderParam && (
                          <div>
                            <label className="block text-xs font-medium text-[#34251E] mb-1">
                              Header Variable / Media URL (optional, supports {'{name}'}, {'{coupon}'})
                            </label>
                            <input
                              type="text"
                              disabled={!isOwner}
                              value={dotpeTemplateHeaderParam}
                              onChange={(e) => setDotpeTemplateHeaderParam(e.target.value)}
                              placeholder="https://... or text"
                              className="w-full bg-white border border-[#D4C0A5] rounded px-3 py-1.5 text-xs"
                            />
                          </div>
                        )}

                        {selectedBodyVars.length > 0 && (
                          <div className="space-y-2">
                            <p className="text-xs font-medium text-[#34251E]">
                              Template Body Variables (supports {'{name}'}, {'{date}'}, {'{coupon}'}, {'{offer}'})
                            </p>
                            <div className="grid sm:grid-cols-2 gap-2">
                              {selectedBodyVars.map((varName, idx) => (
                                <div key={`${varName}-${idx}`}>
                                  <label className="block text-[11px] text-[#6A5243] mb-0.5">
                                    Variable {idx + 1} ({`{{${varName}}}`})
                                  </label>
                                  <input
                                    type="text"
                                    disabled={!isOwner}
                                    value={dotpeTemplateBodyParams[idx] ?? ''}
                                    onChange={(e) => {
                                      const next = [...dotpeTemplateBodyParams];
                                      while (next.length < selectedBodyVars.length) next.push('');
                                      next[idx] = e.target.value;
                                      setDotpeTemplateBodyParams(next);
                                    }}
                                    placeholder={idx === 0 ? '{name}' : '{coupon}'}
                                    className="w-full bg-white border border-[#D4C0A5] rounded px-3 py-1.5 text-xs"
                                  />
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {!(provider === 'DOTPE' && dotpeUseTemplate) && (
                <>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#34251E]">
                    Greeting Message Text (each Enter creates a new line)
                  </label>
                  <textarea
                    rows={5}
                    disabled={!isOwner}
                    value={autoReplyMessage}
                    onChange={(e) => setAutoReplyMessage(e.target.value)}
                    placeholder="Welcome to Motel Divine International, {name}!..."
                    className="w-full bg-white border border-[#D4C0A5] rounded px-3.5 py-2 text-sm focus:outline-none focus:border-[#49352A]"
                  />
                </div>

                {/* Optional Greeting Image */}
                <div className="p-3 rounded border border-[#D4C0A5] bg-white space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-[#34251E]">
                      Greeting Image (Optional — sent with your greeting as caption)
                    </label>
                    {isOwner && (
                      <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#D4C0A5] bg-[#F7F3EC] text-xs font-medium text-[#34251E] cursor-pointer hover:bg-[#E8DCC8]/60">
                        {uploadingGreetingImg ? 'Uploading...' : 'Upload Image'}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          disabled={uploadingGreetingImg}
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            setUploadingGreetingImg(true);
                            try {
                              const fd = new FormData();
                              fd.append('image', file);
                              const res = await apiRequest<{ imageUrl: string }>(
                                '/whatsapp/greeting-image',
                                { method: 'POST', body: fd },
                              );
                              setAutoReplyImageUrl(res.imageUrl);
                              setNotice({ type: 'success', text: 'Greeting image uploaded!' });
                            } catch (err) {
                              setNotice({
                                type: 'error',
                                text: err instanceof ApiError ? err.message : 'Image upload failed',
                              });
                            } finally {
                              setUploadingGreetingImg(false);
                              e.target.value = '';
                            }
                          }}
                        />
                      </label>
                    )}
                  </div>
                  <div className="flex gap-2 items-center">
                    <input
                      type="url"
                      disabled={!isOwner}
                      value={autoReplyImageUrl}
                      onChange={(e) => setAutoReplyImageUrl(e.target.value)}
                      placeholder="https://... (or click Upload Image above)"
                      className="flex-1 bg-white border border-[#D4C0A5] rounded px-3 py-1.5 text-xs focus:outline-none focus:border-[#49352A]"
                    />
                    {autoReplyImageUrl && isOwner && (
                      <button
                        type="button"
                        onClick={() => setAutoReplyImageUrl('')}
                        className="text-xs text-[#B94A48] hover:underline px-2 cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  {autoReplyImageUrl && (
                    <img
                      src={autoReplyImageUrl}
                      alt="Greeting preview"
                      className="max-h-28 rounded border border-[#E8DCC8] object-contain"
                    />
                  )}
                </div>
                </>
                )}
                <div className="text-xs px-3 py-2 rounded border border-[#D4C0A5] bg-white flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-medium text-[#34251E]">Last Greeting Delivery Status: </span>
                    {cfg?.lastAutoReplyStatus ? (
                      <span
                        className={
                          cfg.lastAutoReplyStatus === 'FAILED'
                            ? 'text-[#B94A48] font-semibold'
                            : 'text-[#47785B] font-semibold'
                        }
                      >
                        {cfg.lastAutoReplyStatus}
                      </span>
                    ) : (
                      <span className="text-[#958273]">Waiting for first guest message</span>
                    )}
                    {cfg?.lastAutoReplyAt && (
                      <span className="text-[11px] text-[#958273] ml-2">
                        ({new Date(cfg.lastAutoReplyAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
                      </span>
                    )}
                  </div>
                  {cfg?.lastAutoReplyError && (
                    <p className="w-full text-[11px] text-[#B94A48] mt-0.5 break-all">
                      Error: {cfg.lastAutoReplyError}
                    </p>
                  )}
                </div>

                {/* Sequential Timed Follow-Up Replies */}
                <div className="pt-3 border-t border-[#D4C0A5]/70 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-[#34251E] flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" />
                        Sequential Timed Follow-Up Replies (Minutes / Hours)
                      </h4>
                      <p className="text-[11px] text-[#958273]">
                        Schedule follow-up messages automatically after a guest messages (supports{' '}
                        <code>{'{name}'}</code>, <code>{'{coupon}'}</code>, <code>{'{offer}'}</code>).
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={!isOwner}
                      onClick={() =>
                        setAutoReplySequence((prev) => [
                          ...prev,
                          {
                            delayValue: 5,
                            delayUnit: 'MINUTES',
                            message:
                              'Hi {name}, your welcome offer ({offer}) coupon {coupon} is ready! Tap below to explore.',
                            includeOfferLink: true,
                          },
                        ])
                      }
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Timed Reply
                    </Button>
                  </div>

                  {autoReplySequence.map((step, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-lg border border-[#D4C0A5] bg-white space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-semibold text-[#34251E]">Send after</span>
                          <input
                            type="number"
                            min={1}
                            max={1440}
                            disabled={!isOwner}
                            value={step.delayValue}
                            onChange={(e) => {
                              const val = Math.max(1, Number(e.target.value) || 1);
                              setAutoReplySequence((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, delayValue: val } : item)),
                              );
                            }}
                            className="w-20 border border-[#D4C0A5] rounded px-2 py-1 text-xs"
                          />
                          <select
                            disabled={!isOwner}
                            value={step.delayUnit}
                            onChange={(e) => {
                              const unit = e.target.value === 'HOURS' ? 'HOURS' : 'MINUTES';
                              setAutoReplySequence((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, delayUnit: unit } : item)),
                              );
                            }}
                            className="border border-[#D4C0A5] rounded px-2 py-1 text-xs bg-white"
                          >
                            <option value="MINUTES">Minutes</option>
                            <option value="HOURS">Hours</option>
                          </select>
                        </div>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            disabled={!isOwner}
                            onClick={() =>
                              setAutoReplySequence((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="text-[#B94A48] hover:opacity-80 cursor-pointer"
                            title="Remove step"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      <textarea
                        rows={2}
                        disabled={!isOwner}
                        value={step.message}
                        onChange={(e) =>
                          setAutoReplySequence((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, message: e.target.value } : item)),
                          )
                        }
                        className="w-full border border-[#D4C0A5] rounded px-3 py-1.5 text-xs focus:outline-none focus:border-[#49352A]"
                      />
                      {(() => {
                        const st = cfg?.scheduledStepStatuses?.[idx];
                        if (!st) {
                          return (
                            <p className="text-[11px] text-[#958273]">
                              Status: Not triggered yet
                            </p>
                          );
                        }
                        const displayState = (st.deliveryStatus || st.status || 'PENDING').toUpperCase();
                        const isErr = displayState === 'FAILED';
                        const isOk = displayState === 'SENT' || displayState === 'DELIVERED' || displayState === 'READ';
                        return (
                          <div className="text-[11px] flex flex-wrap items-center justify-between gap-2 pt-1">
                            <div>
                              <span className="font-medium text-[#34251E]">Delivery Status: </span>
                              <span
                                className={
                                  isErr
                                    ? 'text-[#B94A48] font-semibold'
                                    : isOk
                                      ? 'text-[#47785B] font-semibold'
                                      : 'text-[#B45309] font-semibold'
                                }
                              >
                                {displayState}
                              </span>
                              {st.customerName && (
                                <span className="text-[#958273] ml-1.5">
                                  ({st.customerName} · {st.toPhone})
                                </span>
                              )}
                            </div>
                            {st.error && (
                              <p className="w-full text-[#B94A48] break-all">
                                Error: {st.error}
                              </p>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  ))}
                </div>
              </div>

              {/* Step 2: Google Sheets Auto-Sync */}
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
                        Click below to automatically create a ready-to-use Google Sheet for WhatsApp leads.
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

              {/* Step 3: Meta WhatsApp Cloud API Credentials */}
              <div className="pt-4 border-t border-[#E8DCC8] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[#49352A]" />
                    <h3 className="text-sm font-semibold text-[#34251E]">
                      Step 3 · Meta WhatsApp Cloud Webhook (Your Business)
                    </h3>
                  </div>
                  <span className="text-[11px] text-[#958273]">Encrypted per property</span>
                </div>

                {cfg?.webhookUrl && (
                  <div className="p-3.5 rounded-lg border border-[#E8DCC8] bg-[#F7F3EC]/70 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-semibold text-[#34251E] block">
                          Webhook Callback URL (copy into Meta App → WhatsApp → Configuration):
                        </span>
                        <code className="text-[#49352A] break-all">{cfg.webhookUrl}</code>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          await navigator.clipboard.writeText(cfg.webhookUrl);
                          setCopiedWebhook(true);
                          setTimeout(() => setCopiedWebhook(false), 1800);
                        }}
                      >
                        {copiedWebhook ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedWebhook ? 'Copied' : 'Copy'}
                      </Button>
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-[#34251E]">
                    WhatsApp API Provider
                  </label>
                  <select
                    disabled={!isOwner}
                    value={provider}
                    onChange={(e) => setProvider(e.target.value as 'META' | 'DOTPE')}
                    className="w-full bg-white border border-[#D4C0A5] rounded px-3.5 py-2 text-sm focus:outline-none focus:border-[#49352A]"
                  >
                    <option value="META">Meta WhatsApp Cloud API</option>
                    <option value="DOTPE">DotPe WhatsApp API</option>
                  </select>
                </div>

                {provider === 'DOTPE' ? (
                  <div className="p-4 rounded-lg bg-[#ECFDF3]/70 border border-[#86EFAC] space-y-3">
                    <p className="text-xs font-semibold text-[#166534]">
                      DotPe WhatsApp Credentials (paste the Webhook Callback URL above into DotPe Merchant Panel → API → Webhook)
                    </p>
                    <div className="grid sm:grid-cols-2 gap-4">
                      <Input
                        label="DotPe WABA Number (with 91)"
                        placeholder="e.g. 917060111542"
                        disabled={!isOwner}
                        value={dotpeWabaNumber}
                        onChange={(e) => setDotpeWabaNumber(e.target.value)}
                      />
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label className="block text-sm font-medium text-[#34251E]">
                            DotPe API Key (Dotpe-Api-Key)
                          </label>
                          {cfg?.cloudIntegration.dotpeApiKeyConfigured && (
                            <Badge tone="success">
                              Saved{cfg.cloudIntegration.dotpeApiKeyHint ? ` ••••${cfg.cloudIntegration.dotpeApiKeyHint}` : ''}
                            </Badge>
                          )}
                        </div>
                        <input
                          type="password"
                          disabled={!isOwner}
                          value={dotpeApiKey}
                          onChange={(e) => setDotpeApiKey(e.target.value)}
                          placeholder={
                            cfg?.cloudIntegration.dotpeApiKeyConfigured
                              ? 'Leave blank to keep saved DotPe API key'
                              : 'Paste dpmat-... API key'
                          }
                          className="w-full bg-white border border-[#D4C0A5] rounded px-3.5 py-2 text-sm focus:outline-none focus:border-[#49352A]"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-sm font-medium text-[#34251E]">
                          Webhook Verify Token
                        </label>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!webhookVerifyToken) return;
                            await navigator.clipboard.writeText(webhookVerifyToken);
                            setCopiedToken(true);
                            setTimeout(() => setCopiedToken(false), 1800);
                          }}
                          className="inline-flex items-center gap-1 text-xs text-[#49352A] underline cursor-pointer"
                        >
                          {copiedToken ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          {copiedToken ? 'Copied' : 'Copy Token'}
                        </button>
                      </div>
                      <input
                        type="text"
                        disabled={!isOwner}
                        value={webhookVerifyToken}
                        onChange={(e) => setWebhookVerifyToken(e.target.value)}
                        placeholder="Minimum 8 characters"
                        className="w-full bg-white border border-[#D4C0A5] rounded px-3.5 py-2 text-sm font-mono focus:outline-none focus:border-[#49352A]"
                      />
                    </div>

                    <div className="grid sm:grid-cols-2 gap-4">
                      <Input
                        label="Meta Phone Number ID"
                        placeholder="e.g. 123456789012345"
                        disabled={!isOwner}
                        value={phoneNumberId}
                        onChange={(e) => setPhoneNumberId(e.target.value)}
                      />
                      <Input
                        label="WABA ID (Optional)"
                        placeholder="WhatsApp Business Account ID"
                        disabled={!isOwner}
                        value={wabaId}
                        onChange={(e) => setWabaId(e.target.value)}
                      />
                    </div>

                    <div className="grid sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label className="block text-sm font-medium text-[#34251E]">
                            Meta App Secret
                          </label>
                          {cfg?.cloudIntegration.appSecretConfigured && (
                            <Badge tone="success">
                              Saved{cfg.cloudIntegration.appSecretHint ? ` ••••${cfg.cloudIntegration.appSecretHint}` : ''}
                            </Badge>
                          )}
                        </div>
                        <input
                          type="password"
                          autoComplete="new-password"
                          disabled={!isOwner}
                          value={appSecret}
                          onChange={(e) => setAppSecret(e.target.value)}
                          placeholder={
                            cfg?.cloudIntegration.appSecretConfigured
                              ? 'Enter new secret to rotate'
                              : 'From Meta App Settings → Basic'
                          }
                          className="w-full bg-white border border-[#D4C0A5] rounded px-3.5 py-2 text-sm focus:outline-none focus:border-[#49352A]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label className="block text-sm font-medium text-[#34251E]">
                            Access Token (Optional)
                          </label>
                          {cfg?.cloudIntegration.accessTokenConfigured && (
                            <Badge tone="success">
                              Saved{cfg.cloudIntegration.accessTokenHint ? ` ••••${cfg.cloudIntegration.accessTokenHint}` : ''}
                            </Badge>
                          )}
                        </div>
                        <input
                          type="password"
                          autoComplete="new-password"
                          disabled={!isOwner}
                          value={accessToken}
                          onChange={(e) => setAccessToken(e.target.value)}
                          placeholder={
                            cfg?.cloudIntegration.accessTokenConfigured
                              ? 'Enter new token to rotate'
                              : 'System User Permanent Token'
                          }
                          className="w-full bg-white border border-[#D4C0A5] rounded px-3.5 py-2 text-sm focus:outline-none focus:border-[#49352A]"
                        />
                      </div>
                    </div>
                  </>
                )}
              </div>

              {isOwner && (
                <div className="pt-2 flex justify-end">
                  <Button type="submit" disabled={saving}>
                    {saving ? 'Saving...' : 'Save WhatsApp Settings'}
                  </Button>
                </div>
              )}
            </form>
          </Card>
        </div>

        {/* Step 4: Direct WhatsApp QR Card */}
        <Card className="lg:col-span-5 p-6 space-y-5 text-center sticky top-6">
          <div>
            <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
              Step 4 · Direct WhatsApp QR Code
            </h2>
            <p className="text-xs text-[#47785B] font-medium mt-0.5">
              Scanning opens WhatsApp directly with your pre-filled message
            </p>
          </div>

          {cfg?.pngDataUrl && (
            <div className="bg-[#F7F3EC] p-5 rounded-xl border border-[#D4C0A5] inline-block">
              <img src={cfg.pngDataUrl} alt="WhatsApp QR" className="w-48 h-48 mx-auto" />
            </div>
          )}

          <p className="text-xs text-[#958273] break-all px-2">
            {cfg?.qrTargetUrl || cfg?.waMeUrl || cfg?.publicUrl}
          </p>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <a
              href={`${getApiBaseUrl()}/whatsapp/qr/download?format=png`}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-[#D4C0A5] bg-white text-[#34251E] hover:bg-[#F7F3EC]"
            >
              <Download className="w-3.5 h-3.5" />
              Download PNG
            </a>

            <a
              href={`${getApiBaseUrl()}/whatsapp/qr/download?format=svg`}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-[#D4C0A5] bg-white text-[#34251E] hover:bg-[#F7F3EC]"
            >
              <Download className="w-3.5 h-3.5" />
              Download SVG
            </a>

            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                const target = cfg?.qrTargetUrl || cfg?.waMeUrl || cfg?.publicUrl;
                if (!target) return;
                await navigator.clipboard.writeText(target);
                setCopiedUrl(true);
                setTimeout(() => setCopiedUrl(false), 1800);
              }}
            >
              {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedUrl ? 'Copied' : 'Copy Link'}
            </Button>

            {cfg?.waMeUrl ? (
              <a
                href={cfg.waMeUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-[#49352A] text-white hover:bg-[#34251E]"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Preview WhatsApp
              </a>
            ) : (
              <Button size="sm" variant="secondary" disabled>
                Add Number First
              </Button>
            )}
          </div>

          {isOwner && (
            <div className="pt-2 border-t border-[#E8DCC8]">
              <Button size="sm" variant="ghost" onClick={() => void handleRegenerateQr()}>
                <RefreshCw className="w-3.5 h-3.5" />
                Regenerate QR
              </Button>
            </div>
          )}
        </Card>
      </div>

      {/* Leads Table */}
      <Card className="overflow-hidden">
        <div className="p-5 border-b border-[#E8DCC8] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
              Received WhatsApp Leads
            </h2>
            <p className="text-xs text-[#958273]">
              Incoming WhatsApp messages captured automatically from Meta webhooks
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-[#958273] absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search name, phone, message..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="bg-white border border-[#D4C0A5] rounded pl-9 pr-3 py-1.5 text-sm"
              />
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                void queryClient.invalidateQueries({ queryKey: ['whatsapp-leads'] });
                void queryClient.invalidateQueries({ queryKey: ['whatsapp-stats'] });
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
                <th className="px-5 py-3.5">Customer Name</th>
                <th className="px-5 py-3.5">WhatsApp Number</th>
                <th className="px-5 py-3.5">Incoming Message</th>
                <th className="px-5 py-3.5">Message ID</th>
                <th className="px-5 py-3.5">Sheets Sync</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DCC8]">
              {(leads?.items ?? []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-[#958273]">
                    No WhatsApp leads recorded yet. Leads appear automatically once Meta sends incoming message webhooks.
                  </td>
                </tr>
              ) : (
                leads?.items.map((lead) => (
                  <tr key={lead.id} className="hover:bg-[#F7F3EC]/50">
                    <td className="px-5 py-3.5 text-xs text-[#49352A] whitespace-nowrap">
                      {new Date(lead.messageTimestamp).toLocaleString()}
                    </td>
                    <td className="px-5 py-3.5 font-medium text-[#34251E]">
                      {lead.customerName}
                    </td>
                    <td className="px-5 py-3.5 text-[#49352A] tabular-nums">
                      {lead.phoneNumber || lead.whatsappId}
                    </td>
                    <td className="px-5 py-3.5 text-[#302720] max-w-sm truncate">
                      {lead.incomingMessage}
                    </td>
                    <td className="px-5 py-3.5 text-xs font-mono text-[#958273] max-w-[140px] truncate">
                      {lead.messageId}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5">
                          <Badge
                            tone={
                              lead.syncStatus === 'SYNCED'
                                ? 'success'
                                : lead.syncStatus === 'FAILED'
                                  ? 'error'
                                  : 'neutral'
                            }
                          >
                            {lead.syncStatus}
                          </Badge>
                          {lead.syncStatus !== 'SYNCED' && cfg?.spreadsheetId && (
                            <button
                              type="button"
                              onClick={() => void handleRetrySync(lead.id)}
                              title={lead.syncError || 'Sync lead to Google Sheets'}
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-xs text-[#B94A48] hover:bg-[#B94A48]/10 rounded cursor-pointer"
                            >
                              <RefreshCw className="w-3 h-3" />
                              Sync
                            </button>
                          )}
                        </div>
                        {lead.syncStatus === 'FAILED' && lead.syncError && (
                          <p className="text-[11px] text-[#B94A48] max-w-[240px] break-words">
                            {lead.syncError}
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

        {leads && leads.pagination.totalPages > 1 && (
          <div className="px-5 py-3.5 border-t border-[#E8DCC8] flex items-center justify-between text-xs text-[#958273]">
            <span>
              Page {leads.pagination.page} of {leads.pagination.totalPages} (
              {leads.pagination.total} total)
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
                disabled={page >= leads.pagination.totalPages}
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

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
  AlertCircle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { apiRequest, getApiBaseUrl, ApiError } from '../services/apiClient';
import { useAuth } from '../hooks/useAuth';
import { Button, Card, Input, Badge } from '../components/ui';
import type {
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
  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [wabaId, setWabaId] = useState('');
  const [spreadsheetIdOrUrl, setSpreadsheetIdOrUrl] = useState('');
  const [sheetName, setSheetName] = useState('WhatsApp Leads');

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const configQuery = useQuery({
    queryKey: ['whatsapp-config', activeBusiness?.id],
    queryFn: () => apiRequest<{ config: WhatsAppConfigRecord }>('/whatsapp/config'),
    enabled: Boolean(activeBusiness?.id),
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

  useEffect(() => {
    const cfg = configQuery.data?.config;
    if (!cfg) return;
    setEnabled(cfg.enabled);
    setBusinessName(cfg.businessName);
    setWhatsappNumber(cfg.whatsappNumber);
    setDefaultMessage(cfg.defaultMessage);
    setPhoneNumberId(cfg.phoneNumberId ?? '');
    setWabaId(cfg.wabaId ?? '');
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
          phoneNumberId: phoneNumberId.trim() || null,
          wabaId: wabaId.trim() || null,
          spreadsheetIdOrUrl: spreadsheetIdOrUrl.trim() || null,
          sheetName,
        }),
      });
      await queryClient.invalidateQueries({ queryKey: ['whatsapp-config'] });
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

  const cfg = configQuery.data?.config;
  const stats = statsQuery.data?.stats;
  const leads = leadsQuery.data;
  const isOwner = activeBusiness?.role === 'OWNER';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#D4C0A5] pb-4">
        <div>
          <h1 className="font-editorial text-3xl font-semibold text-[#34251E]">
            WhatsApp QR Management
          </h1>
          <p className="text-sm text-[#958273] mt-0.5">
            Capture customer leads via Meta WhatsApp Cloud API webhooks after guests send a prefilled message.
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
          className={`p-3.5 rounded border text-sm ${
            notice.type === 'success'
              ? 'border-[#47785B]/40 bg-[#47785B]/10 text-[#47785B]'
              : 'border-[#B94A48]/40 bg-[#B94A48]/10 text-[#B94A48]'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Meta Cloud API Configuration Status */}
      {cfg && (!cfg.cloudIntegration.webhookVerifyTokenConfigured || !cfg.cloudIntegration.appSecretConfigured) && (
        <div className="p-4 rounded border border-[#D4C0A5] bg-[#E8DCC8]/50 text-sm text-[#34251E] flex gap-3">
          <AlertCircle className="w-5 h-5 shrink-0 text-[#49352A] mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">Meta WhatsApp Cloud API Credentials Required on Backend</p>
            <p className="text-xs text-[#49352A]/85">
              QR links work immediately once you enter your WhatsApp number below, while automatic lead capture requires configuring{' '}
              <code>WHATSAPP_WEBHOOK_VERIFY_TOKEN</code>, <code>WHATSAPP_APP_SECRET</code>,{' '}
              <code>WHATSAPP_ACCESS_TOKEN</code>, and <code>WHATSAPP_PHONE_NUMBER_ID</code> in your backend environment and subscribing your Meta app to{' '}
              <code>messages</code> webhooks.
            </p>
          </div>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-5">
          <p className="text-xs text-[#958273] uppercase tracking-wider">Total WhatsApp Leads</p>
          <p className="text-3xl font-semibold text-[#34251E] mt-2 tabular-nums">
            {stats?.totalLeads ?? '—'}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-[#958273] uppercase tracking-wider">Today&apos;s Leads</p>
          <p className="text-3xl font-semibold text-[#47785B] mt-2 tabular-nums">
            {stats?.todayLeads ?? '—'}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-[#958273] uppercase tracking-wider">Webhook Security</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge tone={cfg?.cloudIntegration.webhookVerifyTokenConfigured ? 'success' : 'warning'}>
              {cfg?.cloudIntegration.webhookVerifyTokenConfigured ? 'Verify Token Set' : 'Verify Token Missing'}
            </Badge>
            <Badge tone={cfg?.cloudIntegration.appSecretConfigured ? 'success' : 'warning'}>
              {cfg?.cloudIntegration.appSecretConfigured ? 'Signature Verified' : 'App Secret Missing'}
            </Badge>
          </div>
        </Card>
      </div>

      {/* Config + QR Card */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-7 p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-[#E8DCC8] pb-3">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-[#49352A]" />
              <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
                WhatsApp Chat &amp; Webhook Settings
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
              Enable WhatsApp QR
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
                label="WhatsApp Business Number (with country code)"
                placeholder="+919876543210"
                disabled={!isOwner}
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-[#34251E]">
                Predefined Customer Message
              </label>
              <textarea
                rows={3}
                disabled={!isOwner}
                value={defaultMessage}
                onChange={(e) => setDefaultMessage(e.target.value)}
                className="w-full bg-white border border-[#D4C0A5] rounded px-3.5 py-2 text-sm focus:outline-none focus:border-[#49352A]"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <Input
                label="Meta Phone Number ID"
                placeholder="e.g. 123456789012345"
                hint="Matches incoming Meta webhook events to this property"
                disabled={!isOwner}
                value={phoneNumberId}
                onChange={(e) => setPhoneNumberId(e.target.value)}
              />
              <Input
                label="WhatsApp Business Account ID (Optional)"
                placeholder="WABA ID"
                disabled={!isOwner}
                value={wabaId}
                onChange={(e) => setWabaId(e.target.value)}
              />
            </div>

            {cfg?.webhookUrl && (
              <div className="p-3 rounded border border-[#E8DCC8] bg-[#F7F3EC]/60 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="font-semibold text-[#34251E]">Meta Webhook Callback URL: </span>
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
                </Button>
              </div>
            )}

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
                  {saving ? 'Saving...' : 'Save WhatsApp Settings'}
                </Button>
              </div>
            )}
          </form>
        </Card>

        {/* QR Code & Redirect Preview */}
        <Card className="lg:col-span-5 p-6 space-y-4 text-center">
          <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
            WhatsApp Lead QR Code
          </h2>
          {cfg?.pngDataUrl && (
            <div className="bg-[#F7F3EC] p-4 rounded-lg border border-[#D4C0A5] inline-block">
              <img src={cfg.pngDataUrl} alt="WhatsApp QR" className="w-48 h-48 mx-auto" />
            </div>
          )}

          <p className="text-xs text-[#958273] break-all">
            {cfg?.qrTargetUrl || cfg?.waMeUrl || cfg?.publicUrl}
          </p>
          <p className="text-[11px] text-[#47785B] font-medium">
            Scanning this QR opens WhatsApp directly with your pre-filled message.
          </p>

          <div className="flex flex-wrap justify-center gap-2 pt-2">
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
              {copiedUrl ? 'Copied' : 'Copy URL'}
            </Button>

            <a
              href={`${getApiBaseUrl()}/whatsapp/qr/download?format=png`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-[#D4C0A5] bg-white text-[#34251E] hover:bg-[#F7F3EC]"
            >
              <Download className="w-3.5 h-3.5" />
              Download PNG
            </a>

            <a
              href={`${getApiBaseUrl()}/whatsapp/qr/download?format=svg`}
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

            {cfg?.waMeUrl && (
              <a
                href={cfg.waMeUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-[#49352A] text-white hover:bg-[#34251E]"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Preview WhatsApp
              </a>
            )}
          </div>
        </Card>
      </div>

      {/* Leads Table */}
      <Card className="overflow-hidden">
        <div className="p-4 border-b border-[#E8DCC8] flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
            Received WhatsApp Leads
          </h2>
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
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F7F3EC] border-b border-[#D4C0A5] text-xs uppercase text-[#958273]">
              <tr>
                <th className="px-4 py-3">Date / Time</th>
                <th className="px-4 py-3">Customer Name</th>
                <th className="px-4 py-3">WhatsApp Number / ID</th>
                <th className="px-4 py-3">Incoming Message</th>
                <th className="px-4 py-3">Message ID</th>
                <th className="px-4 py-3">Sheets Sync</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DCC8]">
              {(leads?.items ?? []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#958273]">
                    No WhatsApp leads recorded yet. Leads appear automatically when a customer sends a message and Meta delivers the webhook event.
                  </td>
                </tr>
              ) : (
                leads?.items.map((lead) => (
                  <tr key={lead.id} className="hover:bg-[#F7F3EC]/50">
                    <td className="px-4 py-3 text-xs text-[#49352A] whitespace-nowrap">
                      {new Date(lead.messageTimestamp).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 font-medium text-[#34251E]">
                      {lead.customerName}
                    </td>
                    <td className="px-4 py-3 text-[#49352A] tabular-nums">
                      {lead.phoneNumber || lead.whatsappId}
                    </td>
                    <td className="px-4 py-3 text-[#302720] max-w-sm truncate">
                      {lead.incomingMessage}
                    </td>
                    <td className="px-4 py-3 text-xs font-mono text-[#958273] max-w-[140px] truncate">
                      {lead.messageId}
                    </td>
                    <td className="px-4 py-3">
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
                        {lead.syncStatus === 'FAILED' && (
                          <button
                            type="button"
                            onClick={() => void handleRetrySync(lead.id)}
                            title={lead.syncError || 'Retry Google Sheets sync'}
                            className="p-1 text-[#B94A48] hover:bg-[#B94A48]/10 rounded cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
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
          <div className="px-4 py-3 border-t border-[#E8DCC8] flex items-center justify-between text-xs text-[#958273]">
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

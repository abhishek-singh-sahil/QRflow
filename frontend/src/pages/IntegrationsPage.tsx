import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import {
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Link2,
  Unlink,
  Plus,
  Building2,
  Users,
  Upload,
  ExternalLink,
  RefreshCw,
  Download,
  Copy,
  Monitor,
  Check,
} from 'lucide-react';
import { apiRequest, ApiError, BACKEND_ORIGIN, resolveApiAssetUrl } from '../services/apiClient';
import { useAuth } from '../hooks/useAuth';
import { Button, Card, Input, Badge, SkeletonWorkspaceSplit } from '../components/ui';
import type { WhatsAppConfigRecord } from '../types';

interface GoogleStatusResponse {
  configured: boolean;
  oauthConfigured?: boolean;
  serviceAccountConfigured?: boolean;
  connected: boolean;
  integration: {
    id: string;
    googleAccountEmail: string;
    status: string;
    lastError: string | null;
  } | null;
}

export default function IntegrationsPage() {
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { activeBusiness, refreshProfile, hasModuleAccess } = useAuth();

  const [selectedFormId, setSelectedFormId] = useState('');
  const [selectedSpreadsheetId, setSelectedSpreadsheetId] = useState('');
  const [selectedSpreadsheetTitle, setSelectedSpreadsheetTitle] = useState('');
  const [selectedSpreadsheetUrl, setSelectedSpreadsheetUrl] = useState<string | null>(null);
  const [sheetName, setSheetName] = useState('Submissions');
  const [tabs, setTabs] = useState<string[]>([]);
  const [newSheetTitle, setNewSheetTitle] = useState('');

  const [bizName, setBizName] = useState(activeBusiness?.name ?? '');
  const [retentionDays, setRetentionDays] = useState(activeBusiness?.retentionDays ?? 365);
  const [privacyNotice, setPrivacyNotice] = useState(activeBusiness?.privacyNotice ?? '');

  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');

  const [newPropName, setNewPropName] = useState('');

  const [paySheetInput, setPaySheetInput] = useState('');
  const [payTabInput, setPayTabInput] = useState('Entry Payments');
  const [waSheetInput, setWaSheetInput] = useState('');
  const [waTabInput, setWaTabInput] = useState('WhatsApp Leads');

  const [resHotelCode, setResHotelCode] = useState('260');
  const [resUsername, setResUsername] = useState('amitashg@hotmail.com');
  const [resPassword, setResPassword] = useState('divine!123');
  const [resForwardUrl, setResForwardUrl] = useState('https://management.moteldivine.com/webapi/bookings-update');
  const [resSheetInput, setResSheetInput] = useState('');
  const [resTabInput, setResTabInput] = useState('ResAvenue Bookings');
  const [savingResAvenue, setSavingResAvenue] = useState(false);

  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [downloadingApp, setDownloadingApp] = useState(false);

  const backendSocketUrl = BACKEND_ORIGIN;

  const handleCopy = (key: string, value: string) => {
    void navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleDownloadDesktopApp = async () => {
    setDownloadingApp(true);
    try {
      const apiBase = import.meta.env.VITE_API_URL || '/api';
      const token =
        localStorage.getItem('qrflow_access_token') ||
        localStorage.getItem('accessToken') ||
        '';
      const res = await fetch(`${apiBase}/logs/download-agent?resolve=1`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Download unavailable');
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('application/json')) {
        const data = (await res.json()) as { url?: string };
        if (data.url) {
          window.location.assign(data.url);
          setNotice({
            type: 'success',
            text: 'Downloading HotMag-Reception.exe — if Windows SmartScreen appears, click More info -> Run anyway.',
          });
          return;
        }
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'HotMag-Reception.exe';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Could not download HotMag Reception.' });
    } finally {
      setDownloadingApp(false);
    }
  };

  useEffect(() => {
    if (searchParams.get('googleConnected') === 'true') {
      setNotice({ type: 'success', text: 'Google account connected successfully.' });
    } else if (searchParams.get('googleError')) {
      setNotice({
        type: 'error',
        text: `Google connection failed: ${searchParams.get('googleError')}`,
      });
    }
  }, [searchParams]);

  useEffect(() => {
    if (activeBusiness) {
      setBizName(activeBusiness.name);
      setRetentionDays(activeBusiness.retentionDays ?? 365);
      setPrivacyNotice(activeBusiness.privacyNotice ?? '');
    }
  }, [activeBusiness]);

  const googleStatusQuery = useQuery({
    queryKey: ['google-status', activeBusiness?.id],
    queryFn: () => apiRequest<GoogleStatusResponse>('/integrations/google/status'),
    enabled: Boolean(activeBusiness?.id),
  });

  const whatsAppConfigQuery = useQuery({
    queryKey: ['whatsapp-config', activeBusiness?.id],
    queryFn: () => apiRequest<{ config: WhatsAppConfigRecord }>('/whatsapp/config'),
    enabled: Boolean(activeBusiness?.id) && hasModuleAccess('whatsapp'),
  });

  const resAvenueConfigQuery = useQuery({
    queryKey: ['resavenue-config', activeBusiness?.id],
    queryFn: () =>
      apiRequest<{
        webhookUrl: string;
        config: {
          hotelCode: string;
          username: string;
          password: string;
          forwardUrl: string | null;
          spreadsheetId: string | null;
          spreadsheetTitle: string | null;
          spreadsheetUrl: string | null;
          sheetName: string;
          enabled: boolean;
        };
      }>('/external-logs/resavenue/config'),
    enabled: Boolean(activeBusiness?.id) && hasModuleAccess('booking_resavenue'),
  });

  useEffect(() => {
    if (whatsAppConfigQuery.data?.config) {
      setWaSheetInput(whatsAppConfigQuery.data.config.spreadsheetId ?? '');
      setWaTabInput(whatsAppConfigQuery.data.config.sheetName || 'WhatsApp Leads');
    }
  }, [whatsAppConfigQuery.data]);

  useEffect(() => {
    const cfg = resAvenueConfigQuery.data?.config;
    if (cfg) {
      setResHotelCode(cfg.hotelCode || '260');
      setResUsername(cfg.username || 'amitashg@hotmail.com');
      setResPassword(cfg.password || 'divine!123');
      setResForwardUrl(cfg.forwardUrl ?? '');
      setResSheetInput(cfg.spreadsheetId ?? '');
      setResTabInput(cfg.sheetName || 'ResAvenue Bookings');
    }
  }, [resAvenueConfigQuery.data]);

  const handleSaveResAvenue = async () => {
    setSavingResAvenue(true);
    try {
      const matched = spreadsheetsQuery.data?.spreadsheets.find((s) => s.id === resSheetInput);
      await apiRequest('/external-logs/resavenue/config', {
        method: 'PUT',
        body: JSON.stringify({
          hotelCode: resHotelCode,
          username: resUsername,
          password: resPassword,
          forwardUrl: resForwardUrl || null,
          spreadsheetId: resSheetInput || null,
          spreadsheetTitle: matched?.name ?? resAvenueConfigQuery.data?.config?.spreadsheetTitle ?? null,
          spreadsheetUrl: matched?.url ?? resAvenueConfigQuery.data?.config?.spreadsheetUrl ?? null,
          sheetName: resTabInput || 'ResAvenue Bookings',
          enabled: true,
        }),
      });
      await queryClient.invalidateQueries({ queryKey: ['resavenue-config', activeBusiness?.id] });
      setNotice({ type: 'success', text: 'ResAvenue webhook & Google Sheet settings saved.' });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to save ResAvenue settings',
      });
    } finally {
      setSavingResAvenue(false);
    }
  };

  const handleCreateResAvenueSheet = async () => {
    try {
      const res = await apiRequest<{
        config: { spreadsheetId: string; sheetName: string };
      }>('/external-logs/resavenue/create-sheet', { method: 'POST' });
      setResSheetInput(res.config.spreadsheetId);
      setResTabInput(res.config.sheetName || 'ResAvenue Bookings');
      await queryClient.invalidateQueries({ queryKey: ['resavenue-config', activeBusiness?.id] });
      setNotice({ type: 'success', text: 'Created & linked "HotMag — ResAvenue Bookings" Google Sheet.' });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Could not create ResAvenue Google Sheet',
      });
    }
  };

  const spreadsheetsQuery = useQuery({
    queryKey: ['google-spreadsheets', activeBusiness?.id],
    queryFn: () =>
      apiRequest<{
        spreadsheets: Array<{ id: string; name: string; url: string | null }>;
      }>('/integrations/google/spreadsheets'),
    enabled: Boolean(googleStatusQuery.data?.connected),
  });

  const teamQuery = useQuery({
    queryKey: ['team', activeBusiness?.id],
    queryFn: () =>
      apiRequest<{
        members: Array<{
          id: string;
          fullName: string;
          email: string;
          role: string;
        }>;
      }>('/auth/team'),
    enabled: Boolean(activeBusiness?.id),
  });

  const handleConnectGoogle = async () => {
    try {
      const res = await apiRequest<{ authUrl: string }>('/integrations/google/connect?mode=json');
      window.location.href = res.authUrl;
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to start Google OAuth flow',
      });
    }
  };

  const handleDisconnectGoogle = async () => {
    await apiRequest('/integrations/google/disconnect', { method: 'POST' });
    await queryClient.invalidateQueries({ queryKey: ['google-status'] });
    setNotice({ type: 'success', text: 'Google account disconnected.' });
  };

  const handleSelectSpreadsheet = async (sheetId: string) => {
    setSelectedSpreadsheetId(sheetId);
    const found = spreadsheetsQuery.data?.spreadsheets.find((s) => s.id === sheetId);
    setSelectedSpreadsheetTitle(found?.name ?? 'Spreadsheet');
    setSelectedSpreadsheetUrl(found?.url ?? null);
    if (!sheetId) {
      setTabs([]);
      return;
    }
    try {
      const info = await apiRequest<{ sheets: string[] }>(
        `/integrations/google/spreadsheets/${sheetId}/tabs`,
      );
      setTabs(info.sheets);
      if (info.sheets[0]) setSheetName(info.sheets[0]);
    } catch {
      setTabs([]);
    }
  };

  const handleCreateSpreadsheet = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{
        spreadsheet: { spreadsheetId: string; title: string; url: string | null; sheetName: string };
      }>('/integrations/google/spreadsheets', {
        method: 'POST',
        body: JSON.stringify({ title: newSheetTitle, sheetName: 'Submissions' }),
      });
      setSelectedSpreadsheetId(res.spreadsheet.spreadsheetId);
      setSelectedSpreadsheetTitle(res.spreadsheet.title);
      setSelectedSpreadsheetUrl(res.spreadsheet.url);
      setSheetName(res.spreadsheet.sheetName);
      setNewSheetTitle('');
      await queryClient.invalidateQueries({ queryKey: ['google-spreadsheets'] });
      setNotice({ type: 'success', text: `Created spreadsheet "${res.spreadsheet.title}".` });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Could not create spreadsheet',
      });
    }
  };

  const handleLinkFormToSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFormId || !selectedSpreadsheetId) return;
    try {
      await apiRequest(`/forms/${selectedFormId}/sync-settings`, {
        method: 'POST',
        body: JSON.stringify({
          spreadsheetId: selectedSpreadsheetId,
          ...(selectedSpreadsheetTitle.trim()
            ? { spreadsheetTitle: selectedSpreadsheetTitle.trim() }
            : {}),
          ...(selectedSpreadsheetUrl ? { spreadsheetUrl: selectedSpreadsheetUrl } : {}),
          sheetName,
          isActive: true,
        }),
      });
      await queryClient.invalidateQueries({ queryKey: ['forms'] });
      setNotice({ type: 'success', text: 'Form linked to Google Sheet successfully.' });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to link spreadsheet',
      });
    }
  };

  const handleUpdateBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/auth/business', {
        method: 'PUT',
        body: JSON.stringify({
          name: bizName,
          retentionDays: Number(retentionDays),
          privacyNotice: privacyNotice || null,
        }),
      });
      await refreshProfile();
      setNotice({ type: 'success', text: 'Property profile updated.' });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Update failed',
      });
    }
  };

  const handleBusinessLogo = async (file: File) => {
    const fd = new FormData();
    fd.append('logo', file);
    await apiRequest('/forms/business-logo', { method: 'POST', body: fd });
    await refreshProfile();
    setNotice({ type: 'success', text: 'Property logo uploaded.' });
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/auth/team', {
        method: 'POST',
        body: JSON.stringify({
          fullName: staffName,
          email: staffEmail,
          password: staffPassword,
          role: 'STAFF',
        }),
      });
      setStaffName('');
      setStaffEmail('');
      setStaffPassword('');
      await queryClient.invalidateQueries({ queryKey: ['team'] });
      setNotice({ type: 'success', text: 'Staff member added.' });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to add staff member',
      });
    }
  };

  const handleCreateProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/auth/businesses', {
        method: 'POST',
        body: JSON.stringify({ name: newPropName, category: 'HOTEL' }),
      });
      setNewPropName('');
      await refreshProfile();
      setNotice({ type: 'success', text: 'New property created and activated.' });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to create property',
      });
    }
  };

  const handleValidateSpreadsheet = async (spreadsheetIdOrUrl: string, tabName: string) => {
    if (!spreadsheetIdOrUrl.trim()) {
      setNotice({ type: 'error', text: 'Enter a Google Spreadsheet ID or URL first.' });
      return;
    }
    try {
      const res = await apiRequest<{
        spreadsheetId: string;
        title: string;
        sheets: string[];
        sheetReady: boolean;
      }>('/integrations/google/validate-spreadsheet', {
        method: 'POST',
        body: JSON.stringify({ spreadsheetIdOrUrl, sheetName: tabName }),
      });
      setNotice({
        type: 'success',
        text: `Connected to "${res.title}" (${res.spreadsheetId}). Tabs found: ${res.sheets.join(', ')}.`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Spreadsheet access check failed',
      });
    }
  };

  const handleSaveModuleSheet = async (
    module: 'payments' | 'whatsapp',
    spreadsheetIdOrUrl: string,
    tabName: string,
  ) => {
    try {
      await apiRequest(`/${module}/config`, {
        method: 'PUT',
        body: JSON.stringify({
          spreadsheetIdOrUrl: spreadsheetIdOrUrl.trim() || null,
          sheetName: tabName,
        }),
      });
      await queryClient.invalidateQueries({
        queryKey: [module === 'payments' ? 'payment-config' : 'whatsapp-config'],
      });
      setNotice({
        type: 'success',
        text: `${module === 'payments' ? 'QR Payment' : 'WhatsApp Leads'} spreadsheet mapping saved.`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to save spreadsheet mapping',
      });
    }
  };

  const handleSyncModuleNow = async (module: 'payments' | 'whatsapp') => {
    try {
      const res = await apiRequest<{
        totalChecked: number;
        synced: number;
        failed: number;
        lastError: string | null;
      }>(`/${module}/sync-unsynced`, {
        method: 'POST',
        body: JSON.stringify({ includeSynced: true }),
      });
      await queryClient.invalidateQueries({
        queryKey: [module === 'payments' ? 'payment-submissions' : 'whatsapp-leads'],
      });
      if (res.failed > 0) {
        setNotice({
          type: 'error',
          text: `Synced ${res.synced}/${res.totalChecked}. ${res.lastError || ''}`.trim(),
        });
      } else {
        setNotice({
          type: 'success',
          text:
            res.totalChecked === 0
              ? `All ${module === 'payments' ? 'payment' : 'WhatsApp'} records are already synced.`
              : `Synced ${res.synced} record(s) to Google Sheets.`,
        });
      }
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Sync failed',
      });
    }
  };

  const handleCreateModuleSheet = async (module: 'payments' | 'whatsapp') => {
    try {
      const res = await apiRequest<{
        created: { title: string; sheetName: string };
      }>(`/${module}/create-sheet`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: [module === 'payments' ? 'payment-config' : 'whatsapp-config'],
        }),
        queryClient.invalidateQueries({ queryKey: ['google-spreadsheets'] }),
      ]);
      setNotice({
        type: 'success',
        text: `Created and linked "${res.created.title}" (${res.created.sheetName}).`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Could not create spreadsheet',
      });
    }
  };

  if (googleStatusQuery.isLoading) {
    return <SkeletonWorkspaceSplit />;
  }

  const gStatus = googleStatusQuery.data;

  return (
    <div className="space-y-8">
      <div className="border-b border-[#D4C0A5] pb-4">
        <h1 className="font-editorial text-3xl font-semibold text-[#34251E]">
          Sheets &amp; Reception Settings
        </h1>
        <p className="text-sm text-[#958273] mt-0.5">
          Download HotMag Reception (.exe), copy your Business ID &amp; credentials, connect Google Sheets, and manage property staff.
        </p>
      </div>

      {/* HotMag Reception Desktop App (.exe) & Credentials */}
      <Card className="p-6 space-y-5 bg-[#FFFDF9] border-[#D4C0A5]">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E8DCC8] pb-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#34251E] text-[#E8DCC8] flex items-center justify-center shrink-0">
              <Monitor className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
                HotMag Reception Desktop App (.exe)
              </h2>
              <p className="text-xs text-[#958273] mt-0.5">
                Install on your reception Windows PC for dual-speaker voice alerts, Room Query monitor, and silent 80mm thermal printing.
              </p>
            </div>
          </div>
          <Button
            size="sm"
            loading={downloadingApp}
            onClick={() => void handleDownloadDesktopApp()}
          >
            <Download className="w-4 h-4" />
            Download HotMag-Reception.exe
          </Button>
        </div>

        <div className="grid md:grid-cols-3 gap-4">
          {[
            { key: 'bizId', label: 'Business ID (Required in App)', value: activeBusiness?.id || '' },
            { key: 'backendUrl', label: 'Backend URL (Required in App)', value: backendSocketUrl },
            { key: 'desktopKey', label: 'Desktop Key (Optional)', value: 'hotmag_reception_2026' },
          ].map((item) => (
            <div
              key={item.key}
              className="p-3.5 rounded-xl bg-[#F7F3EC] border border-[#E8DCC8] space-y-1.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#958273]">
                  {item.label}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(item.key, item.value)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#34251E] hover:text-[#47785B] cursor-pointer"
                >
                  {copiedKey === item.key ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#47785B]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>
              <p className="font-mono text-xs text-[#34251E] break-all select-all">
                {item.value || '—'}
              </p>
            </div>
          ))}
        </div>

        <div className="p-3.5 rounded-xl bg-[#F7F3EC]/60 border border-[#E8DCC8] text-xs text-[#6A5243] space-y-1">
          <p className="font-semibold text-[#34251E]">Quick Setup Steps:</p>
          <p>1. Run <code>HotMag-Reception.exe</code> (if Windows SmartScreen shows &ldquo;Windows protected your PC&rdquo;, click <strong>More info → Run anyway</strong>).</p>
          <p>2. Open the <strong>Setup</strong> tab in the app, paste your <strong>Backend URL</strong> and <strong>Business ID</strong> above, then click <strong>Save &amp; Connect</strong>.</p>
          <p>3. Assign <strong>Speaker 1 (Welcome Greets)</strong> &amp; <strong>Speaker 2 (Room Queries)</strong>, and choose your 80mm thermal printer (or <em>Virtual PDF Preview</em> to test without hardware).</p>
        </div>
      </Card>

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

      {/* Google OAuth & Spreadsheet Mapping */}
      <Card className="p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E8DCC8] pb-4">
          <div className="flex items-center gap-3">
            <FileSpreadsheet className="w-6 h-6 text-[#49352A]" />
            <div>
              <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
                Google Sheets Integration
              </h2>
              <p className="text-xs text-[#958273]">
                Privacy-first <code>drive.file</code> access: QRFlow only accesses Google Sheets created inside your workspace.
              </p>
            </div>
          </div>

          {gStatus?.connected ? (
            <div className="flex items-center gap-3">
              <Badge tone="success">
                Connected ({gStatus.integration?.googleAccountEmail})
              </Badge>
              <Button size="sm" variant="outline" onClick={() => void handleDisconnectGoogle()}>
                <Unlink className="w-3.5 h-3.5" />
                Disconnect
              </Button>
            </div>
          ) : (
            <Button
              size="sm"
              disabled={!gStatus?.configured}
              onClick={() => void handleConnectGoogle()}
            >
              <Link2 className="w-4 h-4" />
              Connect Google Account
            </Button>
          )}
        </div>

        {!gStatus?.configured && (
          <div className="p-4 rounded border border-[#D4C0A5] bg-[#F7F3EC] text-sm text-[#49352A] flex gap-3">
            <AlertCircle className="w-5 h-5 shrink-0 text-[#49352A]" />
            <div>
              <p className="font-medium">Google OAuth credentials not configured on server</p>
              <p className="text-xs text-[#958273] mt-1">
                Set <code>GOOGLE_CLIENT_ID</code>, <code>GOOGLE_CLIENT_SECRET</code>, and{' '}
                <code>GOOGLE_REDIRECT_URI</code> in <code>backend/.env</code> (see{' '}
                <code>docs/GOOGLE_OAUTH_SETUP.md</code>) to enable live Google Sheets OAuth connection.
              </p>
            </div>
          </div>
        )}

        {gStatus?.connected && (
          <div className="grid lg:grid-cols-1 gap-6">
            <form onSubmit={handleCreateSpreadsheet} className="space-y-3 p-4 rounded border border-[#E8DCC8] bg-[#F7F3EC]/50">
              <h3 className="text-sm font-semibold text-[#34251E]">
                Create a New Google Spreadsheet
              </h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  placeholder="e.g. Motel Divine Guest Check-ins 2026"
                  value={newSheetTitle}
                  onChange={(e) => setNewSheetTitle(e.target.value)}
                  className="flex-1 bg-white border border-[#D4C0A5] rounded px-3 py-2 text-sm"
                />
                <Button type="submit" size="sm">
                  <Plus className="w-4 h-4" />
                  Create
                </Button>
              </div>
            </form>
          </div>
        )}

        {/* WhatsApp Leads Sheet */}
        <div className="pt-4 border-t border-[#E8DCC8] space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-[#34251E]">
              WhatsApp Check-In Leads Spreadsheet
            </h3>
            <p className="text-xs text-[#958273]">
              Link the Google Sheet where WhatsApp reception check-in names, phone numbers, and timestamps are logged.
            </p>
          </div>

          <div className="grid lg:grid-cols-1 gap-6">
            <div className="p-4 rounded border border-[#E8DCC8] space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-[#34251E]">WhatsApp Leads Sheet</p>
                <Badge tone={waSheetInput ? 'success' : 'neutral'}>
                  {waSheetInput ? 'Configured' : 'Not Linked'}
                </Badge>
              </div>
              {gStatus?.connected && (spreadsheetsQuery.data?.spreadsheets ?? []).length > 0 && (
                <select
                  value=""
                  onChange={(e) => {
                    if (e.target.value) setWaSheetInput(e.target.value);
                  }}
                  className="w-full bg-white border border-[#D4C0A5] rounded px-3 py-2 text-xs"
                >
                  <option value="">Pick from your Google Spreadsheets...</option>
                  {spreadsheetsQuery.data?.spreadsheets.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              )}
              <Input
                label="Spreadsheet ID or URL"
                placeholder="Paste Google Sheets URL or ID"
                value={waSheetInput}
                onChange={(e) => setWaSheetInput(e.target.value)}
              />
              <Input
                label="Worksheet / Tab Name"
                value={waTabInput}
                onChange={(e) => setWaTabInput(e.target.value)}
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => void handleCreateModuleSheet('whatsapp')}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create New Sheet
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleValidateSpreadsheet(waSheetInput, waTabInput)}
                >
                  Test Access
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleSaveModuleSheet('whatsapp', waSheetInput, waTabInput)}
                >
                  Save WhatsApp Sheet
                </Button>
                {whatsAppConfigQuery.data?.config?.spreadsheetId && (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleSyncModuleNow('whatsapp')}
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Sync Pending
                    </Button>
                    <a
                      href={
                        whatsAppConfigQuery.data.config.spreadsheetUrl ||
                        `https://docs.google.com/spreadsheets/d/${whatsAppConfigQuery.data.config.spreadsheetId}/edit`
                      }
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#47785B] underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open Sheet
                    </a>
                  </>
                )}
              </div>
            </div>

            {/* ResAvenue Real-Time Webhook & Google Sheet */}
            {hasModuleAccess('booking_resavenue') && (
            <div className="p-4 rounded border border-[#E8DCC8] space-y-3 bg-[#FFFDF9]">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-[#34251E]">
                  ResAvenue Real-Time Bookings &amp; Google Sheet
                </p>
                <Badge tone={resSheetInput ? 'success' : 'neutral'}>
                  {resSheetInput ? 'Sheet Linked' : 'Sheet Not Linked'}
                </Badge>
              </div>

              <div className="p-2.5 rounded bg-[#F7F3EC] border border-[#E8DCC8] space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#958273]">
                    ResAvenue Push Webhook URL
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(
                        'resWebhook',
                        resAvenueConfigQuery.data?.webhookUrl ||
                          `${backendSocketUrl}/api/webhooks/resavenue/${activeBusiness?.id || ''}`,
                      )
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#34251E] hover:text-[#47785B] cursor-pointer"
                  >
                    {copiedKey === 'resWebhook' ? (
                      <>
                        <Check className="w-3 h-3 text-[#47785B]" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" /> Copy
                      </>
                    )}
                  </button>
                </div>
                <p className="font-mono text-[11px] text-[#34251E] break-all select-all">
                  {resAvenueConfigQuery.data?.webhookUrl ||
                    `${backendSocketUrl}/api/webhooks/resavenue/${activeBusiness?.id || ''}`}
                </p>
              </div>

              <div className="grid sm:grid-cols-3 gap-2">
                <Input
                  label="Hotel Code"
                  value={resHotelCode}
                  onChange={(e) => setResHotelCode(e.target.value)}
                />
                <Input
                  label="ResAvenue Username"
                  value={resUsername}
                  onChange={(e) => setResUsername(e.target.value)}
                />
                <Input
                  label="ResAvenue Password"
                  type="password"
                  value={resPassword}
                  onChange={(e) => setResPassword(e.target.value)}
                />
              </div>

              <Input
                label="Relay / Forward Copy URL (keeps existing PMS untouched)"
                placeholder="https://management.moteldivine.com/webapi/bookings-update"
                value={resForwardUrl}
                onChange={(e) => setResForwardUrl(e.target.value)}
              />

              {gStatus?.connected && (spreadsheetsQuery.data?.spreadsheets ?? []).length > 0 && (
                <select
                  value=""
                  onChange={(e) => {
                    if (e.target.value) setResSheetInput(e.target.value);
                  }}
                  className="w-full bg-white border border-[#D4C0A5] rounded px-3 py-2 text-xs"
                >
                  <option value="">Pick from your Google Spreadsheets...</option>
                  {spreadsheetsQuery.data?.spreadsheets.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              )}
              <Input
                label="ResAvenue Google Sheet ID or URL"
                placeholder="Paste Google Sheets URL or ID"
                value={resSheetInput}
                onChange={(e) => setResSheetInput(e.target.value)}
              />
              <Input
                label="Worksheet / Tab Name"
                value={resTabInput}
                onChange={(e) => setResTabInput(e.target.value)}
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => void handleCreateResAvenueSheet()}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create New Sheet
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleValidateSpreadsheet(resSheetInput, resTabInput)}
                >
                  Test Access
                </Button>
                <Button
                  type="button"
                  size="sm"
                  loading={savingResAvenue}
                  onClick={() => void handleSaveResAvenue()}
                >
                  Save ResAvenue Settings
                </Button>
                {resAvenueConfigQuery.data?.config?.spreadsheetId && (
                  <a
                    href={
                      resAvenueConfigQuery.data.config.spreadsheetUrl ||
                      `https://docs.google.com/spreadsheets/d/${resAvenueConfigQuery.data.config.spreadsheetId}/edit`
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#47785B] underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open Sheet
                  </a>
                )}
              </div>
            </div>
            )}
          </div>
        </div>
      </Card>

      {/* Property Profile & Data Retention */}
      <div className="grid lg:grid-cols-2 gap-6">
        <Card className="p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Building2 className="w-5 h-5 text-[#49352A]" />
            <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
              Property Branding &amp; Privacy
            </h2>
          </div>

          <div className="flex items-center gap-4">
            {activeBusiness?.logoUrl && (
              <img
                src={resolveApiAssetUrl(activeBusiness.logoUrl)}
                alt="Property logo"
                className="w-14 h-14 rounded object-cover border border-[#D4C0A5]"
              />
            )}
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded border border-[#D4C0A5] text-xs font-medium cursor-pointer hover:bg-[#F7F3EC]">
              <Upload className="w-3.5 h-3.5" />
              Upload Property Logo
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleBusinessLogo(file);
                }}
              />
            </label>
          </div>

          <form onSubmit={handleUpdateBusiness} className="space-y-3">
            <Input
              label="Property Name"
              value={bizName}
              onChange={(e) => setBizName(e.target.value)}
            />
            <Input
              label="Submission Retention (Days)"
              type="number"
              min={30}
              max={3650}
              value={retentionDays}
              onChange={(e) => setRetentionDays(Number(e.target.value))}
            />
            <div className="space-y-1">
              <label className="block text-sm font-medium text-[#34251E]">
                Default Public Privacy Notice
              </label>
              <textarea
                rows={2}
                value={privacyNotice}
                onChange={(e) => setPrivacyNotice(e.target.value)}
                className="w-full bg-white border border-[#D4C0A5] rounded px-3 py-2 text-sm"
              />
            </div>
            <Button type="submit" size="sm">
              Save Property Settings
            </Button>
          </form>
        </Card>

        {/* Team & Multi-Property */}
        <div className="space-y-6">
          <Card className="p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-[#49352A]" />
              <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
                Team &amp; Staff Access
              </h2>
            </div>

            <div className="divide-y divide-[#E8DCC8] text-sm">
              {(teamQuery.data?.members ?? []).map((m) => (
                <div key={m.id} className="py-2 flex items-center justify-between">
                  <div>
                    <p className="font-medium text-[#34251E]">{m.fullName}</p>
                    <p className="text-xs text-[#958273]">{m.email}</p>
                  </div>
                  <Badge tone={m.role === 'OWNER' ? 'accent' : 'neutral'}>{m.role}</Badge>
                </div>
              ))}
            </div>

            {activeBusiness?.role === 'OWNER' && (
              <form onSubmit={handleAddStaff} className="pt-3 border-t border-[#E8DCC8] space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#958273]">
                  Add Staff Member
                </p>
                <div className="grid sm:grid-cols-2 gap-2">
                  <Input
                    placeholder="Full Name"
                    required
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                  />
                  <Input
                    type="email"
                    placeholder="staff@property.com"
                    required
                    value={staffEmail}
                    onChange={(e) => setStaffEmail(e.target.value)}
                  />
                </div>
                <Input
                  type="password"
                  placeholder="Temporary strong password"
                  required
                  value={staffPassword}
                  onChange={(e) => setStaffPassword(e.target.value)}
                />
                <Button type="submit" size="sm" variant="secondary">
                  Add Staff Account
                </Button>
              </form>
            )}
          </Card>

          <Card className="p-5 space-y-3">
            <h3 className="font-editorial text-lg font-semibold text-[#34251E]">
              Add Another Branch or Property
            </h3>
            <form onSubmit={handleCreateProperty} className="flex gap-2">
              <input
                type="text"
                required
                placeholder="e.g. Lakeside Resort Wing"
                value={newPropName}
                onChange={(e) => setNewPropName(e.target.value)}
                className="flex-1 bg-white border border-[#D4C0A5] rounded px-3 py-2 text-sm"
              />
              <Button type="submit" size="sm" variant="outline">
                Add Property
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}

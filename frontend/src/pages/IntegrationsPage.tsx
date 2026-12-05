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
} from 'lucide-react';
import { apiRequest, ApiError, resolveApiAssetUrl } from '../services/apiClient';
import { useAuth } from '../hooks/useAuth';
import { Button, Card, Input, Badge, SkeletonWorkspaceSplit } from '../components/ui';
import type { FormRecord, PaymentConfigRecord, WhatsAppConfigRecord } from '../types';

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
  const { activeBusiness, refreshProfile } = useAuth();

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

  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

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

  const formsQuery = useQuery({
    queryKey: ['forms', activeBusiness?.id],
    queryFn: () => apiRequest<{ forms: FormRecord[] }>('/forms'),
    enabled: Boolean(activeBusiness?.id),
  });

  const paymentConfigQuery = useQuery({
    queryKey: ['payment-config', activeBusiness?.id],
    queryFn: () => apiRequest<{ config: PaymentConfigRecord }>('/payments/config'),
    enabled: Boolean(activeBusiness?.id),
  });

  const whatsAppConfigQuery = useQuery({
    queryKey: ['whatsapp-config', activeBusiness?.id],
    queryFn: () => apiRequest<{ config: WhatsAppConfigRecord }>('/whatsapp/config'),
    enabled: Boolean(activeBusiness?.id),
  });

  useEffect(() => {
    if (paymentConfigQuery.data?.config) {
      setPaySheetInput(paymentConfigQuery.data.config.spreadsheetId ?? '');
      setPayTabInput(paymentConfigQuery.data.config.sheetName || 'Entry Payments');
    }
  }, [paymentConfigQuery.data]);

  useEffect(() => {
    if (whatsAppConfigQuery.data?.config) {
      setWaSheetInput(whatsAppConfigQuery.data.config.spreadsheetId ?? '');
      setWaTabInput(whatsAppConfigQuery.data.config.sheetName || 'WhatsApp Leads');
    }
  }, [whatsAppConfigQuery.data]);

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

  const handleCreateAndLinkFormSheet = async () => {
    if (!selectedFormId) {
      setNotice({ type: 'error', text: 'Select a form first.' });
      return;
    }
    const formObj = forms.find((f) => f.id === selectedFormId);
    const title = `${activeBusiness?.name || 'QRFlow'} — ${formObj?.title || 'Form'} Responses`;
    try {
      const created = await apiRequest<{
        spreadsheet: { spreadsheetId: string; title: string; url: string | null; sheetName: string };
      }>('/integrations/google/spreadsheets', {
        method: 'POST',
        body: JSON.stringify({ title, sheetName: 'Submissions' }),
      });
      await apiRequest(`/forms/${selectedFormId}/sync-settings`, {
        method: 'POST',
        body: JSON.stringify({
          spreadsheetId: created.spreadsheet.spreadsheetId,
          spreadsheetTitle: created.spreadsheet.title,
          spreadsheetUrl: created.spreadsheet.url,
          sheetName: created.spreadsheet.sheetName,
          isActive: true,
        }),
      });
      setSelectedSpreadsheetId(created.spreadsheet.spreadsheetId);
      setSelectedSpreadsheetTitle(created.spreadsheet.title);
      setSelectedSpreadsheetUrl(created.spreadsheet.url);
      setSheetName(created.spreadsheet.sheetName);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['forms'] }),
        queryClient.invalidateQueries({ queryKey: ['google-spreadsheets'] }),
      ]);
      setNotice({
        type: 'success',
        text: `Created "${created.spreadsheet.title}" and linked it to "${formObj?.title}".`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Could not create & link form sheet',
      });
    }
  };

  if (googleStatusQuery.isLoading) {
    return <SkeletonWorkspaceSplit />;
  }

  const gStatus = googleStatusQuery.data;
  const forms = formsQuery.data?.forms ?? [];

  return (
    <div className="space-y-8">
      <div className="border-b border-[#D4C0A5] pb-4">
        <h1 className="font-editorial text-3xl font-semibold text-[#34251E]">
          Google Sheets &amp; Property Settings
        </h1>
        <p className="text-sm text-[#958273] mt-0.5">
          Connect Google Sheets, map forms to spreadsheets, and manage property branding &amp; staff.
        </p>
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
          <div className="grid lg:grid-cols-2 gap-6">
            <form onSubmit={handleCreateSpreadsheet} className="space-y-3 p-4 rounded border border-[#E8DCC8] bg-[#F7F3EC]/50">
              <h3 className="text-sm font-semibold text-[#34251E]">
                Create a New Google Spreadsheet
              </h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  placeholder="e.g. Grand Hotel Guest Feedback 2026"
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

            <form onSubmit={handleLinkFormToSheet} className="space-y-3 p-4 rounded border border-[#E8DCC8]">
              <h3 className="text-sm font-semibold text-[#34251E]">
                Link Form to Spreadsheet &amp; Tab
              </h3>
              <select
                required
                value={selectedFormId}
                onChange={(e) => setSelectedFormId(e.target.value)}
                className="w-full bg-white border border-[#D4C0A5] rounded px-3 py-2 text-sm"
              >
                <option value="">Select a form...</option>
                {forms.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.title}
                  </option>
                ))}
              </select>

              <select
                value={
                  (spreadsheetsQuery.data?.spreadsheets ?? []).some(
                    (s) => s.id === selectedSpreadsheetId,
                  )
                    ? selectedSpreadsheetId
                    : ''
                }
                onChange={(e) => void handleSelectSpreadsheet(e.target.value)}
                className="w-full bg-white border border-[#D4C0A5] rounded px-3 py-2 text-sm"
              >
                <option value="">Pick from your Google Spreadsheets...</option>
                {(spreadsheetsQuery.data?.spreadsheets ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <Input
                label="Or Paste Spreadsheet ID / URL"
                required
                placeholder="Paste Google Sheets URL or Spreadsheet ID"
                value={selectedSpreadsheetId}
                onChange={(e) => setSelectedSpreadsheetId(e.target.value)}
              />

              {tabs.length > 0 ? (
                <select
                  value={sheetName}
                  onChange={(e) => setSheetName(e.target.value)}
                  className="w-full bg-white border border-[#D4C0A5] rounded px-3 py-2 text-sm"
                >
                  {tabs.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              ) : (
                <Input
                  label="Worksheet / Tab Name"
                  value={sheetName}
                  onChange={(e) => setSheetName(e.target.value)}
                />
              )}

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => void handleCreateAndLinkFormSheet()}
                >
                  <Plus className="w-3.5 h-3.5" />
                  1-Click Create &amp; Link Sheet
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleValidateSpreadsheet(selectedSpreadsheetId, sheetName)}
                >
                  Test Access
                </Button>
                <Button type="submit" size="sm">
                  Save Sync Mapping
                </Button>
              </div>
            </form>
          </div>
        )}

        {forms.some((f) => f.spreadsheetConnection) && (
          <div className="pt-3 border-t border-[#E8DCC8] space-y-2">
            <p className="text-xs uppercase tracking-wider font-semibold text-[#958273]">
              Active Form → Google Sheet Mappings
            </p>
            <div className="grid sm:grid-cols-2 gap-3">
              {forms
                .filter((f) => f.spreadsheetConnection)
                .map((f) => (
                  <div
                    key={f.id}
                    className="p-3 rounded border border-[#E8DCC8] bg-[#F7F3EC]/40 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#34251E] truncate">{f.title}</p>
                      <p className="text-[#958273] truncate">
                        {f.spreadsheetConnection!.spreadsheetTitle} · Tab:{' '}
                        <span className="text-[#34251E]">{f.spreadsheetConnection!.sheetName}</span>
                      </p>
                    </div>
                    <a
                      href={
                        f.spreadsheetConnection!.spreadsheetUrl ||
                        `https://docs.google.com/spreadsheets/d/${f.spreadsheetConnection!.spreadsheetId}/edit`
                      }
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 shrink-0 text-[#47785B] font-medium underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open
                    </a>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* Module Spreadsheets (QR Payment & WhatsApp Leads) */}
        <div className="pt-4 border-t border-[#E8DCC8] space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-[#34251E]">
              Module Spreadsheets (QR Payments &amp; WhatsApp Leads)
            </h3>
            <p className="text-xs text-[#958273]">
              Configure separate Google Sheets spreadsheets for entry fee payments and WhatsApp lead capture, and validate access.
            </p>
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            <div className="p-4 rounded border border-[#E8DCC8] space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-[#34251E]">QR Payment Records Sheet</p>
                <Badge tone={paySheetInput ? 'success' : 'neutral'}>
                  {paySheetInput ? 'Configured' : 'Not Linked'}
                </Badge>
              </div>
              {gStatus?.connected && (spreadsheetsQuery.data?.spreadsheets ?? []).length > 0 && (
                <select
                  value=""
                  onChange={(e) => {
                    if (e.target.value) setPaySheetInput(e.target.value);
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
                value={paySheetInput}
                onChange={(e) => setPaySheetInput(e.target.value)}
              />
              <Input
                label="Worksheet / Tab Name"
                value={payTabInput}
                onChange={(e) => setPayTabInput(e.target.value)}
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => void handleCreateModuleSheet('payments')}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create New Sheet
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleValidateSpreadsheet(paySheetInput, payTabInput)}
                >
                  Test Access
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleSaveModuleSheet('payments', paySheetInput, payTabInput)}
                >
                  Save Payment Sheet
                </Button>
                {paymentConfigQuery.data?.config?.spreadsheetId && (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleSyncModuleNow('payments')}
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Sync Pending
                    </Button>
                    <a
                      href={
                        paymentConfigQuery.data.config.spreadsheetUrl ||
                        `https://docs.google.com/spreadsheets/d/${paymentConfigQuery.data.config.spreadsheetId}/edit`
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

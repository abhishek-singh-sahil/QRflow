import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Download,
  Copy,
  Printer,
  RefreshCw,
  Plus,
  Power,
  Check,
} from 'lucide-react';
import { apiRequest, getApiBaseUrl, ApiError, resolveApiAssetUrl } from '../services/apiClient';
import { Button, Card, Input, Badge } from '../components/ui';
import type { BusinessLocation, QrCodeRecord } from '../types';

interface QrOverviewResponse {
  form: {
    id: string;
    publicId: string;
    title: string;
    status: string;
    logoUrl?: string | null;
    brandColor?: string;
    businessName: string;
  };
  qrCodes: QrCodeRecord[];
}

export default function QrStudioPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [selectedQrId, setSelectedQrId] = useState<string | null>(null);
  const [newLabel, setNewLabel] = useState('');
  const [selectedLocationId, setSelectedLocationId] = useState('');
  const [customLocationLabel, setCustomLocationLabel] = useState('');
  const [instruction, setInstruction] = useState('Scan to Share Your Feedback');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const qrQuery = useQuery({
    queryKey: ['form-qr', id],
    queryFn: () => apiRequest<QrOverviewResponse>(`/forms/${id}/qr`),
    enabled: Boolean(id),
  });

  const locationsQuery = useQuery({
    queryKey: ['locations'],
    queryFn: () => apiRequest<{ locations: BusinessLocation[] }>('/locations'),
  });

  const data = qrQuery.data;
  const qrCodes = data?.qrCodes ?? [];
  const activeQr =
    qrCodes.find((q) => q.id === selectedQrId) ?? qrCodes[0] ?? null;

  const handleCreateQr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setError('');
    try {
      const created = await apiRequest<{ qrCode: QrCodeRecord }>(`/forms/${id}/qr`, {
        method: 'POST',
        body: JSON.stringify({
          label: newLabel,
          locationId: selectedLocationId || null,
          locationLabel: selectedLocationId ? null : customLocationLabel || null,
        }),
      });
      setNewLabel('');
      setCustomLocationLabel('');
      setSelectedLocationId('');
      await queryClient.invalidateQueries({ queryKey: ['form-qr', id] });
      setSelectedQrId(created.qrCode.id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to create QR code');
    }
  };

  const handleToggle = async (qr: QrCodeRecord) => {
    await apiRequest(`/forms/${id}/qr/${qr.id}`, {
      method: 'PUT',
      body: JSON.stringify({ isActive: !qr.isActive }),
    });
    await queryClient.invalidateQueries({ queryKey: ['form-qr', id] });
  };

  const handleRegenerate = async (qr: QrCodeRecord) => {
    await apiRequest(`/forms/${id}/qr/regenerate`, {
      method: 'POST',
      body: JSON.stringify({ qrId: qr.id }),
    });
    await queryClient.invalidateQueries({ queryKey: ['form-qr', id] });
  };

  const handleCopy = async (qr: QrCodeRecord) => {
    if (!qr.publicUrl) return;
    await navigator.clipboard.writeText(qr.publicUrl);
    setCopiedId(qr.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  if (!data) {
    return <div className="p-8 text-sm text-[#958273]">Loading QR studio...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#D4C0A5] pb-4 no-print">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => navigate(`/forms/${id}/builder`)}>
            <ArrowLeft className="w-4 h-4" />
            Form Builder
          </Button>
          <div>
            <h1 className="font-editorial text-2xl font-semibold text-[#34251E]">
              QR Code Studio · {data.form.title}
            </h1>
            <p className="text-xs text-[#958273]">
              Generate table/room QR links, download PNG or SVG, and print hospitality table cards.
            </p>
          </div>
        </div>
        <Button onClick={() => window.print()}>
          <Printer className="w-4 h-4" />
          Print Selected Card
        </Button>
      </div>

      {data.form.status !== 'PUBLISHED' && (
        <div className="p-3.5 rounded border border-[#D4C0A5] bg-[#E8DCC8]/60 text-sm text-[#34251E] no-print">
          This form is currently <strong>{data.form.status}</strong>. Publish it in the Form Builder so guests can submit after scanning.
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: QR List + Add Location QR */}
        <div className="lg:col-span-7 space-y-5 no-print">
          <Card className="p-5 space-y-4">
            <h2 className="font-editorial text-lg font-semibold text-[#34251E]">
              Create Table, Room, or Area QR
            </h2>
            {error && (
              <div className="p-3 rounded border border-[#B94A48]/40 bg-[#B94A48]/10 text-xs text-[#B94A48]">
                {error}
              </div>
            )}
            <form onSubmit={handleCreateQr} className="grid sm:grid-cols-3 gap-3 items-end">
              <Input
                label="QR Label"
                required
                placeholder="e.g. Table 05 QR"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
              />
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-[#34251E]">
                  Saved Location
                </label>
                <select
                  value={selectedLocationId}
                  onChange={(e) => setSelectedLocationId(e.target.value)}
                  className="w-full bg-white border border-[#D4C0A5] rounded px-3 py-2.5 text-sm"
                >
                  <option value="">Custom label</option>
                  {(locationsQuery.data?.locations ?? []).map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name} ({loc.locationType})
                    </option>
                  ))}
                </select>
              </div>
              {!selectedLocationId ? (
                <Input
                  label="Location Tag"
                  placeholder="e.g. Room 204"
                  value={customLocationLabel}
                  onChange={(e) => setCustomLocationLabel(e.target.value)}
                />
              ) : (
                <div />
              )}
              <div className="sm:col-span-3 flex justify-end">
                <Button type="submit" size="sm">
                  <Plus className="w-4 h-4" />
                  Generate QR Code
                </Button>
              </div>
            </form>
          </Card>

          <div className="space-y-3">
            {qrCodes.map((qr) => (
              <Card
                key={qr.id}
                className={`p-4 transition-colors ${
                  activeQr?.id === qr.id ? 'border-[#49352A] bg-[#F7F3EC]/70' : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div
                    className="flex items-center gap-4 cursor-pointer flex-1 min-w-0"
                    onClick={() => setSelectedQrId(qr.id)}
                  >
                    {qr.pngDataUrl && (
                      <img
                        src={qr.pngDataUrl}
                        alt={qr.label}
                        className="w-16 h-16 border border-[#D4C0A5] rounded bg-white p-1 shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-sm text-[#34251E] truncate">
                          {qr.label}
                        </p>
                        <Badge tone={qr.isActive ? 'success' : 'error'}>
                          {qr.isActive ? 'Active' : 'Disabled'}
                        </Badge>
                      </div>
                      <p className="text-xs text-[#958273] mt-0.5">
                        {qr.locationLabel ? `Location: ${qr.locationLabel} · ` : ''}
                        Scans: {qr.scanCount} · Submissions: {qr.submissionCount}
                      </p>
                      <p className="text-[11px] text-[#958273] truncate mt-0.5">
                        {qr.publicUrl}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button size="sm" variant="outline" onClick={() => void handleCopy(qr)}>
                      {copiedId === qr.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedId === qr.id ? 'Copied' : 'URL'}
                    </Button>
                    <a
                      href={`${getApiBaseUrl()}/forms/${id}/qr/${qr.id}/download?format=png`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border border-[#D4C0A5] bg-white text-[#34251E] hover:bg-[#F7F3EC]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      PNG
                    </a>
                    <a
                      href={`${getApiBaseUrl()}/forms/${id}/qr/${qr.id}/download?format=svg`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border border-[#D4C0A5] bg-white text-[#34251E] hover:bg-[#F7F3EC]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      SVG
                    </a>
                    <button
                      type="button"
                      title="Regenerate QR token"
                      onClick={() => void handleRegenerate(qr)}
                      className="p-2 rounded text-[#49352A] hover:bg-[#E8DCC8]/50 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title={qr.isActive ? 'Disable QR' : 'Enable QR'}
                      onClick={() => void handleToggle(qr)}
                      className="p-2 rounded text-[#49352A] hover:bg-[#E8DCC8]/50 cursor-pointer"
                    >
                      <Power className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>

        {/* Right: Premium Print-Ready Hospitality Card */}
        <div className="lg:col-span-5 space-y-4">
          <div className="no-print">
            <Input
              label="Card Instruction Text"
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
            />
          </div>

          {activeQr && (
            <div className="print-card bg-white border-2 border-[#34251E] rounded-xl p-8 text-center space-y-5 shadow-sm max-w-sm mx-auto">
              <div className="space-y-2 border-b border-[#E8DCC8] pb-4">
                {data.form.logoUrl && (
                  <img
                    src={resolveApiAssetUrl(data.form.logoUrl)}
                    alt={data.form.businessName}
                    className="w-14 h-14 mx-auto rounded object-cover border border-[#D4C0A5]"
                  />
                )}
                <p className="text-xs uppercase tracking-[0.2em] text-[#958273] font-medium">
                  {data.form.businessName}
                </p>
                <h3 className="font-editorial text-2xl font-semibold text-[#34251E]">
                  {data.form.title}
                </h3>
              </div>

              {activeQr.pngDataUrl && (
                <div className="bg-[#F7F3EC] p-4 rounded-lg border border-[#D4C0A5] inline-block">
                  <img
                    src={activeQr.pngDataUrl}
                    alt={activeQr.label}
                    className="w-52 h-52 mx-auto"
                  />
                </div>
              )}

              <div className="space-y-2">
                <p className="text-base font-medium text-[#34251E]">{instruction}</p>
                {activeQr.locationLabel && (
                  <div className="inline-block px-4 py-1 rounded-full bg-[#34251E] text-[#E8DCC8] text-xs font-semibold tracking-wide uppercase">
                    {activeQr.locationLabel}
                  </div>
                )}
              </div>

              <p className="text-[11px] text-[#958273] pt-2 border-t border-[#E8DCC8]">
                Point your smartphone camera at the code above — no app required.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

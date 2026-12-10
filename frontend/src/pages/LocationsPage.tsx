import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import QRCode from 'qrcode';
import {
  Plus,
  Trash2,
  MapPin,
  Layers,
  QrCode,
  ExternalLink,
  Download,
  X,
  RefreshCw,
} from 'lucide-react';
import { apiRequest, ApiError } from '../services/apiClient';
import { useAuth } from '../hooks/useAuth';
import { Button, Card, Input, Badge, SkeletonWorkspaceSplit } from '../components/ui';
import type { BusinessLocation, LocationType } from '../types';

export default function LocationsPage() {
  const { activeBusiness } = useAuth();
  const queryClient = useQueryClient();

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [locationType, setLocationType] = useState<LocationType>('ROOM');
  const [branchName, setBranchName] = useState('');

  const [prefix, setPrefix] = useState('Room');
  const [startNumber, setStartNumber] = useState(201);
  const [endNumber, setEndNumber] = useState(210);
  const [batchType, setBatchType] = useState<LocationType>('ROOM');

  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [creatingSingle, setCreatingSingle] = useState(false);
  const [creatingBatch, setCreatingBatch] = useState(false);

  const [qrModalLoc, setQrModalLoc] = useState<BusinessLocation | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [rotatingQr, setRotatingQr] = useState(false);

  const locationsQuery = useQuery({
    queryKey: ['locations', activeBusiness?.id],
    queryFn: () => apiRequest<{ locations: BusinessLocation[] }>('/locations'),
    enabled: Boolean(activeBusiness?.id),
  });

  const getRoomUrl = (loc: BusinessLocation) =>
    `${window.location.origin}/room/${loc.qrToken || loc.code}`;

  const openQrModal = async (loc: BusinessLocation) => {
    const url = getRoomUrl(loc);
    const dataUrl = await QRCode.toDataURL(url, {
      width: 320,
      margin: 2,
      color: { dark: '#1B3B2B', light: '#FFFFFF' },
    });
    setQrDataUrl(dataUrl);
    setQrModalLoc(loc);
  };

  const handleRotateQr = async () => {
    if (!qrModalLoc) return;
    setRotatingQr(true);
    try {
      const res = await apiRequest<{ location: BusinessLocation }>(
        `/locations/${qrModalLoc.id}/regenerate-qr`,
        { method: 'POST' },
      );
      await queryClient.invalidateQueries({ queryKey: ['locations'] });
      await openQrModal(res.location);
      setMessage(`Rotated secret QR link for ${res.location.name}. Old QR code is now invalid.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to rotate QR code');
    } finally {
      setRotatingQr(false);
    }
  };

  const handleCreateSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setCreatingSingle(true);
    try {
      await apiRequest('/locations', {
        method: 'POST',
        body: JSON.stringify({
          name,
          code: code || name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          locationType,
          branchName: branchName || null,
        }),
      });
      setName('');
      setCode('');
      setBranchName('');
      setMessage('Room / table added.');
      await queryClient.invalidateQueries({ queryKey: ['locations'] });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create location');
    } finally {
      setCreatingSingle(false);
    }
  };

  const handleBatchCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setCreatingBatch(true);
    try {
      const res = await apiRequest<{ locations: BusinessLocation[] }>('/locations/batch', {
        method: 'POST',
        body: JSON.stringify({
          prefix,
          startNumber: Number(startNumber),
          endNumber: Number(endNumber),
          padLength: 2,
          locationType: batchType,
        }),
      });
      setMessage(`Created ${res.locations.length} rooms / tables.`);
      await queryClient.invalidateQueries({ queryKey: ['locations'] });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Batch generation failed');
    } finally {
      setCreatingBatch(false);
    }
  };

  const handleDelete = async (locId: string) => {
    await apiRequest(`/locations/${locId}`, { method: 'DELETE' });
    await queryClient.invalidateQueries({ queryKey: ['locations'] });
  };

  if (locationsQuery.isLoading) {
    return <SkeletonWorkspaceSplit />;
  }

  const locations = locationsQuery.data?.locations ?? [];

  return (
    <div className="space-y-6">
      <div className="border-b border-[#D4C0A5] pb-4">
        <h1 className="font-editorial text-3xl font-semibold text-[#34251E]">
          Rooms &amp; Tables QR
        </h1>
        <p className="text-sm text-[#958273] mt-0.5">
          Generate QR codes for hotel rooms and dining tables. Guests scan to open the instant Guest Assistant &amp; voice request screen.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded border border-[#B94A48]/40 bg-[#B94A48]/10 text-sm text-[#B94A48]">
          {error}
        </div>
      )}
      {message && (
        <div className="p-3 rounded border border-[#47785B]/40 bg-[#47785B]/10 text-sm text-[#47785B]">
          {message}
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        <Card className="p-5 space-y-4">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#49352A]" />
            <h2 className="font-editorial text-lg font-semibold text-[#34251E]">
              Add Room or Table
            </h2>
          </div>
          <form onSubmit={handleCreateSingle} className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <Input
                label="Room / Table Name"
                required
                placeholder="e.g. Room 203 or Table 12"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <Input
                label="URL Code"
                placeholder="e.g. room-203"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-[#34251E]">Type</label>
                <select
                  value={locationType}
                  onChange={(e) => setLocationType(e.target.value as LocationType)}
                  className="w-full bg-white border border-[#D4C0A5] rounded px-3 py-2.5 text-sm"
                >
                  <option value="ROOM">Hotel Room</option>
                  <option value="TABLE">Restaurant / Bar Table</option>
                  <option value="AREA">Lounge / Area</option>
                  <option value="BRANCH">Branch</option>
                </select>
              </div>
              <Input
                label="Wing / Floor (Optional)"
                placeholder="e.g. 2nd Floor"
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
              />
            </div>
            <Button type="submit" size="sm" loading={creatingSingle} loadingText="Adding...">
              <Plus className="w-4 h-4" />
              Add Room / Table
            </Button>
          </form>
        </Card>

        <Card className="p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#49352A]" />
            <h2 className="font-editorial text-lg font-semibold text-[#34251E]">
              Batch Generate Rooms / Tables
            </h2>
          </div>
          <form onSubmit={handleBatchCreate} className="space-y-3">
            <div className="grid grid-cols-3 gap-3">
              <Input
                label="Prefix"
                required
                value={prefix}
                onChange={(e) => setPrefix(e.target.value)}
              />
              <Input
                label="Start #"
                type="number"
                min={1}
                value={startNumber}
                onChange={(e) => setStartNumber(Number(e.target.value))}
              />
              <Input
                label="End #"
                type="number"
                min={1}
                value={endNumber}
                onChange={(e) => setEndNumber(Number(e.target.value))}
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-[#34251E]">Type</label>
              <select
                value={batchType}
                onChange={(e) => setBatchType(e.target.value as LocationType)}
                className="w-full bg-white border border-[#D4C0A5] rounded px-3 py-2.5 text-sm"
              >
                <option value="ROOM">Rooms</option>
                <option value="TABLE">Tables</option>
                <option value="AREA">Areas</option>
              </select>
            </div>
            <Button type="submit" size="sm" variant="secondary" loading={creatingBatch} loadingText="Generating...">
              Generate Batch
            </Button>
          </form>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F7F3EC] border-b border-[#D4C0A5] text-xs uppercase text-[#958273]">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Floor / Wing</th>
                <th className="px-4 py-3 text-right">Room QR &amp; Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DCC8]">
              {locations.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-[#958273]">
                    No rooms or tables added yet.
                  </td>
                </tr>
              ) : (
                locations.map((loc) => (
                  <tr key={loc.id} className="hover:bg-[#F7F3EC]/40">
                    <td className="px-4 py-3 font-medium text-[#34251E]">{loc.name}</td>
                    <td className="px-4 py-3 text-xs text-[#958273]">
                      <code>{loc.code}</code>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone="neutral">{loc.locationType}</Badge>
                    </td>
                    <td className="px-4 py-3 text-[#958273]">{loc.branchName ?? '—'}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void openQrModal(loc)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium bg-[#34251E] text-white hover:bg-[#49352A]"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          View QR
                        </button>
                        <a
                          href={getRoomUrl(loc)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-medium border border-[#D4C0A5] text-[#34251E] hover:bg-[#F7F3EC]"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Guest UI
                        </a>
                        <button
                          type="button"
                          onClick={() => void handleDelete(loc.id)}
                          aria-label={`Remove ${loc.name}`}
                          className="p-1.5 text-[#958273] hover:text-[#B94A48] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* QR Preview Modal */}
      {qrModalLoc && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#D4C0A5] max-w-sm w-full p-6 text-center space-y-4 relative shadow-xl">
            <button
              type="button"
              onClick={() => setQrModalLoc(null)}
              className="absolute right-4 top-4 p-1 rounded hover:bg-[#F7F3EC] text-[#958273]"
            >
              <X className="w-5 h-5" />
            </button>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#47785B]">
                {activeBusiness?.name || 'HotMag'} · Guest Assistant
              </p>
              <h3 className="font-editorial text-2xl font-bold text-[#34251E] mt-1">
                {qrModalLoc.name}
              </h3>
            </div>
            {qrDataUrl && (
              <img
                src={qrDataUrl}
                alt={`QR for ${qrModalLoc.name}`}
                className="w-56 h-56 mx-auto border border-[#E8DCC8] rounded-xl p-2"
              />
            )}
            <p className="text-xs text-[#958273] break-all">{getRoomUrl(qrModalLoc)}</p>
            <div className="flex flex-wrap gap-2 justify-center pt-1">
              <a
                href={qrDataUrl}
                download={`${qrModalLoc.code}-qr.png`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#34251E] text-white text-xs font-medium hover:bg-[#49352A]"
              >
                <Download className="w-3.5 h-3.5" />
                Download PNG
              </a>
              <Button size="sm" variant="secondary" onClick={() => window.print()}>
                Print
              </Button>
              <Button
                size="sm"
                variant="outline"
                loading={rotatingQr}
                onClick={() => void handleRotateQr()}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Rotate QR
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

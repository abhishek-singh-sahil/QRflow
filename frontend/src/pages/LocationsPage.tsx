import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, MapPin, Layers } from 'lucide-react';
import { apiRequest, ApiError } from '../services/apiClient';
import { Button, Card, Input, Badge, SkeletonWorkspaceSplit } from '../components/ui';
import type { BusinessLocation, FormRecord, LocationType } from '../types';

export default function LocationsPage() {
  const queryClient = useQueryClient();

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [locationType, setLocationType] = useState<LocationType>('TABLE');
  const [branchName, setBranchName] = useState('');

  const [prefix, setPrefix] = useState('Table');
  const [startNumber, setStartNumber] = useState(1);
  const [endNumber, setEndNumber] = useState(10);
  const [batchType, setBatchType] = useState<LocationType>('TABLE');
  const [formIdForQr, setFormIdForQr] = useState('');

  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [creatingSingle, setCreatingSingle] = useState(false);
  const [creatingBatch, setCreatingBatch] = useState(false);

  const locationsQuery = useQuery({
    queryKey: ['locations'],
    queryFn: () => apiRequest<{ locations: BusinessLocation[] }>('/locations'),
  });

  const formsQuery = useQuery({
    queryKey: ['forms'],
    queryFn: () => apiRequest<{ forms: FormRecord[] }>('/forms'),
  });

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
      setMessage('Location added.');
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
          formIdForQr: formIdForQr || undefined,
        }),
      });
      setMessage(`Created ${res.locations.length} locations.`);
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
  const forms = formsQuery.data?.forms ?? [];

  return (
    <div className="space-y-6">
      <div className="border-b border-[#D4C0A5] pb-4">
        <h1 className="font-editorial text-3xl font-semibold text-[#34251E]">
          Tables, Rooms &amp; Branches
        </h1>
        <p className="text-sm text-[#958273] mt-0.5">
          Manage dining tables, hotel rooms, or property areas so every QR submission automatically records its source location.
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
              Add Single Location
            </h2>
          </div>
          <form onSubmit={handleCreateSingle} className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <Input
                label="Location Name"
                required
                placeholder="e.g. Table 12 or Suite 401"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <Input
                label="URL Code"
                placeholder="e.g. table-12"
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
                  <option value="TABLE">Table</option>
                  <option value="ROOM">Hotel Room</option>
                  <option value="BRANCH">Branch</option>
                  <option value="AREA">Dining / Lounge Area</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <Input
                label="Branch / Property (Optional)"
                placeholder="e.g. Downtown Wing"
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
              />
            </div>
            <Button type="submit" size="sm" loading={creatingSingle} loadingText="Adding...">
              <Plus className="w-4 h-4" />
              Add Location
            </Button>
          </form>
        </Card>

        <Card className="p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#49352A]" />
            <h2 className="font-editorial text-lg font-semibold text-[#34251E]">
              Batch Generate Tables / Rooms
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
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-[#34251E]">Type</label>
                <select
                  value={batchType}
                  onChange={(e) => setBatchType(e.target.value as LocationType)}
                  className="w-full bg-white border border-[#D4C0A5] rounded px-3 py-2.5 text-sm"
                >
                  <option value="TABLE">Tables</option>
                  <option value="ROOM">Rooms</option>
                  <option value="AREA">Areas</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-[#34251E]">
                  Auto-Generate QR For Form (Optional)
                </label>
                <select
                  value={formIdForQr}
                  onChange={(e) => setFormIdForQr(e.target.value)}
                  className="w-full bg-white border border-[#D4C0A5] rounded px-3 py-2.5 text-sm"
                >
                  <option value="">None (locations only)</option>
                  {forms.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.title}
                    </option>
                  ))}
                </select>
              </div>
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
                <th className="px-4 py-3">Location Name</th>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Branch</th>
                <th className="px-4 py-3">QR Codes</th>
                <th className="px-4 py-3">Submissions</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DCC8]">
              {locations.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[#958273]">
                    No tables or rooms added yet.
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
                    <td className="px-4 py-3 tabular-nums">{loc._count?.qrCodes ?? 0}</td>
                    <td className="px-4 py-3 tabular-nums">{loc._count?.submissions ?? 0}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void handleDelete(loc.id)}
                        aria-label={`Remove ${loc.name}`}
                        className="p-1.5 text-[#958273] hover:text-[#B94A48] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

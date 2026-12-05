import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Search,
  Download,
  RefreshCw,
  Archive,
  ChevronLeft,
  ChevronRight,
  Eye,
  X,
} from 'lucide-react';
import { apiRequest, getApiBaseUrl, ApiError } from '../services/apiClient';
import { Button, Card, Badge, SkeletonTable } from '../components/ui';
import type { FormRecord, SubmissionRecord } from '../types';

interface SubmissionsResponse {
  items: SubmissionRecord[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export default function SubmissionsPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [formId, setFormId] = useState('');
  const [location, setLocation] = useState('');
  const [syncStatus, setSyncStatus] = useState('');
  const [sort, setSort] = useState<'desc' | 'asc'>('desc');
  const [selected, setSelected] = useState<SubmissionRecord | null>(null);
  const [feedback, setFeedback] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const formsQuery = useQuery({
    queryKey: ['forms'],
    queryFn: () => apiRequest<{ forms: FormRecord[] }>('/forms'),
  });

  const queryParams = new URLSearchParams({
    page: String(page),
    pageSize: '15',
    sort,
  });
  if (search) queryParams.set('search', search);
  if (formId) queryParams.set('formId', formId);
  if (location) queryParams.set('location', location);
  if (syncStatus) queryParams.set('syncStatus', syncStatus);

  const submissionsQuery = useQuery({
    queryKey: ['submissions', page, search, formId, location, syncStatus, sort],
    queryFn: () => apiRequest<SubmissionsResponse>(`/submissions?${queryParams.toString()}`),
  });

  const handleRetrySync = async (submissionId: string) => {
    setFeedback('');
    setBusyId(submissionId);
    try {
      const res = await apiRequest<{ synced: boolean }>(`/submissions/${submissionId}/retry-sync`, {
        method: 'POST',
      });
      setFeedback(
        res.synced
          ? 'Submission synchronized to Google Sheets.'
          : 'Retry queued; synchronization did not complete yet.',
      );
      await queryClient.invalidateQueries({ queryKey: ['submissions'] });
    } catch (err) {
      setFeedback(err instanceof ApiError ? err.message : 'Retry failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleArchive = async (submissionId: string) => {
    setBusyId(submissionId);
    try {
      await apiRequest(`/submissions/${submissionId}/archive`, { method: 'POST' });
      setSelected(null);
      await queryClient.invalidateQueries({ queryKey: ['submissions'] });
    } finally {
      setBusyId(null);
    }
  };

  if (submissionsQuery.isLoading) {
    return <SkeletonTable rows={6} />;
  }

  const data = submissionsQuery.data;
  const items = data?.items ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#D4C0A5] pb-4">
        <div>
          <h1 className="font-editorial text-3xl font-semibold text-[#34251E]">
            Guest Submissions
          </h1>
          <p className="text-sm text-[#958273] mt-0.5">
            Search, inspect, export to CSV, and monitor Google Sheets synchronization.
          </p>
        </div>

        <a
          href={`${getApiBaseUrl()}/submissions/export${formId ? `?formId=${encodeURIComponent(formId)}` : ''}`}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded border border-[#D4C0A5] bg-white text-[#34251E] hover:bg-[#F7F3EC]"
        >
          <Download className="w-4 h-4" />
          Export CSV
        </a>
      </div>

      {feedback && (
        <div className="p-3 rounded border border-[#D4C0A5] bg-[#E8DCC8]/60 text-sm text-[#34251E]">
          {feedback}
        </div>
      )}

      {/* Filter Bar */}
      <Card className="p-4 grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-[#958273] absolute left-3 top-3" />
          <input
            type="text"
            placeholder="Search responses or location..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full bg-white border border-[#D4C0A5] rounded pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-[#49352A]"
          />
        </div>

        <select
          value={formId}
          onChange={(e) => {
            setFormId(e.target.value);
            setPage(1);
          }}
          className="bg-white border border-[#D4C0A5] rounded px-3 py-2 text-sm"
        >
          <option value="">All Forms</option>
          {(formsQuery.data?.forms ?? []).map((f) => (
            <option key={f.id} value={f.id}>
              {f.title}
            </option>
          ))}
        </select>

        <input
          type="text"
          placeholder="Table / Room..."
          value={location}
          onChange={(e) => {
            setLocation(e.target.value);
            setPage(1);
          }}
          className="bg-white border border-[#D4C0A5] rounded px-3 py-2 text-sm"
        />

        <div className="flex gap-2">
          <select
            value={syncStatus}
            onChange={(e) => {
              setSyncStatus(e.target.value);
              setPage(1);
            }}
            className="flex-1 bg-white border border-[#D4C0A5] rounded px-2.5 py-2 text-sm"
          >
            <option value="">All Sync</option>
            <option value="SYNCED">Synced</option>
            <option value="PENDING">Pending</option>
            <option value="FAILED">Failed</option>
            <option value="NOT_CONFIGURED">Not Linked</option>
          </select>
          <button
            type="button"
            onClick={() => setSort((s) => (s === 'desc' ? 'asc' : 'desc'))}
            className="px-3 py-2 border border-[#D4C0A5] rounded text-xs font-medium bg-white hover:bg-[#F7F3EC] cursor-pointer"
          >
            {sort === 'desc' ? 'Newest' : 'Oldest'}
          </button>
        </div>
      </Card>

      {/* Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F7F3EC] border-b border-[#D4C0A5] text-xs uppercase text-[#958273]">
              <tr>
                <th className="px-4 py-3">Submitted</th>
                <th className="px-4 py-3">Form</th>
                <th className="px-4 py-3">Location</th>
                <th className="px-4 py-3">Highlights</th>
                <th className="px-4 py-3">Sheets Sync</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DCC8]">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-[#958273]">
                    No matching submissions found.
                  </td>
                </tr>
              ) : (
                items.map((sub) => {
                  const previewValues = Object.values(sub.answers ?? {})
                    .slice(0, 2)
                    .map((v) => String(v))
                    .join(' · ');

                  return (
                    <tr key={sub.id} className="hover:bg-[#F7F3EC]/50">
                      <td className="px-4 py-3 text-xs text-[#49352A] whitespace-nowrap">
                        {new Date(sub.submittedAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 font-medium text-[#34251E]">
                        {sub.form?.title ?? 'Form'}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#49352A]">
                        {sub.locationLabel ? (
                          <Badge tone="neutral">{sub.locationLabel}</Badge>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#958273] max-w-xs truncate">
                        {previewValues || '—'}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          tone={
                            sub.syncStatus === 'SYNCED'
                              ? 'success'
                              : sub.syncStatus === 'FAILED'
                                ? 'error'
                                : 'neutral'
                          }
                        >
                          {sub.syncStatus}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                        <button
                          type="button"
                          onClick={() => setSelected(sub)}
                          title="Inspect details"
                          className="p-1.5 rounded text-[#49352A] hover:bg-[#E8DCC8]/60 cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {sub.syncStatus === 'FAILED' && (
                          <button
                            type="button"
                            onClick={() => void handleRetrySync(sub.id)}
                            title="Retry Google Sheets sync"
                            className="p-1.5 rounded text-[#B94A48] hover:bg-[#B94A48]/10 cursor-pointer"
                          >
                            <RefreshCw className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {data && data.pagination.totalPages > 1 && (
          <div className="px-4 py-3 border-t border-[#E8DCC8] flex items-center justify-between text-xs text-[#958273]">
            <span>
              Page {data.pagination.page} of {data.pagination.totalPages} ({data.pagination.total} total)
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
                disabled={page >= data.pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Detail Drawer Modal */}
      {selected && (
        <div className="fixed inset-0 bg-[#34251E]/40 z-50 flex items-center justify-center p-4">
          <Card className="w-full max-w-lg max-h-[85vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between border-b border-[#E8DCC8] pb-3">
              <div>
                <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
                  {selected.form?.title ?? 'Submission Detail'}
                </h2>
                <p className="text-xs text-[#958273] mt-0.5">
                  {new Date(selected.submittedAt).toLocaleString()}
                  {selected.locationLabel ? ` · ${selected.locationLabel}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1 text-[#958273] hover:text-[#34251E]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              {Object.entries(selected.answers ?? {}).map(([key, val]) => {
                const label =
                  selected.form?.fields?.find((f) => f.key === key)?.label ?? key;
                return (
                  <div key={key} className="border-b border-[#F7F3EC] pb-2">
                    <p className="text-xs text-[#958273]">{label}</p>
                    <p className="text-sm font-medium text-[#34251E] mt-0.5">
                      {Array.isArray(val)
                        ? val.join(', ')
                        : typeof val === 'boolean'
                          ? val
                            ? 'Yes'
                            : 'No'
                          : String(val)}
                    </p>
                  </div>
                );
              })}
            </div>

            {selected.attachments && selected.attachments.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#958273] uppercase">
                  Attachments
                </p>
                {selected.attachments.map((att) => (
                  <a
                    key={att.storedName}
                    href={`${getApiBaseUrl()}/submissions/${selected.id}/attachments/${att.storedName}`}
                    className="block text-sm text-[#49352A] underline"
                  >
                    Download {att.originalName}
                  </a>
                ))}
              </div>
            )}

            {selected.syncJob?.lastErrorMessage && (
              <div className="p-3 rounded border border-[#B94A48]/40 bg-[#B94A48]/10 text-xs text-[#B94A48]">
                Sync Error ({selected.syncJob.errorCategory}): {selected.syncJob.lastErrorMessage}
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => void handleArchive(selected.id)}
              >
                <Archive className="w-3.5 h-3.5" />
                Archive
              </Button>
              {selected.syncStatus !== 'SYNCED' && (
                <Button
                  size="sm"
                  onClick={() => void handleRetrySync(selected.id)}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Sync to Google Sheets
                </Button>
              )}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

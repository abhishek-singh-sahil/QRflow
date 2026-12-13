import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ShieldCheck,
  Users,
  Clock,
  CheckCircle2,
  XCircle,
  Search,
  MessageSquare,
  CalendarCheck2,
  UtensilsCrossed,
  BellRing,
  RefreshCw,
  ChevronDown,
} from 'lucide-react';
import { apiRequest } from '../services/apiClient';
import { MODULE_DEFINITIONS, MODULE_MAP } from '../config/modules';
import { Badge, Button, Card, SkeletonDashboard } from '../components/ui';
import type { AdminOverviewResponse, AdminUserRecord, ModuleKey } from '../types';

const MODULE_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  whatsapp: MessageSquare,
  booking: CalendarCheck2,
  booking_resavenue: CalendarCheck2,
  booking_manual: CalendarCheck2,
  food_order: UtensilsCrossed,
  room_query: BellRing,
};

function getBookingSummary(perms?: AdminUserRecord['modulePermissions']) {
  const resAv = Boolean(perms?.booking_resavenue);
  const manual = Boolean(perms?.booking_manual);
  if (resAv && manual) return { label: 'Both Allowed', active: true };
  if (resAv) return { label: 'ResAvenue Only', active: true };
  if (manual) return { label: 'Manual Only', active: true };
  return { label: 'Locked', active: false };
}

export default function AdminPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busyRequestId, setBusyRequestId] = useState<string | null>(null);
  const [busyToggleKey, setBusyToggleKey] = useState<string | null>(null);
  const [openBookingMenuUserId, setOpenBookingMenuUserId] = useState<string | null>(null);

  const overviewQuery = useQuery({
    queryKey: ['admin-overview'],
    queryFn: () => apiRequest<AdminOverviewResponse>('/admin/overview'),
  });

  const decisionMutation = useMutation({
    mutationFn: async (vars: { id: string; action: 'approve' | 'reject' }) => {
      setBusyRequestId(`${vars.id}:${vars.action}`);
      return apiRequest(`/admin/requests/${vars.id}/${vars.action}`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
    },
    onSuccess: (_data, vars) => {
      setErrorMessage(null);
      setStatusMessage(
        vars.action === 'approve'
          ? 'Access request approved and linked features unlocked.'
          : 'Access request rejected.',
      );
      void queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
    },
    onError: (err: any) => {
      setErrorMessage(err?.message || 'Could not process request.');
    },
    onSettled: () => {
      setBusyRequestId(null);
    },
  });

  const togglePermissionMutation = useMutation({
    mutationFn: async (vars: { userId: string; module: ModuleKey; enabled: boolean }) => {
      setBusyToggleKey(`${vars.userId}:${vars.module}`);
      return apiRequest(`/admin/users/${vars.userId}/permissions`, {
        method: 'PATCH',
        body: JSON.stringify({ [vars.module]: vars.enabled }),
      });
    },
    onSuccess: (_data, vars) => {
      setErrorMessage(null);
      const label = MODULE_MAP[vars.module]?.label || vars.module;
      setStatusMessage(`${label} ${vars.enabled ? 'allowed' : 'revoked'} successfully.`);
      void queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
    },
    onError: (err: any) => {
      setErrorMessage(err?.message || 'Failed to update module permission.');
    },
    onSettled: () => {
      setBusyToggleKey(null);
    },
  });

  const filteredUsers = useMemo(() => {
    const users = overviewQuery.data?.users ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.businesses.some((b) => b.name.toLowerCase().includes(q)),
    );
  }, [overviewQuery.data?.users, search]);

  if (overviewQuery.isLoading) {
    return <SkeletonDashboard />;
  }

  const stats = overviewQuery.data?.stats;
  const pendingRequests = overviewQuery.data?.pendingRequests ?? [];
  const recentRequests = overviewQuery.data?.recentRequests ?? [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1F7A52]">
            <ShieldCheck className="w-4 h-4" />
            Owner Control Center
          </div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[#34251E] mt-1">
            Module Allowance &amp; User Permissions
          </h1>
          <p className="text-sm text-[#6A5243] mt-1">
            All 4 dashboard modules start locked for new accounts. Granting or revoking a module
            automatically controls its linked sidebar pages and APIs.
          </p>
        </div>
        <Button
          variant="secondary"
          onClick={() => void overviewQuery.refetch()}
          loading={overviewQuery.isFetching}
          className="self-start sm:self-auto"
        >
          <RefreshCw className="w-4 h-4" />
          Refresh
        </Button>
      </div>

      {statusMessage && (
        <div className="rounded-xl border border-[#BBE0CC] bg-[#E8F5EE] px-4 py-3 text-sm text-[#1B6443]">
          {statusMessage}
        </div>
      )}
      {errorMessage && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-[#6A5243]">
            <span>Total Users</span>
            <Users className="w-4 h-4 text-[#8C6D58]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#34251E]">{stats?.totalUsers ?? 0}</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-[#6A5243]">
            <span>Pending Requests</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-700">{stats?.pendingRequests ?? 0}</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-[#6A5243]">
            <span>WhatsApp Log</span>
            <MessageSquare className="w-4 h-4 text-[#1F7A52]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#34251E]">
            {stats?.whatsappEnabledUsers ?? 0}
          </p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-[#6A5243]">
            <span>Booking Log</span>
            <CalendarCheck2 className="w-4 h-4 text-[#1F7A52]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#34251E]">
            {stats?.bookingEnabledUsers ?? 0}
          </p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-[#6A5243]">
            <span>Food Order</span>
            <UtensilsCrossed className="w-4 h-4 text-[#1F7A52]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#34251E]">
            {stats?.foodOrderEnabledUsers ?? 0}
          </p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-[#6A5243]">
            <span>Room Query</span>
            <BellRing className="w-4 h-4 text-[#1F7A52]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#34251E]">
            {stats?.roomQueryEnabledUsers ?? 0}
          </p>
        </Card>
      </div>

      {/* Linked Module Map */}
      <Card className="p-4 sm:p-5 bg-[#FBF8F3]">
        <h2 className="text-sm font-semibold text-[#34251E] mb-3">
          Linked Module Dependencies
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {MODULE_DEFINITIONS.map((mod) => {
            const Icon = MODULE_ICONS[mod.key];
            return (
              <div
                key={mod.key}
                className="rounded-xl border border-[#E2D6C5] bg-white p-3 space-y-1.5"
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-[#34251E]">
                  <Icon className="w-4 h-4 text-[#1F7A52]" />
                  {mod.label}
                </div>
                <p className="text-xs text-[#6A5243]">
                  Controls: {mod.linkedFeatures.join(' · ')}
                </p>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Pending Access Requests */}
      <Card className="p-4 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-editorial text-lg font-bold text-[#34251E]">
              Pending Access Requests ({pendingRequests.length})
            </h2>
            <p className="text-xs text-[#6A5243]">
              Approve to unlock the requested module and all linked pages for that user.
            </p>
          </div>
        </div>

        {pendingRequests.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D9CBB8] bg-[#FBF8F3] p-6 text-center text-sm text-[#857263]">
            No pending module access requests right now.
          </div>
        ) : (
          <div className="space-y-3">
            {pendingRequests.map((req) => {
              const meta = MODULE_MAP[req.module];
              const Icon = MODULE_ICONS[req.module] || ShieldCheck;
              const approving = busyRequestId === `${req.id}:approve`;
              const rejecting = busyRequestId === `${req.id}:reject`;
              return (
                <div
                  key={req.id}
                  className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-xl border border-[#E2D6C5] bg-[#FFFDF9] p-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#34251E]">
                        {req.user?.fullName || 'Unknown User'}
                      </span>
                      <span className="text-xs text-[#857263]">({req.user?.email})</span>
                      {req.business && (
                        <Badge tone="neutral">{req.business.name}</Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-sm text-[#4A3B31]">
                      <Icon className="w-4 h-4 text-[#1F7A52]" />
                      <span>
                        Requested: <strong>{meta?.label || req.module}</strong>
                      </span>
                      <span className="text-xs text-[#857263]">
                        · {new Date(req.createdAt).toLocaleString()}
                      </span>
                    </div>
                    {meta?.linkedFeatures?.length ? (
                      <p className="text-xs text-[#1F7A52]">
                        Unlocks: {meta.linkedFeatures.join(', ')}
                      </p>
                    ) : null}
                    {req.note && (
                      <p className="text-xs text-[#6A5243] bg-[#F6F1E9] rounded-lg px-3 py-1.5 mt-1">
                        “{req.note}”
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="primary"
                      loading={approving}
                      disabled={Boolean(busyRequestId)}
                      onClick={() =>
                        decisionMutation.mutate({ id: req.id, action: 'approve' })
                      }
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      loading={rejecting}
                      disabled={Boolean(busyRequestId)}
                      onClick={() =>
                        decisionMutation.mutate({ id: req.id, action: 'reject' })
                      }
                    >
                      <XCircle className="w-4 h-4" />
                      Reject
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Registered Users & Live Permission Toggles */}
      <Card className="p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="font-editorial text-lg font-bold text-[#34251E]">
              Registered Users ({filteredUsers.length})
            </h2>
            <p className="text-xs text-[#6A5243]">
              Allow or revoke any dashboard module per user at any time.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#958273] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search user, email, or hotel..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-[#D9CBB8] bg-white text-[#34251E] focus:outline-none focus:ring-2 focus:ring-[#1F7A52]/25"
            />
          </div>
        </div>

        {/* Mobile / Tablet Card View */}
        <div className="grid grid-cols-1 gap-3 lg:hidden">
          {filteredUsers.map((u: AdminUserRecord) => (
            <div
              key={u.id}
              className="rounded-xl border border-[#E2D6C5] bg-[#FFFDF9] p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-[#34251E] flex flex-wrap items-center gap-1.5">
                    {u.fullName}
                    {u.isPlatformAdmin && <Badge tone="success">Owner Admin</Badge>}
                  </div>
                  <div className="text-xs text-[#6A5243] break-all">{u.email}</div>
                  {u.businesses.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {u.businesses.map((b) => (
                        <span
                          key={b.id}
                          className="text-[11px] px-2 py-0.5 rounded-full bg-[#EFE7DB] text-[#4A3B31]"
                        >
                          {b.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                {MODULE_DEFINITIONS.map((mod) => {
                  if (mod.key === 'booking') {
                    const summary = getBookingSummary(u.modulePermissions);
                    const isOpen = openBookingMenuUserId === `m-${u.id}`;
                    return (
                      <div key={mod.key} className="relative col-span-1 sm:col-span-2">
                        <button
                          type="button"
                          disabled={u.isPlatformAdmin}
                          onClick={() =>
                            setOpenBookingMenuUserId(isOpen ? null : `m-${u.id}`)
                          }
                          className={`w-full flex items-center justify-between gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-colors ${
                            summary.active
                              ? 'bg-[#E6F4EC] text-[#176440] border-[#B2DEC5]'
                              : 'bg-[#F5EFE6] text-[#7D6B5D] border-[#E0D4C3]'
                          } ${u.isPlatformAdmin ? 'opacity-70 cursor-not-allowed' : ''}`}
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <CalendarCheck2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Booking: {summary.label}</span>
                          </span>
                          <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                        </button>
                        {isOpen && !u.isPlatformAdmin && (
                          <div className="mt-1 rounded-xl border border-[#D4C0A5] bg-white p-2.5 shadow-lg space-y-2">
                            {(
                              [
                                { key: 'booking_resavenue', label: 'ResAvenue Sync' },
                                { key: 'booking_manual', label: 'Manual / Walk-In Booking' },
                              ] as const
                            ).map((sub) => {
                              const checked = Boolean(u.modulePermissions?.[sub.key]);
                              const busy = busyToggleKey === `${u.id}:${sub.key}`;
                              return (
                                <label
                                  key={sub.key}
                                  className="flex items-center justify-between gap-2 text-xs text-[#34251E] cursor-pointer px-1.5 py-1 rounded hover:bg-[#F7F3EC]"
                                >
                                  <span className="flex items-center gap-2">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      disabled={busy}
                                      onChange={() =>
                                        togglePermissionMutation.mutate({
                                          userId: u.id,
                                          module: sub.key,
                                          enabled: !checked,
                                        })
                                      }
                                      className="rounded border-[#D4C0A5] text-[#1B7B47]"
                                    />
                                    <span>{sub.label}</span>
                                  </span>
                                  {busy && <span className="text-[10px] text-[#857263]">...</span>}
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  }
                  const enabled = Boolean(u.modulePermissions?.[mod.key]);
                  const busy = busyToggleKey === `${u.id}:${mod.key}`;
                  const Icon = MODULE_ICONS[mod.key];
                  return (
                    <button
                      key={mod.key}
                      type="button"
                      disabled={u.isPlatformAdmin || busy}
                      onClick={() =>
                        togglePermissionMutation.mutate({
                          userId: u.id,
                          module: mod.key,
                          enabled: !enabled,
                        })
                      }
                      className={`flex items-center justify-between gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-colors ${
                        enabled
                          ? 'bg-[#E6F4EC] text-[#176440] border-[#B2DEC5]'
                          : 'bg-[#F5EFE6] text-[#7D6B5D] border-[#E0D4C3]'
                      } ${u.isPlatformAdmin ? 'opacity-70 cursor-not-allowed' : ''}`}
                    >
                      <span className="inline-flex items-center gap-1.5 truncate">
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{mod.shortLabel}</span>
                      </span>
                      <span className="shrink-0 font-semibold">
                        {busy ? '...' : enabled ? 'ON' : 'OFF'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Table View */}
        <div className="hidden lg:block overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E7DDD0] text-left text-xs uppercase tracking-wider text-[#857263]">
                <th className="py-3 pr-4">User</th>
                <th className="py-3 pr-4">Hotel / Business</th>
                {MODULE_DEFINITIONS.map((mod) => (
                  <th key={mod.key} className="py-3 px-2 text-center">
                    {mod.shortLabel}
                  </th>
                ))}
                <th className="py-3 pl-4 text-right">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE7DB]">
              {filteredUsers.map((u: AdminUserRecord) => (
                <tr key={u.id} className="hover:bg-[#FBF8F3]">
                  <td className="py-3.5 pr-4">
                    <div className="font-semibold text-[#34251E] flex items-center gap-2">
                      {u.fullName}
                      {u.isPlatformAdmin && <Badge tone="success">Owner Admin</Badge>}
                    </div>
                    <div className="text-xs text-[#6A5243]">{u.email}</div>
                  </td>
                  <td className="py-3.5 pr-4">
                    {u.businesses.length === 0 ? (
                      <span className="text-xs text-[#958273]">No workspace</span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {u.businesses.map((b) => (
                          <span
                            key={b.id}
                            className="inline-flex items-center px-2 py-0.5 rounded-full text-xs bg-[#EFE7DB] text-[#4A3B31]"
                          >
                            {b.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  {MODULE_DEFINITIONS.map((mod) => {
                    if (mod.key === 'booking') {
                      const summary = getBookingSummary(u.modulePermissions);
                      const isOpen = openBookingMenuUserId === u.id;
                      return (
                        <td key={mod.key} className="py-3.5 px-2 text-center relative">
                          <button
                            type="button"
                            disabled={u.isPlatformAdmin}
                            onClick={() => setOpenBookingMenuUserId(isOpen ? null : u.id)}
                            className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                              summary.active
                                ? 'bg-[#E6F4EC] text-[#176440] border border-[#B2DEC5] hover:bg-[#D5ECDF]'
                                : 'bg-[#F5EFE6] text-[#7D6B5D] border border-[#E0D4C3] hover:bg-[#EDE4D6]'
                            } ${u.isPlatformAdmin ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'}`}
                          >
                            <span>{summary.label}</span>
                            {!u.isPlatformAdmin && <ChevronDown className="w-3 h-3" />}
                          </button>
                          {isOpen && !u.isPlatformAdmin && (
                            <div className="absolute right-2 top-11 z-30 w-52 rounded-xl border border-[#D4C0A5] bg-white p-2.5 shadow-xl text-left space-y-1.5">
                              {(
                                [
                                  { key: 'booking_resavenue', label: 'ResAvenue Sync' },
                                  { key: 'booking_manual', label: 'Manual / Walk-In' },
                                ] as const
                              ).map((sub) => {
                                const checked = Boolean(u.modulePermissions?.[sub.key]);
                                const busy = busyToggleKey === `${u.id}:${sub.key}`;
                                return (
                                  <label
                                    key={sub.key}
                                    className="flex items-center justify-between gap-2 text-xs text-[#34251E] cursor-pointer px-2 py-1.5 rounded-lg hover:bg-[#F7F3EC]"
                                  >
                                    <span className="flex items-center gap-2">
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        disabled={busy}
                                        onChange={() =>
                                          togglePermissionMutation.mutate({
                                            userId: u.id,
                                            module: sub.key,
                                            enabled: !checked,
                                          })
                                        }
                                        className="rounded border-[#D4C0A5] text-[#1B7B47]"
                                      />
                                      <span className="font-medium">{sub.label}</span>
                                    </span>
                                    {busy && <span className="text-[10px] text-[#857263]">...</span>}
                                  </label>
                                );
                              })}
                            </div>
                          )}
                        </td>
                      );
                    }
                    const enabled = Boolean(u.modulePermissions?.[mod.key]);
                    const busy = busyToggleKey === `${u.id}:${mod.key}`;
                    return (
                      <td key={mod.key} className="py-3.5 px-2 text-center">
                        <button
                          type="button"
                          disabled={u.isPlatformAdmin || busy}
                          onClick={() =>
                            togglePermissionMutation.mutate({
                              userId: u.id,
                              module: mod.key,
                              enabled: !enabled,
                            })
                          }
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                            enabled
                              ? 'bg-[#E6F4EC] text-[#176440] border border-[#B2DEC5] hover:bg-[#D5ECDF]'
                              : 'bg-[#F5EFE6] text-[#7D6B5D] border border-[#E0D4C3] hover:bg-[#EDE4D6]'
                          } ${u.isPlatformAdmin ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'}`}
                        >
                          {busy ? '...' : enabled ? 'Allowed' : 'Locked'}
                        </button>
                      </td>
                    );
                  })}
                  <td className="py-3.5 pl-4 text-right text-xs text-[#857263]">
                    {new Date(u.createdAt).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Recent Decision History */}
      {recentRequests.length > 0 && (
        <Card className="p-4 sm:p-6">
          <h2 className="font-editorial text-lg font-bold text-[#34251E] mb-3">
            Recent Request History
          </h2>
          <div className="space-y-2">
            {recentRequests.slice(0, 10).map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-2 text-xs py-2 border-b border-[#EFE7DB] last:border-b-0"
              >
                <div className="text-[#4A3B31]">
                  <strong>{r.user?.fullName || r.user?.email}</strong> ·{' '}
                  {MODULE_MAP[r.module]?.label || r.module}
                </div>
                <div className="flex items-center gap-2">
                  <Badge
                    tone={
                      r.status === 'APPROVED'
                        ? 'success'
                        : r.status === 'REJECTED'
                          ? 'error'
                          : 'warning'
                    }
                  >
                    {r.status}
                  </Badge>
                  <span className="text-[#958273]">
                    {new Date(r.createdAt).toLocaleDateString()}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

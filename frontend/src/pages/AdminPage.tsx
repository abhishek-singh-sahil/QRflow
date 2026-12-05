import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ShieldCheck,
  Users,
  Clock,
  CheckCircle2,
  XCircle,
  Search,
  FileSpreadsheet,
  IndianRupee,
  MessageSquare,
  RefreshCw,
} from 'lucide-react';
import { apiRequest } from '../services/apiClient';
import {
  Badge,
  Button,
  Card,
  SkeletonDashboard,
} from '../components/ui';
import type { AdminOverviewResponse, AdminUserRecord, ModuleKey } from '../types';

const MODULE_META: Record<
  ModuleKey,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  form: { label: 'Forms & QR', icon: FileSpreadsheet },
  payment: { label: 'QR Payments', icon: IndianRupee },
  whatsapp: { label: 'WhatsApp QR', icon: MessageSquare },
};

export default function AdminPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busyRequestId, setBusyRequestId] = useState<string | null>(null);
  const [busyToggleKey, setBusyToggleKey] = useState<string | null>(null);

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
          ? 'Access request approved and module unlocked.'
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
      setStatusMessage(
        `${MODULE_META[vars.module].label} ${vars.enabled ? 'granted' : 'revoked'} successfully.`,
      );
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

  const data = overviewQuery.data;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#D4C0A5] pb-5">
        <div>
          <p className="text-xs uppercase tracking-[0.15em] text-[#47785B] font-semibold flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            Owner Control Center
          </p>
          <h1 className="font-editorial text-3xl font-semibold text-[#34251E] mt-1">
            SaaS Admin &amp; Module Permissions
          </h1>
          <p className="text-sm text-[#49352A]/80 mt-0.5">
            Approve client access requests, view registered businesses, and grant or revoke the 3 data modules.
          </p>
        </div>

        <Button
          variant="outline"
          loading={overviewQuery.isFetching}
          loadingText="Refreshing..."
          onClick={() => void overviewQuery.refetch()}
        >
          <RefreshCw className="w-4 h-4" />
          Refresh
        </Button>
      </div>

      {statusMessage && (
        <div className="p-3.5 rounded-lg border border-[#47785B]/40 bg-[#47785B]/10 text-sm text-[#47785B] flex items-center justify-between gap-3">
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-xs underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="p-3.5 rounded-lg border border-[#B94A48]/40 bg-[#B94A48]/10 text-sm text-[#B94A48]">
          {errorMessage}
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <Card className="p-5">
          <p className="text-xs text-[#958273] uppercase tracking-wider">Registered Users</p>
          <p className="text-3xl font-semibold text-[#34251E] mt-2 tabular-nums">
            {data?.stats.totalUsers ?? 0}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-[#958273] uppercase tracking-wider">Pending Requests</p>
          <p className="text-3xl font-semibold text-[#B94A48] mt-2 tabular-nums">
            {data?.stats.pendingRequests ?? 0}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-[#958273] uppercase tracking-wider">Forms &amp; QR Active</p>
          <p className="text-3xl font-semibold text-[#34251E] mt-2 tabular-nums">
            {data?.stats.formEnabledUsers ?? 0}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-[#958273] uppercase tracking-wider">QR Payments Active</p>
          <p className="text-3xl font-semibold text-[#34251E] mt-2 tabular-nums">
            {data?.stats.paymentEnabledUsers ?? 0}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-[#958273] uppercase tracking-wider">WhatsApp QR Active</p>
          <p className="text-3xl font-semibold text-[#34251E] mt-2 tabular-nums">
            {data?.stats.whatsappEnabledUsers ?? 0}
          </p>
        </Card>
      </div>

      {/* Pending Requests Queue */}
      <Card className="p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-editorial text-xl font-semibold text-[#34251E] flex items-center gap-2">
              <Clock className="w-5 h-5 text-[#49352A]" />
              Pending Access Requests
            </h2>
            <p className="text-xs text-[#958273] mt-0.5">
              Clients who signed up and requested access to a data-collection model.
            </p>
          </div>
          <Badge tone={data?.pendingRequests.length ? 'warning' : 'success'}>
            {data?.pendingRequests.length ?? 0} pending
          </Badge>
        </div>

        {!data?.pendingRequests.length ? (
          <div className="py-8 text-center text-sm text-[#958273] border border-dashed border-[#D4C0A5] rounded-lg">
            No pending module access requests right now.
          </div>
        ) : (
          <div className="divide-y divide-[#E8DCC8]">
            {data.pendingRequests.map((req) => {
              const meta = MODULE_META[req.module];
              const Icon = meta.icon;
              return (
                <div
                  key={req.id}
                  className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#34251E]">
                        {req.user?.fullName || 'Unknown User'}
                      </span>
                      <span className="text-xs text-[#958273]">{req.user?.email}</span>
                      <Badge tone="accent">
                        <Icon className="w-3 h-3 mr-1" />
                        {meta.label}
                      </Badge>
                    </div>
                    <p className="text-xs text-[#49352A]">
                      Business: <strong>{req.business?.name || 'N/A'}</strong> ({req.business?.category || 'OTHER'}) · Requested{' '}
                      {new Date(req.createdAt).toLocaleString()}
                    </p>
                    {req.note && (
                      <p className="text-xs bg-[#F7F3EC] border border-[#E8DCC8] rounded px-3 py-1.5 text-[#302720] mt-1">
                        “{req.note}”
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      loading={busyRequestId === `${req.id}:approve`}
                      loadingText="Approving..."
                      disabled={busyRequestId !== null}
                      onClick={() => decisionMutation.mutate({ id: req.id, action: 'approve' })}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      loading={busyRequestId === `${req.id}:reject`}
                      loadingText="Rejecting..."
                      disabled={busyRequestId !== null}
                      onClick={() => decisionMutation.mutate({ id: req.id, action: 'reject' })}
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* All Registered Users & Module Permissions */}
      <Card className="p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-editorial text-xl font-semibold text-[#34251E] flex items-center gap-2">
              <Users className="w-5 h-5 text-[#49352A]" />
              Registered Users &amp; Module Access
            </h2>
            <p className="text-xs text-[#958273] mt-0.5">
              Grant or revoke access to Forms &amp; QR, QR Payments, and WhatsApp QR for any client at any time.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#958273] absolute left-3 top-2.5" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, business..."
              className="w-full bg-white border border-[#D4C0A5] rounded pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-[#49352A]"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-[#D4C0A5] text-xs uppercase tracking-wider text-[#958273]">
                <th className="py-3 pr-4">User &amp; Business</th>
                <th className="py-3 px-3">Forms &amp; QR</th>
                <th className="py-3 px-3">QR Payments</th>
                <th className="py-3 px-3">WhatsApp QR</th>
                <th className="py-3 pl-3">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DCC8]">
              {filteredUsers.map((u: AdminUserRecord) => (
                <tr key={u.id} className="align-middle">
                  <td className="py-4 pr-4">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#34251E]">{u.fullName}</span>
                      {u.isPlatformAdmin && <Badge tone="success">Owner Admin</Badge>}
                    </div>
                    <p className="text-xs text-[#958273]">{u.email}</p>
                    {u.businesses.length > 0 && (
                      <p className="text-xs text-[#49352A] mt-0.5">
                        {u.businesses.map((b) => `${b.name} (${b.category})`).join(', ')}
                      </p>
                    )}
                  </td>

                  {(['form', 'payment', 'whatsapp'] as ModuleKey[]).map((mod) => {
                    const enabled = u.modulePermissions[mod];
                    const busy = busyToggleKey === `${u.id}:${mod}`;
                    return (
                      <td key={mod} className="py-4 px-3">
                        {u.isPlatformAdmin ? (
                          <Badge tone="success">Always Enabled</Badge>
                        ) : (
                          <Button
                            size="sm"
                            variant={enabled ? 'secondary' : 'outline'}
                            loading={busy}
                            loadingText="Saving..."
                            onClick={() =>
                              togglePermissionMutation.mutate({
                                userId: u.id,
                                module: mod,
                                enabled: !enabled,
                              })
                            }
                          >
                            {enabled ? 'Granted · Revoke' : 'Locked · Grant'}
                          </Button>
                        )}
                      </td>
                    );
                  })}

                  <td className="py-4 pl-3 text-xs text-[#958273] whitespace-nowrap">
                    {new Date(u.createdAt).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

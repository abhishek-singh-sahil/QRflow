import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { io } from 'socket.io-client';
import {
  Printer,
  Volume2,
  RefreshCw,
  Radio,
  Plus,
  CheckCircle2,
  Clock,
  Download,
  Copy,
  Check,
  KeyRound,
} from 'lucide-react';
import { apiRequest, getApiBaseUrl } from '../services/apiClient';
import { useAuth } from '../hooks/useAuth';
import { Badge, Button, Card, Input, SkeletonTable } from '../components/ui';
import type { CustomerLogRecord } from '../types';

export default function ReceptionLogsPage() {
  const { activeBusiness } = useAuth();
  const queryClient = useQueryClient();

  const [socketConnected, setSocketConnected] = useState(false);
  const [simName, setSimName] = useState('');
  const [simPhone, setSimPhone] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [downloadingAgent, setDownloadingAgent] = useState(false);
  const [copiedField, setCopiedField] = useState<'url' | 'biz' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const backendOrigin = getApiBaseUrl().replace(/\/api\/?$/, '');
  const displayBackendUrl =
    typeof window !== 'undefined' && backendOrigin.startsWith('/')
      ? 'https://qrflow-cfme.onrender.com'
      : backendOrigin;

  const copyCredential = async (field: 'url' | 'biz', val: string) => {
    await navigator.clipboard.writeText(val);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 1600);
  };

  const handleDownloadAgent = async () => {
    setDownloadingAgent(true);
    setNotice(null);
    try {
      const headers: Record<string, string> = {};
      if (activeBusiness?.id) headers['X-Business-Id'] = activeBusiness.id;
      const res = await fetch(`${getApiBaseUrl()}/logs/download-agent?resolve=1`, {
        credentials: 'include',
        headers,
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        throw new Error(
          errData?.error?.message ||
            `Download failed (HTTP ${res.status}). If backend is still deploying on Render, wait 1 minute and retry.`,
        );
      }
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = (await res.json()) as { type?: string; url?: string };
        if (data.url) {
          window.location.assign(data.url);
          setNotice(
            'Downloading Motel-Divine-Reception-Companion.exe — run the installer (if Windows shows "Windows protected your PC", click More info -> Run anyway) and paste your credentials below.',
          );
          return;
        }
      }
      const disposition = res.headers.get('content-disposition') || '';
      const isExe = disposition.includes('.exe') || res.url.endsWith('.exe');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = isExe
        ? 'Motel-Divine-Reception-Companion.exe'
        : 'motel-divine-reception-agent.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setNotice(
        isExe
          ? 'Downloaded Motel-Divine-Reception-Companion.exe — double-click to install (if Windows SmartScreen appears, click More info -> Run anyway) and enter the credentials shown below.'
          : 'Downloaded motel-divine-reception-agent.zip — extract and double-click install-and-run.bat.',
      );
    } catch (err: any) {
      setNotice(err?.message || 'Could not download Reception App.');
    } finally {
      setDownloadingAgent(false);
    }
  };

  const logsQuery = useQuery({
    queryKey: ['reception-logs', activeBusiness?.id],
    queryFn: () => apiRequest<{ logs: CustomerLogRecord[] }>('/logs?limit=100'),
    enabled: Boolean(activeBusiness?.id),
  });

  useEffect(() => {
    if (!activeBusiness?.id) return;
    const apiBase = getApiBaseUrl().replace(/\/api\/?$/, '');
    const socket = io(apiBase, {
      auth: { businessId: activeBusiness.id, role: 'dashboard' },
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => setSocketConnected(true));
    socket.on('disconnect', () => setSocketConnected(false));
    socket.on('log:created', () => {
      void queryClient.invalidateQueries({ queryKey: ['reception-logs'] });
    });
    socket.on('log:updated', () => {
      void queryClient.invalidateQueries({ queryKey: ['reception-logs'] });
    });

    return () => {
      socket.disconnect();
    };
  }, [activeBusiness?.id, queryClient]);

  const simulateMutation = useMutation({
    mutationFn: () =>
      apiRequest('/logs/simulate', {
        method: 'POST',
        body: JSON.stringify({ name: simName, phone: simPhone }),
      }),
    onSuccess: () => {
      setSimName('');
      setSimPhone('');
      setNotice('Check-in simulated: voice welcome & print slip dispatched via Socket.io.');
      void queryClient.invalidateQueries({ queryKey: ['reception-logs'] });
    },
  });

  const runLogAction = async (id: string, action: 'reprint' | 'replay-voice') => {
    setBusyKey(`${id}:${action}`);
    try {
      await apiRequest(`/logs/${id}/${action}`, { method: 'POST' });
      setNotice(
        action === 'reprint'
          ? 'Print slip event re-sent to Reception Desktop App.'
          : 'Welcome voice announcement re-sent to Reception Desktop App.',
      );
    } finally {
      setBusyKey(null);
    }
  };

  if (logsQuery.isLoading) {
    return <SkeletonTable rows={6} />;
  }

  const logs = logsQuery.data?.logs ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#D4C0A5] pb-4">
        <div>
          <p className="text-xs uppercase tracking-[0.15em] text-[#958273] font-semibold flex items-center gap-2">
            <Radio className={`w-3.5 h-3.5 ${socketConnected ? 'text-[#47785B]' : 'text-[#958273]'}`} />
            {socketConnected ? 'Live Socket.io Connected' : 'Connecting Live Stream...'}
          </p>
          <h1 className="font-editorial text-3xl font-semibold text-[#34251E] mt-1">
            Live Reception Logs &amp; Reprint Monitor
          </h1>
          <p className="text-sm text-[#958273] mt-0.5">
            Track guest check-ins, desktop voice announcements, and 80mm thermal coupon printing in real time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            loading={downloadingAgent}
            loadingText="Downloading..."
            onClick={() => void handleDownloadAgent()}
          >
            <Download className="w-4 h-4" />
            Download Reception App (.exe / .zip)
          </Button>
          <Button
            variant="outline"
            loading={logsQuery.isFetching}
            loadingText="Refreshing..."
            onClick={() => void logsQuery.refetch()}
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </Button>
        </div>
      </div>

      {/* Desktop App Connection Credentials Card */}
      <Card className="p-4 bg-[#F7F3EC] border-[#D4C0A5] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#49352A]" />
            <h2 className="text-sm font-semibold text-[#34251E]">
              Desktop App Connection Credentials
            </h2>
          </div>
          <span className="text-xs text-[#958273]">
            Copy &amp; paste these into your Reception Companion App settings
          </span>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="bg-white border border-[#D4C0A5] rounded px-3 py-2 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-wider text-[#958273] font-semibold">
                Backend URL
              </p>
              <code className="text-xs text-[#34251E] break-all">{displayBackendUrl}</code>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void copyCredential('url', displayBackendUrl)}
            >
              {copiedField === 'url' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedField === 'url' ? 'Copied' : 'Copy'}
            </Button>
          </div>
          <div className="bg-white border border-[#D4C0A5] rounded px-3 py-2 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-wider text-[#958273] font-semibold">
                Your Business ID
              </p>
              <code className="text-xs text-[#34251E] break-all">{activeBusiness?.id ?? '—'}</code>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void copyCredential('biz', activeBusiness?.id ?? '')}
            >
              {copiedField === 'biz' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedField === 'biz' ? 'Copied' : 'Copy'}
            </Button>
          </div>
        </div>
      </Card>

      {/* Quick Test Check-In Bar */}
      <Card className="p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            simulateMutation.mutate();
          }}
          className="grid sm:grid-cols-12 gap-3 items-end"
        >
          <div className="sm:col-span-4">
            <Input
              label="Test Guest Name"
              placeholder="e.g. Mr. Shyam"
              required
              value={simName}
              onChange={(e) => setSimName(e.target.value)}
            />
          </div>
          <div className="sm:col-span-4">
            <Input
              label="Mobile Number"
              placeholder="e.g. +919876543210"
              required
              value={simPhone}
              onChange={(e) => setSimPhone(e.target.value)}
            />
          </div>
          <div className="sm:col-span-4">
            <Button
              type="submit"
              className="w-full"
              loading={simulateMutation.isPending}
              loadingText="Dispatching..."
            >
              <Plus className="w-4 h-4" />
              Trigger Voice &amp; Print Test
            </Button>
          </div>
        </form>
      </Card>

      {notice && (
        <div className="p-3.5 rounded-lg border border-[#47785B]/40 bg-[#47785B]/10 text-sm text-[#47785B] flex items-center justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-xs underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="bg-[#F7F3EC] border-b border-[#D4C0A5] text-xs uppercase tracking-wider text-[#958273]">
                <th className="py-3 px-4">Guest</th>
                <th className="py-3 px-4">Check-In</th>
                <th className="py-3 px-4">Assigned Coupon</th>
                <th className="py-3 px-4">Voice</th>
                <th className="py-3 px-4">Print Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DCC8]">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#958273]">
                    No guest check-ins logged yet. Send a WhatsApp message or use the test bar above.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-[#34251E]">{log.name}</p>
                      <p className="text-xs text-[#958273]">{log.phone} · {log.source}</p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#49352A] whitespace-nowrap">
                      {new Date(log.checkInTime).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-mono text-xs font-bold text-[#34251E]">{log.couponCode}</p>
                      <p className="text-xs text-[#958273]">{log.offerTitle}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <Badge tone={log.voiceAnnounced ? 'success' : 'warning'}>
                        {log.voiceAnnounced ? 'Announced' : 'Pending'}
                      </Badge>
                    </td>
                    <td className="py-3.5 px-4">
                      {log.printed ? (
                        <Badge tone="success">
                          <CheckCircle2 className="w-3 h-3 mr-1" />
                          Printed
                        </Badge>
                      ) : (
                        <Badge tone="warning">
                          <Clock className="w-3 h-3 mr-1" />
                          Scheduled ({new Date(log.printScheduledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
                        </Badge>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          loading={busyKey === `${log.id}:replay-voice`}
                          loadingText="Speaking..."
                          onClick={() => void runLogAction(log.id, 'replay-voice')}
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          Replay Voice
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={busyKey === `${log.id}:reprint`}
                          loadingText="Printing..."
                          onClick={() => void runLogAction(log.id, 'reprint')}
                        >
                          <Printer className="w-3.5 h-3.5" />
                          Reprint Slip
                        </Button>
                      </div>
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

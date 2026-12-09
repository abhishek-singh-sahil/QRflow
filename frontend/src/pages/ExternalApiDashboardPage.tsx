import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Search,
  Printer,
  MessageSquare,
  RefreshCw,
  Plus,
  CheckCircle2,
  Database,
} from 'lucide-react';
import { apiRequest, ApiError } from '../services/apiClient';
import { useAuth } from '../hooks/useAuth';
import { Badge, Button, Card, Input, SkeletonTable } from '../components/ui';
import type { ExternalApiLogRecord } from '../types';

export default function ExternalApiDashboardPage() {
  const { activeBusiness } = useAuth();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [guestName, setGuestName] = useState('');
  const [phone, setPhone] = useState('');
  const [bookingRef, setBookingRef] = useState('');
  const [amount, setAmount] = useState('2500');
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const qs = new URLSearchParams();
  if (search) qs.set('search', search);
  if (dateFrom) qs.set('dateFrom', dateFrom);
  if (dateTo) qs.set('dateTo', dateTo);

  const logsQuery = useQuery({
    queryKey: ['external-api-logs', activeBusiness?.id, search, dateFrom, dateTo],
    queryFn: () => apiRequest<{ items: ExternalApiLogRecord[] }>(`/external-logs?${qs.toString()}`),
    enabled: Boolean(activeBusiness?.id),
  });

  const addMutation = useMutation({
    mutationFn: () =>
      apiRequest('/external-logs/ingest', {
        method: 'POST',
        body: JSON.stringify({
          provider: 'eSavenue',
          guestName,
          phone,
          bookingRef,
          amount: Number(amount) || 0,
          status: 'CONFIRMED',
        }),
      }),
    onSuccess: () => {
      setGuestName('');
      setPhone('');
      setBookingRef('');
      setShowAdd(false);
      setNotice({ type: 'success', text: 'External API booking record added.' });
      void queryClient.invalidateQueries({ queryKey: ['external-api-logs'] });
    },
    onError: (err) => {
      setNotice({ type: 'error', text: err instanceof ApiError ? err.message : 'Failed to add record.' });
    },
  });

  const syncMutation = useMutation({
    mutationFn: () => apiRequest<{ imported: number }>('/external-logs/sync', { method: 'POST', body: '{}' }),
    onSuccess: (res) => {
      setNotice({ type: 'success', text: `Synced ${res.imported} new record(s) from eSavenue API.` });
      void queryClient.invalidateQueries({ queryKey: ['external-api-logs'] });
    },
    onError: (err) => {
      setNotice({ type: 'error', text: err instanceof ApiError ? err.message : 'External API sync failed.' });
    },
  });

  const sendWhatsApp = async (id: string) => {
    setSendingId(id);
    setNotice(null);
    try {
      await apiRequest(`/external-logs/${id}/send-whatsapp`, {
        method: 'POST',
        body: '{}',
      });
      setNotice({ type: 'success', text: 'WhatsApp message sent to customer.' });
      void queryClient.invalidateQueries({ queryKey: ['external-api-logs'] });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to send WhatsApp message.',
      });
    } finally {
      setSendingId(null);
    }
  };

  if (logsQuery.isLoading) {
    return <SkeletonTable rows={6} />;
  }

  const items = logsQuery.data?.items ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#D4C0A5] pb-4 no-print">
        <div>
          <p className="text-xs uppercase tracking-[0.15em] text-[#958273] font-semibold flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5" />
            eSavenue / Resavenue &amp; Third-Party APIs
          </p>
          <h1 className="font-editorial text-3xl font-semibold text-[#34251E] mt-1">
            External API Data Dashboard
          </h1>
          <p className="text-sm text-[#958273] mt-0.5">
            View booking &amp; payment records separately from Google Sheets, print clean summaries, and message guests on WhatsApp.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setShowAdd((v) => !v)}>
            <Plus className="w-4 h-4" />
            Add Record
          </Button>
          <Button
            variant="outline"
            loading={syncMutation.isPending}
            loadingText="Syncing..."
            onClick={() => syncMutation.mutate()}
          >
            <RefreshCw className="w-4 h-4" />
            Sync eSavenue API
          </Button>
          <Button onClick={() => window.print()}>
            <Printer className="w-4 h-4" />
            Print Report
          </Button>
        </div>
      </div>

      {/* Print-only header */}
      <div className="hidden print-only border-b border-slate-300 pb-3 mb-4">
        <h2 className="text-xl font-bold">MOTEL DIVINE — External API Bookings Report</h2>
        <p className="text-xs text-slate-600">Printed on {new Date().toLocaleString()}</p>
      </div>

      {showAdd && (
        <Card className="p-5 no-print">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addMutation.mutate();
            }}
            className="grid sm:grid-cols-5 gap-3 items-end"
          >
            <Input label="Guest Name" required value={guestName} onChange={(e) => setGuestName(e.target.value)} />
            <Input label="Phone" required value={phone} onChange={(e) => setPhone(e.target.value)} />
            <Input label="Booking Ref" required value={bookingRef} onChange={(e) => setBookingRef(e.target.value)} />
            <Input label="Amount (₹)" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
            <Button type="submit" loading={addMutation.isPending} loadingText="Saving...">
              Save Record
            </Button>
          </form>
        </Card>
      )}

      {notice && (
        <div
          className={`p-3.5 rounded-lg border text-sm no-print ${
            notice.type === 'success'
              ? 'border-[#47785B]/40 bg-[#47785B]/10 text-[#47785B]'
              : 'border-[#B94A48]/40 bg-[#B94A48]/10 text-[#B94A48]'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Filters */}
      <Card className="p-4 grid sm:grid-cols-4 gap-3 no-print">
        <div className="relative sm:col-span-2">
          <Search className="w-4 h-4 text-[#958273] absolute left-3 top-3" />
          <input
            type="search"
            placeholder="Search guest, phone, booking ref..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-white border border-[#D4C0A5] rounded pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-[#49352A]"
          />
        </div>
        <input
          type="date"
          aria-label="From date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="bg-white border border-[#D4C0A5] rounded px-3 py-2 text-sm"
        />
        <input
          type="date"
          aria-label="To date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className="bg-white border border-[#D4C0A5] rounded px-3 py-2 text-sm"
        />
      </Card>

      <Card className="overflow-hidden print-card">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="bg-[#F7F3EC] border-b border-[#D4C0A5] text-xs uppercase tracking-wider text-[#958273]">
                <th className="py-3 px-4">Guest &amp; Phone</th>
                <th className="py-3 px-4">Provider / Ref</th>
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">WhatsApp</th>
                <th className="py-3 px-4 text-right no-print">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DCC8]">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#958273]">
                    No external API records yet. Sync eSavenue API or add a booking record above.
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.id}>
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-[#34251E]">{item.guestName}</p>
                      <p className="text-xs text-[#958273]">{item.phone}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-mono text-xs font-semibold text-[#34251E]">{item.bookingRef}</p>
                      <p className="text-xs text-[#958273]">{item.provider}</p>
                    </td>
                    <td className="py-3.5 px-4 font-semibold tabular-nums">₹{item.amount}</td>
                    <td className="py-3.5 px-4">
                      <Badge tone="neutral">{item.status}</Badge>
                    </td>
                    <td className="py-3.5 px-4">
                      {item.whatsappSent ? (
                        <Badge tone="success">
                          <CheckCircle2 className="w-3 h-3 mr-1" />
                          Sent
                        </Badge>
                      ) : (
                        <Badge tone="warning">Not Sent</Badge>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right no-print">
                      <Button
                        size="sm"
                        variant={item.whatsappSent ? 'outline' : 'primary'}
                        loading={sendingId === item.id}
                        loadingText="Sending..."
                        onClick={() => void sendWhatsApp(item.id)}
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        {item.whatsappSent ? 'Resend WhatsApp' : 'Send WhatsApp'}
                      </Button>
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

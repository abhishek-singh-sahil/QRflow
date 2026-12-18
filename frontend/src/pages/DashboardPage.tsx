import React, { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { io } from 'socket.io-client';
import {
  MessageSquare,
  CalendarCheck2,
  UtensilsCrossed,
  BellRing,
  Printer,
  Volume2,
  RefreshCw,
  Download,
  Lock,
  Phone,
  CheckCircle2,
  Plus,
  Send,
  Search,
  KeyRound,
  LogOut,
  X,
} from 'lucide-react';
import { apiRequest, ApiError, BACKEND_ORIGIN } from '../services/apiClient';
import { MODULE_MAP } from '../config/modules';
import { useAuth } from '../hooks/useAuth';
import { Badge, Button, Card, Input, SkeletonDashboard } from '../components/ui';
import type {
  BusinessLocation,
  CustomerLogRecord,
  ExternalApiLogRecord,
  FoodOrderLogRecord,
  ModuleAccessRequestRecord,
  ModuleKey,
  RoomQueryLogRecord,
  RoomQueryStatus,
} from '../types';

type DashboardTab = 'whatsapp' | 'resavenue' | 'food' | 'room-query';

export default function DashboardPage() {
  const { activeBusiness, hasModuleAccess } = useAuth();
  const queryClient = useQueryClient();
  const whatsappUnlocked = hasModuleAccess('whatsapp');
  const bookingResAvenueUnlocked = hasModuleAccess('booking_resavenue');
  const bookingManualUnlocked = hasModuleAccess('booking_manual');
  const bookingUnlocked = hasModuleAccess('booking') || bookingResAvenueUnlocked || bookingManualUnlocked;
  const foodOrderUnlocked = hasModuleAccess('food_order');
  const roomQueryUnlocked = hasModuleAccess('room_query');
  const anyLocked = !whatsappUnlocked || !bookingUnlocked || !foodOrderUnlocked || !roomQueryUnlocked;
  const [requestingModule, setRequestingModule] = useState<ModuleKey | null>(null);
  const [requestNote, setRequestNote] = useState('');

  const [activeTab, setActiveTab] = useState<DashboardTab>('whatsapp');
  const activeTabRef = useRef<DashboardTab>('whatsapp');
  const [unreadTabs, setUnreadTabs] = useState<Record<DashboardTab, number>>({
    whatsapp: 0,
    resavenue: 0,
    food: 0,
    'room-query': 0,
  });
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [socketConnected, setSocketConnected] = useState(false);

  const handleSelectTab = (tabId: DashboardTab) => {
    setActiveTab(tabId);
    activeTabRef.current = tabId;
    setUnreadTabs((prev) => ({ ...prev, [tabId]: 0 }));
  };

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(''), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(''), 5000);
    return () => clearTimeout(t);
  }, [error]);
  const [downloadingApp, setDownloadingApp] = useState(false);

  // Printable full-sheet state for ResAvenue Booking or Food Order (normal printer, NOT live thermal)
  const [printBooking, setPrintBooking] = useState<ExternalApiLogRecord | null>(null);
  const [printFoodOrder, setPrintFoodOrder] = useState<FoodOrderLogRecord | null>(null);

  // Quick test modals/forms
  const [showAddBooking, setShowAddBooking] = useState(false);
  const [bookingSearch, setBookingSearch] = useState('');
  const [assignRoomMap, setAssignRoomMap] = useState<Record<string, string>>({});
  const [assigningBookingId, setAssigningBookingId] = useState<string | null>(null);
  const [bookingForm, setBookingForm] = useState({
    guestName: '',
    phone: '',
    bookingRef: '',
    ratePerNight: 2000,
    nights: 1,
    locationId: '',
    checkOut: '',
    provider: 'Walk-In',
  });
  const [waBookingTarget, setWaBookingTarget] = useState<{
    customerLogId: string;
    guestName: string;
    phone: string;
    locationId: string;
    ratePerNight: number;
    nights: number;
  } | null>(null);
  const [waBookingSubmitting, setWaBookingSubmitting] = useState(false);
  const [openMsgLogId, setOpenMsgLogId] = useState<string | null>(null);
  const [showAddFood, setShowAddFood] = useState(false);
  const [foodForm, setFoodForm] = useState({
    platform: 'Zomato',
    orderId: '',
    customerName: '',
    phone: '',
    itemsSummary: '',
    totalAmount: 450,
  });

  const logsQuery = useQuery({
    queryKey: ['dashboard-whatsapp-logs', activeBusiness?.id],
    queryFn: () => apiRequest<{ logs: CustomerLogRecord[] }>('/logs?limit=100'),
    enabled: Boolean(activeBusiness?.id) && whatsappUnlocked,
  });

  const bookingsQuery = useQuery({
    queryKey: ['dashboard-resavenue-logs', activeBusiness?.id],
    queryFn: () => apiRequest<{ items: ExternalApiLogRecord[] }>('/external-logs'),
    enabled: Boolean(activeBusiness?.id) && bookingUnlocked,
  });

  const locationsQuery = useQuery({
    queryKey: ['locations', activeBusiness?.id],
    queryFn: () => apiRequest<{ locations: BusinessLocation[] }>('/locations'),
    enabled: Boolean(activeBusiness?.id) && (bookingUnlocked || roomQueryUnlocked),
  });

  const foodOrdersQuery = useQuery({
    queryKey: ['dashboard-food-orders', activeBusiness?.id],
    queryFn: () => apiRequest<{ items: FoodOrderLogRecord[] }>('/food-orders'),
    enabled: Boolean(activeBusiness?.id) && foodOrderUnlocked,
  });

  const roomQueriesQuery = useQuery({
    queryKey: ['dashboard-room-queries', activeBusiness?.id],
    queryFn: () => apiRequest<{ items: RoomQueryLogRecord[] }>('/room-queries'),
    enabled: Boolean(activeBusiness?.id) && roomQueryUnlocked,
  });

  const accessQuery = useQuery({
    queryKey: ['access-requests', activeBusiness?.id],
    queryFn: () =>
      apiRequest<{ latestByModule?: Partial<Record<ModuleKey, ModuleAccessRequestRecord>> }>(
        '/access/my-requests',
      ),
    enabled: Boolean(activeBusiness?.id) && anyLocked,
  });

  // Real-time Socket.io updates across all 4 dashboard tabs
  useEffect(() => {
    if (!activeBusiness?.id) return;
    const bizId = activeBusiness.id;
    const socket = io(BACKEND_ORIGIN, {
      auth: { businessId: bizId, role: 'dashboard' },
      transports: ['websocket', 'polling'],
      withCredentials: true,
    });

    const refreshAll = () => {
      void queryClient.invalidateQueries({ queryKey: ['dashboard-whatsapp-logs', bizId] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-resavenue-logs', bizId] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-room-queries', bizId] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-food-orders', bizId] });
    };

    const markUnread = (tab: DashboardTab) => {
      if (activeTabRef.current !== tab) {
        setUnreadTabs((prev) => ({ ...prev, [tab]: (prev[tab] || 0) + 1 }));
      }
    };

    const upsertListItem = <T extends { id: string }>(
      key: string,
      field: 'logs' | 'items',
      item?: T,
    ) => {
      if (!item?.id) return;
      queryClient.setQueryData<Record<string, T[]>>([key, bizId], (old) => {
        if (!old || !Array.isArray(old[field])) return old;
        const filtered = old[field].filter((x) => x.id !== item.id);
        return { ...old, [field]: [item, ...filtered] };
      });
    };

    socket.on('connect', () => {
      setSocketConnected(true);
      socket.emit('join-business', bizId);
      refreshAll();
    });

    socket.on('disconnect', () => {
      setSocketConnected(false);
    });

    socket.on('log:created', (item: CustomerLogRecord) => {
      markUnread('whatsapp');
      upsertListItem('dashboard-whatsapp-logs', 'logs', item);
      void queryClient.invalidateQueries({ queryKey: ['dashboard-whatsapp-logs', bizId] });
    });
    socket.on('log:updated', (item: CustomerLogRecord) => {
      upsertListItem('dashboard-whatsapp-logs', 'logs', item);
      void queryClient.invalidateQueries({ queryKey: ['dashboard-whatsapp-logs', bizId] });
    });

    socket.on('resavenue:booking-created', (item: ExternalApiLogRecord) => {
      markUnread('resavenue');
      upsertListItem('dashboard-resavenue-logs', 'items', item);
      void queryClient.invalidateQueries({ queryKey: ['dashboard-resavenue-logs', bizId] });
    });
    socket.on('resavenue:booking-updated', (item: ExternalApiLogRecord) => {
      upsertListItem('dashboard-resavenue-logs', 'items', item);
      void queryClient.invalidateQueries({ queryKey: ['dashboard-resavenue-logs', bizId] });
    });

    socket.on('room:query-created', (item: RoomQueryLogRecord) => {
      markUnread('room-query');
      upsertListItem('dashboard-room-queries', 'items', item);
      void queryClient.invalidateQueries({ queryKey: ['dashboard-room-queries', bizId] });
    });
    socket.on('room:query-updated', (item: RoomQueryLogRecord) => {
      upsertListItem('dashboard-room-queries', 'items', item);
      void queryClient.invalidateQueries({ queryKey: ['dashboard-room-queries', bizId] });
    });

    socket.on('food:order-created', (item: FoodOrderLogRecord) => {
      markUnread('food');
      upsertListItem('dashboard-food-orders', 'items', item);
      void queryClient.invalidateQueries({ queryKey: ['dashboard-food-orders', bizId] });
    });
    socket.on('food:order-updated', (item: FoodOrderLogRecord) => {
      upsertListItem('dashboard-food-orders', 'items', item);
      void queryClient.invalidateQueries({ queryKey: ['dashboard-food-orders', bizId] });
    });

    return () => {
      setSocketConnected(false);
      socket.disconnect();
    };
  }, [activeBusiness?.id, queryClient]);

  const handleRequestAccess = async (mod: ModuleKey) => {
    setError('');
    setNotice('');
    setRequestingModule(mod);
    try {
      await apiRequest('/access/request', {
        method: 'POST',
        body: JSON.stringify({
          module: mod,
          note: requestNote.trim() || `Requesting ${MODULE_MAP[mod]?.label || mod} access`,
        }),
      });
      setRequestNote('');
      setNotice(`Access request for ${MODULE_MAP[mod]?.label || mod} sent to owner.`);
      await queryClient.invalidateQueries({ queryKey: ['access-requests', activeBusiness?.id] });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to send request');
    } finally {
      setRequestingModule(null);
    }
  };

  const handleReprintWhatsApp = async (logId: string) => {
    setError('');
    setNotice('');
    try {
      await apiRequest(`/logs/${logId}/reprint`, { method: 'POST' });
      setNotice('Print job sent to HotMag Reception app.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to dispatch reprint');
    }
  };

  const handleReplayRoomVoice = async (queryId: string) => {
    setError('');
    setNotice('');
    try {
      await apiRequest(`/room-queries/${queryId}/replay-voice`, { method: 'POST' });
      setNotice('Voice announcement sent to HotMag Reception speaker.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to replay voice');
    }
  };

  const handleReprintRoomQuery = async (queryId: string) => {
    setError('');
    setNotice('');
    try {
      await apiRequest(`/room-queries/${queryId}/reprint`, { method: 'POST' });
      setNotice('Room query slip reprint sent to HotMag Reception.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to reprint room query slip');
    }
  };

  const handleRoomStatusChange = async (queryId: string, status: RoomQueryStatus) => {
    try {
      await apiRequest(`/room-queries/${queryId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await queryClient.invalidateQueries({ queryKey: ['dashboard-room-queries', activeBusiness?.id] });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update status');
    }
  };

  const handlePrintBookingSheet = (booking: ExternalApiLogRecord) => {
    setPrintFoodOrder(null);
    setPrintBooking(booking);
    setTimeout(() => window.print(), 120);
  };

  const handlePrintFoodSheet = (order: FoodOrderLogRecord) => {
    setPrintBooking(null);
    setPrintFoodOrder(order);
    setTimeout(() => window.print(), 120);
  };

  const handleSendBookingWhatsApp = async (bookingId: string) => {
    setError('');
    setNotice('');
    try {
      await apiRequest(`/external-logs/${bookingId}/send-whatsapp`, { method: 'POST' });
      setNotice('WhatsApp message sent to guest.');
      await queryClient.invalidateQueries({ queryKey: ['dashboard-resavenue-logs', activeBusiness?.id] });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to send WhatsApp');
    }
  };

  const handleCreateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const nights = Math.max(1, Number(bookingForm.nights) || 1);
      const rate = Math.max(0, Number(bookingForm.ratePerNight) || 0);
      const totalAmount = rate * nights;
      const todayIso = new Date().toISOString().slice(0, 10);
      const fallbackOut = new Date(Date.now() + nights * 86400000).toISOString().slice(0, 10);
      const checkOutDate = bookingForm.checkOut || fallbackOut;

      const res = await apiRequest<{ item: ExternalApiLogRecord }>('/external-logs/ingest', {
        method: 'POST',
        body: JSON.stringify({
          provider: bookingForm.provider || 'Walk-In',
          guestName: bookingForm.guestName,
          phone: bookingForm.phone,
          bookingRef: bookingForm.bookingRef || `BK-${Date.now().toString().slice(-6)}`,
          amount: totalAmount,
          checkIn: todayIso,
          checkOut: checkOutDate,
          status: 'CONFIRMED',
        }),
      });

      if (bookingForm.locationId && res?.item?.id) {
        await apiRequest(`/external-logs/${res.item.id}/assign-room`, {
          method: 'POST',
          body: JSON.stringify({ locationId: bookingForm.locationId }),
        });
        setNotice(`Booking added & Room QR activated for ${bookingForm.guestName}.`);
      } else {
        setNotice(`Booking added for ${bookingForm.guestName}.`);
      }

      setBookingForm({
        guestName: '',
        phone: '',
        bookingRef: '',
        ratePerNight: 2000,
        nights: 1,
        locationId: '',
        checkOut: '',
        provider: 'Walk-In',
      });
      setShowAddBooking(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['dashboard-whatsapp-logs', activeBusiness?.id] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-resavenue-logs', activeBusiness?.id] }),
        queryClient.invalidateQueries({ queryKey: ['locations', activeBusiness?.id] }),
      ]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not add booking');
    }
  };

  const handleBookFromWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!waBookingTarget) return;
    if (!waBookingTarget.locationId) {
      setError('Please select a room to book.');
      return;
    }
    setError('');
    setNotice('');
    setWaBookingSubmitting(true);
    try {
      const nights = Math.max(1, Number(waBookingTarget.nights) || 1);
      const rate = Math.max(0, Number(waBookingTarget.ratePerNight) || 0);
      const totalAmount = rate * nights;
      const todayIso = new Date().toISOString().slice(0, 10);
      const checkOutIso = new Date(Date.now() + nights * 86400000).toISOString().slice(0, 10);

      const created = await apiRequest<{ item: ExternalApiLogRecord }>('/external-logs/ingest', {
        method: 'POST',
        body: JSON.stringify({
          provider: 'WhatsApp Walk-In',
          guestName: waBookingTarget.guestName.trim() || 'Guest',
          phone: waBookingTarget.phone.trim(),
          bookingRef: `WA-${Date.now().toString().slice(-6)}`,
          amount: totalAmount,
          checkIn: todayIso,
          checkOut: checkOutIso,
          status: 'CONFIRMED',
          sourceCustomerLogId: waBookingTarget.customerLogId,
        }),
      });

      const assigned = await apiRequest<{ item: ExternalApiLogRecord }>(
        `/external-logs/${created.item.id}/assign-room`,
        {
          method: 'POST',
          body: JSON.stringify({ locationId: waBookingTarget.locationId }),
        },
      );

      setNotice(
        `Booked ${assigned.item.assignedRoomName || 'Room'} for ${waBookingTarget.guestName} (₹${totalAmount}) — Room QR is now active!`,
      );
      setWaBookingTarget(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['dashboard-whatsapp-logs', activeBusiness?.id] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-resavenue-logs', activeBusiness?.id] }),
        queryClient.invalidateQueries({ queryKey: ['locations', activeBusiness?.id] }),
      ]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create room booking');
    } finally {
      setWaBookingSubmitting(false);
    }
  };

  const handleAssignRoom = async (bookingId: string, locationId: string) => {
    if (!locationId) {
      setError('Select a room first.');
      return;
    }
    setError('');
    setNotice('');
    setAssigningBookingId(bookingId);
    try {
      const res = await apiRequest<{ item: ExternalApiLogRecord }>(
        `/external-logs/${bookingId}/assign-room`,
        {
          method: 'POST',
          body: JSON.stringify({ locationId }),
        },
      );
      setNotice(`Room ${res.item.assignedRoomName} QR unlocked for ${res.item.guestName}.`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['dashboard-whatsapp-logs', activeBusiness?.id] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-resavenue-logs', activeBusiness?.id] }),
        queryClient.invalidateQueries({ queryKey: ['locations', activeBusiness?.id] }),
      ]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to assign room');
    } finally {
      setAssigningBookingId(null);
    }
  };

  const handleReleaseRoom = async (bookingId: string) => {
    setError('');
    setNotice('');
    setAssigningBookingId(bookingId);
    try {
      await apiRequest(`/external-logs/${bookingId}/release-room`, { method: 'POST' });
      setNotice('Guest checked out — Room QR is now locked.');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['dashboard-whatsapp-logs', activeBusiness?.id] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-resavenue-logs', activeBusiness?.id] }),
        queryClient.invalidateQueries({ queryKey: ['locations', activeBusiness?.id] }),
      ]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to release room');
    } finally {
      setAssigningBookingId(null);
    }
  };

  const handleCreateFoodOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/food-orders/ingest', {
        method: 'POST',
        body: JSON.stringify({
          platform: foodForm.platform,
          orderId: foodForm.orderId || `ORD-${Date.now().toString().slice(-6)}`,
          customerName: foodForm.customerName,
          phone: foodForm.phone,
          itemsSummary: foodForm.itemsSummary,
          totalAmount: Number(foodForm.totalAmount),
          status: 'NEW',
        }),
      });
      setFoodForm({ platform: 'Zomato', orderId: '', customerName: '', phone: '', itemsSummary: '', totalAmount: 450 });
      setShowAddFood(false);
      await queryClient.invalidateQueries({ queryKey: ['dashboard-food-orders', activeBusiness?.id] });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not add food order');
    }
  };

  const handleDownloadDesktopApp = async () => {
    setDownloadingApp(true);
    try {
      const apiBase = import.meta.env.VITE_API_URL || '/api';
      const token = localStorage.getItem('qrflow_access_token') || localStorage.getItem('accessToken') || '';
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
          setNotice(
            'Downloading HotMag Reception installer — if Windows shows "Windows protected your PC", click More info -> Run anyway.',
          );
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
      setError(err?.message || 'Could not download HotMag Reception');
    } finally {
      setDownloadingApp(false);
    }
  };

  if (bookingsQuery.isLoading && foodOrdersQuery.isLoading && roomQueriesQuery.isLoading) {
    return <SkeletonDashboard />;
  }

  const whatsappLogs = logsQuery.data?.logs ?? [];
  const allBookings = bookingsQuery.data?.items ?? [];
  const roomsList = (locationsQuery.data?.locations ?? []).filter((l) => l.locationType === 'ROOM');
  const occupiedRoomIds = new Set<string>([
    ...roomsList
      .filter((r) => Boolean(r.activeBookingId || r.assignedGuestName))
      .map((r) => r.id),
    ...allBookings
      .filter((b) => b.assignedRoomId && b.status !== 'CHECKED_OUT')
      .map((b) => String(b.assignedRoomId)),
  ]);
  const availableRooms = roomsList.filter((r) => !occupiedRoomIds.has(r.id));
  const bookings = bookingSearch.trim()
    ? allBookings.filter((b) => {
        const q = bookingSearch.trim().toLowerCase();
        return (
          b.guestName.toLowerCase().includes(q) ||
          b.phone.toLowerCase().includes(q) ||
          b.bookingRef.toLowerCase().includes(q) ||
          (b.assignedRoomName || '').toLowerCase().includes(q)
        );
      })
    : allBookings;
  const foodOrders = foodOrdersQuery.data?.items ?? [];
  const roomQueries = roomQueriesQuery.data?.items ?? [];
  const latestByModule = accessQuery.data?.latestByModule ?? {};

  const tabModuleMap: Record<DashboardTab, ModuleKey> = {
    whatsapp: 'whatsapp',
    resavenue: 'booking',
    food: 'food_order',
    'room-query': 'room_query',
  };
  const activeModuleKey = tabModuleMap[activeTab];
  const activeTabUnlocked = hasModuleAccess(activeModuleKey);

  const tabs: Array<{
    id: DashboardTab;
    module: ModuleKey;
    unlocked: boolean;
    label: string;
    count: number;
    icon: React.ComponentType<{ className?: string }>;
    accent: string;
  }> = [
    {
      id: 'whatsapp',
      module: 'whatsapp',
      unlocked: whatsappUnlocked,
      label: 'WhatsApp Log',
      count: whatsappLogs.length,
      icon: MessageSquare,
      accent: 'from-[#1B7B47] to-[#14532D]',
    },
    {
      id: 'resavenue',
      module: 'booking',
      unlocked: bookingUnlocked,
      label: 'Booking Log',
      count: bookings.length,
      icon: CalendarCheck2,
      accent: 'from-[#34251E] to-[#5C4033]',
    },
    {
      id: 'food',
      module: 'food_order',
      unlocked: foodOrderUnlocked,
      label: 'Online Food Order',
      count: foodOrders.length,
      icon: UtensilsCrossed,
      accent: 'from-[#B45309] to-[#78350F]',
    },
    {
      id: 'room-query',
      module: 'room_query',
      unlocked: roomQueryUnlocked,
      label: 'Room Query Log',
      count: roomQueries.length,
      icon: BellRing,
      accent: 'from-[#1D4ED8] to-[#1E3A8A]',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#D4C0A5] pb-4 no-print">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="font-editorial text-3xl font-semibold text-[#34251E]">
              {activeBusiness?.name || 'HotMag'} Dashboard
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                socketConnected
                  ? 'bg-[#DCFCE7] border-[#86EFAC] text-[#166534]'
                  : 'bg-[#F3F4F6] border-[#D1D5DB] text-[#6B7280]'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  socketConnected ? 'bg-[#16A34A] animate-pulse' : 'bg-[#9CA3AF]'
                }`}
              />
              {socketConnected ? 'Live' : 'Connecting'}
            </span>
          </div>
          <p className="text-sm text-[#958273] mt-0.5">
            Manage WhatsApp check-ins, room bookings, online food orders, and live room queries.
          </p>
        </div>
        {whatsappUnlocked && (
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              loading={downloadingApp}
              onClick={() => void handleDownloadDesktopApp()}
            >
              <Download className="w-4 h-4" />
              HotMag Reception (.exe)
            </Button>
          </div>
        )}
      </div>

      {/* Contact / Approval Banner if any module is locked */}
      {anyLocked && (
        <Card className="p-4 sm:p-5 bg-[#FFFDF9] border-[#D4C0A5] flex flex-wrap items-center justify-between gap-4 no-print">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[#34251E] font-semibold text-sm sm:text-base">
              <Lock className="w-4 h-4 text-[#B45309] shrink-0" />
              <span>Select any locked module below to request activation</span>
            </div>
            <p className="text-xs sm:text-sm text-[#6A5243]">
              Need quick activation? Contact{' '}
              <strong className="text-[#34251E]">Abhishek Singh Sahil</strong> at{' '}
              <strong className="text-[#1B7B47]">+91 6204635073</strong>.
            </p>
          </div>
          <a
            href="tel:+916204635073"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#D4C0A5] bg-white text-xs sm:text-sm font-semibold text-[#34251E] hover:bg-[#F7F3EC]"
          >
            <Phone className="w-4 h-4 text-[#1B7B47]" />
            +91 6204635073
          </a>
        </Card>
      )}

      {notice && (
        <div className="p-3 rounded-lg border border-[#47785B]/40 bg-[#47785B]/10 text-sm text-[#47785B] flex items-center justify-between gap-3 no-print">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice('')}
            aria-label="Dismiss notification"
            className="p-1 rounded hover:bg-[#47785B]/20 text-[#47785B] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {error && (
        <div className="p-3 rounded-lg border border-[#B94A48]/40 bg-[#B94A48]/10 text-sm text-[#B94A48] flex items-center justify-between gap-3 no-print">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError('')}
            aria-label="Dismiss error"
            className="p-1 rounded hover:bg-[#B94A48]/20 text-[#B94A48] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 4 Cool Dashboard Buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 no-print">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          const unreadCount = unreadTabs[tab.id] || 0;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleSelectTab(tab.id)}
              className={`group relative overflow-hidden rounded-2xl p-5 text-left transition-all cursor-pointer border ${
                isActive
                  ? `bg-gradient-to-br ${tab.accent} text-white border-transparent shadow-lg scale-[1.01]`
                  : 'bg-white text-[#34251E] border-[#D4C0A5] hover:border-[#34251E] hover:shadow-md'
              }`}
            >
              {unreadCount > 0 && (
                <span className="absolute top-2.5 right-2.5 flex items-center gap-1">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500" />
                  </span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-rose-500 text-white leading-none">
                    {unreadCount}
                  </span>
                </span>
              )}
              <div className="flex items-center justify-between">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                    isActive ? 'bg-white/20 text-white' : 'bg-[#F7F3EC] text-[#34251E]'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <span
                  className={`text-2xl font-bold tabular-nums flex items-center gap-1.5 ${
                    isActive ? 'text-white' : 'text-[#34251E]'
                  }`}
                >
                  {tab.unlocked ? (
                    tab.count
                  ) : (
                    <>
                      {tab.id !== 'whatsapp' && (
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                            isActive
                              ? 'bg-amber-400/20 text-amber-100 border-amber-300/40'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          Not Ready
                        </span>
                      )}
                      <Lock className={`w-4 h-4 ${isActive ? 'text-white/90' : 'text-[#958273]'}`} />
                    </>
                  )}
                </span>
              </div>
              <p className="mt-4 font-semibold text-base tracking-tight">{tab.label}</p>
            </button>
          );
        })}
      </div>

      {/* Active Section Content */}
      <div className="no-print">
        {!activeTabUnlocked ? (
          <Card className="p-6 sm:p-8 bg-[#FFFDF9] border-[#D4C0A5] text-center max-w-2xl mx-auto">
            <div className="w-12 h-12 rounded-2xl bg-[#F3ECE1] text-[#B45309] flex items-center justify-center mx-auto mb-4">
              <Lock className="w-6 h-6" />
            </div>
            {activeModuleKey !== 'whatsapp' && (
              <div className="mb-3">
                <Badge tone="warning">Not Ready · Coming Soon</Badge>
              </div>
            )}
            <h2 className="font-editorial text-2xl font-bold text-[#34251E]">
              {MODULE_MAP[activeModuleKey]?.label}{' '}
              {activeModuleKey !== 'whatsapp' ? 'is Not Ready Yet' : 'is Locked'}
            </h2>
            <p className="text-sm text-[#6A5243] mt-2">
              {MODULE_MAP[activeModuleKey]?.description}
            </p>
            {MODULE_MAP[activeModuleKey]?.linkedFeatures?.length ? (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <span className="text-xs text-[#857263]">Unlocks:</span>
                {MODULE_MAP[activeModuleKey].linkedFeatures.map((feat) => (
                  <Badge key={feat} tone="neutral">
                    {feat}
                  </Badge>
                ))}
              </div>
            ) : null}

            <div className="mt-6 max-w-md mx-auto space-y-3">
              {latestByModule[activeModuleKey]?.status === 'PENDING' ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 font-medium">
                  Your access request is pending approval from Owner Admin.
                </div>
              ) : (
                <>
                  {latestByModule[activeModuleKey]?.status === 'REJECTED' && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
                      Previous request was declined. You can submit a new request below.
                    </div>
                  )}
                  <Input
                    value={requestNote}
                    onChange={(e) => setRequestNote(e.target.value)}
                    placeholder="Optional note (e.g., Hotel name or branch)"
                  />
                  <Button
                    className="w-full"
                    loading={requestingModule === activeModuleKey}
                    onClick={() => void handleRequestAccess(activeModuleKey)}
                  >
                    <Send className="w-4 h-4" />
                    Request Access to {MODULE_MAP[activeModuleKey]?.shortLabel}
                  </Button>
                </>
              )}
              <p className="text-xs text-[#857263] pt-1">
                Direct Support: <strong>Abhishek Singh Sahil · +91 6204635073</strong>
              </p>
            </div>
          </Card>
        ) : (
          <>
        {/* 1. WHATSAPP LOG */}
        {activeTab === 'whatsapp' && (
          <Card className="overflow-hidden">
            <div className="p-4 border-b border-[#E8DCC8] flex flex-wrap items-center justify-between gap-3 bg-[#FFFDF9]">
              <div>
                <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
                  WhatsApp Check-In Log
                </h2>
                <p className="text-xs text-[#958273]">
                  Name, phone number, date &amp; time of reception QR scans. Use Reprint if a slip failed to print.
                </p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  void queryClient.invalidateQueries({
                    queryKey: ['dashboard-whatsapp-logs', activeBusiness?.id],
                  })
                }
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh
              </Button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F7F3EC] border-b border-[#D4C0A5] text-xs uppercase text-[#958273]">
                  <tr>
                    <th className="px-4 py-3">Guest Name</th>
                    <th className="px-4 py-3">Message</th>
                    <th className="px-4 py-3">Phone Number</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Time</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8DCC8]">
                  {whatsappLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-[#958273]">
                        No WhatsApp check-ins logged yet.
                      </td>
                    </tr>
                  ) : (
                    [...whatsappLogs]
                      .sort(
                        (a, b) =>
                          new Date(b.lastMessageAt || b.checkInTime).getTime() -
                          new Date(a.lastMessageAt || a.checkInTime).getTime(),
                      )
                      .map((log) => {
                      const dt = new Date(log.lastMessageAt || log.checkInTime);
                      const msgs = Array.isArray(log.messages) ? log.messages : [];
                      const latestMsg = msgs.length > 0 ? msgs[msgs.length - 1].text : 'WhatsApp Check-in';
                      const isMsgOpen = openMsgLogId === log.id;
                      const bookingLocked = Boolean(log.bookingId || log.hasActiveBooking);
                      return (
                        <tr key={log.id} className="hover:bg-[#F7F3EC]/50 align-top">
                          <td className="px-4 py-3 font-medium text-[#34251E]">
                            <div className="flex items-center gap-2">
                              {log.hasUnreadMessage && (
                                <span
                                  className="relative flex h-2.5 w-2.5 shrink-0"
                                  title="New incoming message"
                                >
                                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
                                </span>
                              )}
                              <span>{log.name}</span>
                            </div>
                          </td>
                          <td className="px-4 py-3 max-w-[260px]">
                            <div className="relative">
                              <button
                                type="button"
                                onClick={() => {
                                  const next = isMsgOpen ? null : log.id;
                                  setOpenMsgLogId(next);
                                  if (log.hasUnreadMessage) {
                                    void apiRequest(`/logs/${log.id}/mark-read`, { method: 'POST' }).then(() =>
                                      queryClient.invalidateQueries({
                                        queryKey: ['dashboard-whatsapp-logs', activeBusiness?.id],
                                      }),
                                    );
                                  }
                                }}
                                className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-[#D4C0A5] bg-white text-left text-xs text-[#34251E] hover:border-[#8C6E58] cursor-pointer"
                              >
                                <span className="truncate">{latestMsg}</span>
                                <span className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#F7F3EC] text-[10px] font-bold text-[#6A5243]">
                                  {msgs.length || 1} ▾
                                </span>
                              </button>
                              {isMsgOpen && (
                                <div className="mt-1.5 rounded-lg border border-[#D4C0A5] bg-white shadow-lg p-2 space-y-1.5 max-h-48 overflow-y-auto z-20">
                                  {msgs.length === 0 ? (
                                    <p className="text-xs text-[#6A5243]">Initial check-in message</p>
                                  ) : (
                                    msgs.map((m, idx) => (
                                      <div
                                        key={idx}
                                        className="text-xs border-b last:border-b-0 border-[#F0E6D6] pb-1 last:pb-0"
                                      >
                                        <p className="text-[#34251E] font-medium break-words">
                                          {idx + 1}. {m.text}
                                        </p>
                                        <p className="text-[10px] text-[#958273]">
                                          {new Date(m.timestamp).toLocaleString()}
                                        </p>
                                      </div>
                                    ))
                                  )}
                                </div>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-[#6A5243]">{log.phone}</td>
                          <td className="px-4 py-3 text-[#6A5243]">{dt.toLocaleDateString()}</td>
                          <td className="px-4 py-3 text-[#6A5243]">{dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center justify-end gap-2">
                              {bookingManualUnlocked &&
                                (bookingLocked ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#F7F3EC] border border-[#D4C0A5] text-[#6A5243]">
                                    {log.bookingCheckedOut
                                      ? 'Checked Out'
                                      : log.bookedRoomName
                                        ? `Booked (${log.bookedRoomName})`
                                        : 'Active Room'}
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setWaBookingTarget({
                                        customerLogId: log.id,
                                        guestName: log.name || '',
                                        phone: log.phone || '',
                                        locationId: '',
                                        ratePerNight: 2000,
                                        nights: 1,
                                      })
                                    }
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#1B7B47] text-white hover:bg-[#156339] transition-all cursor-pointer shadow-sm"
                                  >
                                    <KeyRound className="w-3.5 h-3.5" />
                                    Book Room
                                  </button>
                                ))}
                              <button
                                type="button"
                                onClick={() => void handleReprintWhatsApp(log.id)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#34251E] text-white hover:bg-[#49352A] cursor-pointer"
                              >
                                <Printer className="w-3.5 h-3.5" />
                                Reprint
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {/* 2. BOOKING LOG - NORMAL SHEET PRINT ONLY */}
        {activeTab === 'resavenue' && (
          <Card className="overflow-hidden">
            <div className="p-4 border-b border-[#E8DCC8] flex flex-wrap items-center justify-between gap-3 bg-[#FFFDF9]">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
                    Booking Log
                  </h2>
                  {roomsList.length > 0 && (
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold">
                      <span className="px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#166534]">
                        Available: {availableRooms.length}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[#F3ECE1] text-[#6A5243]">
                        Occupied: {roomsList.length - availableRooms.length}
                      </span>
                    </div>
                  )}
                </div>
                <p className="text-xs text-[#958273]">
                  Walk-in, WhatsApp, and online bookings with room QR activation &amp; standard A4/Letter sheet printing.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#958273] absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    value={bookingSearch}
                    onChange={(e) => setBookingSearch(e.target.value)}
                    placeholder="Search booking, guest, phone, room..."
                    className="bg-white border border-[#D4C0A5] rounded-lg pl-8 pr-3 py-1.5 text-xs w-60 focus:outline-none focus:border-[#34251E]"
                  />
                </div>
                {bookingManualUnlocked && (
                  <Button size="sm" variant="primary" onClick={() => setShowAddBooking(!showAddBooking)}>
                    <Plus className="w-3.5 h-3.5" />
                    Add New Guest Booking
                  </Button>
                )}
              </div>
            </div>

            {showAddBooking && bookingManualUnlocked && (
              <form
                onSubmit={handleCreateBooking}
                className="p-4 bg-[#F7F3EC] border-b border-[#E8DCC8] grid sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
              >
                <Input
                  label="Guest Name"
                  required
                  value={bookingForm.guestName}
                  onChange={(e) => setBookingForm({ ...bookingForm, guestName: e.target.value })}
                />
                <Input
                  label="Phone"
                  required
                  value={bookingForm.phone}
                  onChange={(e) => setBookingForm({ ...bookingForm, phone: e.target.value })}
                />
                <div>
                  <label className="block text-xs font-medium text-[#49352A] mb-1">
                    Assign Room (QR Active)
                  </label>
                  <select
                    value={bookingForm.locationId}
                    onChange={(e) => setBookingForm({ ...bookingForm, locationId: e.target.value })}
                    className="w-full bg-white border border-[#D4C0A5] rounded-lg px-2.5 py-2 text-xs text-[#34251E]"
                  >
                    <option value="">
                      {availableRooms.length === 0 ? 'All rooms occupied' : 'Select Room (Optional)...'}
                    </option>
                    {availableRooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
                <Input
                  label="Money / Night (₹)"
                  type="number"
                  min={0}
                  value={bookingForm.ratePerNight}
                  onChange={(e) =>
                    setBookingForm({ ...bookingForm, ratePerNight: Number(e.target.value) })
                  }
                />
                <Input
                  label="Nights"
                  type="number"
                  min={1}
                  value={bookingForm.nights}
                  onChange={(e) =>
                    setBookingForm({ ...bookingForm, nights: Number(e.target.value) })
                  }
                />
                <Button type="submit" size="sm">
                  Book (₹{(Number(bookingForm.ratePerNight) || 0) * Math.max(1, Number(bookingForm.nights) || 1)})
                </Button>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F7F3EC] border-b border-[#D4C0A5] text-xs uppercase text-[#958273]">
                  <tr>
                    <th className="px-4 py-3">Booking Ref</th>
                    <th className="px-4 py-3">Booking Date</th>
                    <th className="px-4 py-3">Guest &amp; Stay</th>
                    <th className="px-4 py-3">Phone</th>
                    <th className="px-4 py-3">Assign Room (QR Lock)</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8DCC8]">
                  {bookings.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-[#958273]">
                        No bookings found.
                      </td>
                    </tr>
                  ) : (
                    bookings.map((b) => (
                      <tr key={b.id} className="hover:bg-[#F7F3EC]/50">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-[#34251E]">
                          <div>{b.bookingRef}</div>
                          <span className="text-[10px] font-normal text-[#958273]">{b.status}</span>
                        </td>
                        <td className="px-4 py-3 text-xs text-[#6A5243]">
                          {b.bookingDate
                            ? new Date(b.bookingDate.replace(' ', 'T')).toLocaleString([], {
                                dateStyle: 'medium',
                                timeStyle: 'short',
                              })
                            : new Date(b.createdAt).toLocaleString([], {
                                dateStyle: 'medium',
                                timeStyle: 'short',
                              })}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-[#34251E]">{b.guestName}</div>
                          {(b.checkIn || b.checkOut) && (
                            <div className="text-[11px] text-[#958273]">
                              {b.checkIn || '?'} → {b.checkOut || '?'}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-[#6A5243]">{b.phone}</td>
                        <td className="px-4 py-3">
                          {b.status === 'CHECKED_OUT' ? (
                            <div className="inline-flex items-center gap-2">
                              <Badge tone="neutral">
                                Checked Out{b.assignedRoomName ? ` · ${b.assignedRoomName}` : ''}
                              </Badge>
                            </div>
                          ) : b.assignedRoomId || b.assignedRoomName ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge tone="success">{b.assignedRoomName}</Badge>
                              {b.phone && b.phone.replace(/\D/g, '').length >= 4 && (
                                <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-[#F3ECE1] text-[#49352A] border border-[#D4C0A5]">
                                  QR PIN: {b.phone.replace(/\D/g, '').slice(-4)}
                                </span>
                              )}
                              <button
                                type="button"
                                disabled={assigningBookingId === b.id}
                                onClick={() => void handleReleaseRoom(b.id)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border border-[#B94A48]/40 text-[#B94A48] hover:bg-[#B94A48]/10 cursor-pointer"
                              >
                                <LogOut className="w-3 h-3" />
                                Check Out
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <select
                                value={assignRoomMap[b.id] || ''}
                                onChange={(e) =>
                                  setAssignRoomMap((prev) => ({ ...prev, [b.id]: e.target.value }))
                                }
                                className="bg-white border border-[#D4C0A5] rounded px-2 py-1 text-xs"
                              >
                                <option value="">
                                  {availableRooms.length === 0 ? 'No free rooms' : 'Select Room...'}
                                </option>
                                {availableRooms.map((r) => (
                                  <option key={r.id} value={r.id}>
                                    {r.name}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={assigningBookingId === b.id || !assignRoomMap[b.id]}
                                onClick={() => void handleAssignRoom(b.id, assignRoomMap[b.id] || '')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium bg-[#1B7B47] text-white hover:bg-[#156339] disabled:opacity-40 cursor-pointer"
                              >
                                <KeyRound className="w-3 h-3" />
                                Check In
                              </button>
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 font-medium">₹{b.amount}</td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handlePrintBookingSheet(b)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#34251E] text-white hover:bg-[#49352A] cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              Print Sheet
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleSendBookingWhatsApp(b.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[#D4C0A5] text-[#34251E] hover:bg-[#F7F3EC] cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" />
                              WhatsApp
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
        )}

        {/* 3. ONLINE FOOD ORDER */}
        {activeTab === 'food' && (
          <Card className="overflow-hidden">
            <div className="p-4 border-b border-[#E8DCC8] flex flex-wrap items-center justify-between gap-3 bg-[#FFFDF9]">
              <div>
                <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
                  Online Food Orders
                </h2>
                <p className="text-xs text-[#958273]">
                  Orders collected from aggregator mid-manager with full-sheet order printing.
                </p>
              </div>
              <Button size="sm" variant="secondary" onClick={() => setShowAddFood(!showAddFood)}>
                <Plus className="w-3.5 h-3.5" />
                Log Order
              </Button>
            </div>

            {showAddFood && (
              <form
                onSubmit={handleCreateFoodOrder}
                className="p-4 bg-[#F7F3EC] border-b border-[#E8DCC8] grid sm:grid-cols-6 gap-3 items-end"
              >
                <Input
                  label="Platform"
                  value={foodForm.platform}
                  onChange={(e) => setFoodForm({ ...foodForm, platform: e.target.value })}
                />
                <Input
                  label="Customer"
                  required
                  value={foodForm.customerName}
                  onChange={(e) => setFoodForm({ ...foodForm, customerName: e.target.value })}
                />
                <Input
                  label="Phone"
                  value={foodForm.phone}
                  onChange={(e) => setFoodForm({ ...foodForm, phone: e.target.value })}
                />
                <Input
                  label="Items"
                  required
                  placeholder="2x Paneer Tikka, 3x Naan"
                  value={foodForm.itemsSummary}
                  onChange={(e) => setFoodForm({ ...foodForm, itemsSummary: e.target.value })}
                />
                <Input
                  label="Total (₹)"
                  type="number"
                  value={foodForm.totalAmount}
                  onChange={(e) => setFoodForm({ ...foodForm, totalAmount: Number(e.target.value) })}
                />
                <Button type="submit" size="sm">
                  Save Order
                </Button>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F7F3EC] border-b border-[#D4C0A5] text-xs uppercase text-[#958273]">
                  <tr>
                    <th className="px-4 py-3">Order ID</th>
                    <th className="px-4 py-3">Platform</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Items</th>
                    <th className="px-4 py-3">Total</th>
                    <th className="px-4 py-3">Time</th>
                    <th className="px-4 py-3 text-right">Print</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8DCC8]">
                  {foodOrders.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-[#958273]">
                        No online food orders logged yet.
                      </td>
                    </tr>
                  ) : (
                    foodOrders.map((order) => (
                      <tr key={order.id} className="hover:bg-[#F7F3EC]/50">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-[#34251E]">
                          {order.orderId}
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone="neutral">{order.platform}</Badge>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-[#34251E]">{order.customerName}</div>
                          {order.phone && <div className="text-xs text-[#958273]">{order.phone}</div>}
                        </td>
                        <td className="px-4 py-3 text-[#6A5243] max-w-xs truncate">
                          {order.itemsSummary || '—'}
                        </td>
                        <td className="px-4 py-3 font-medium">₹{order.totalAmount}</td>
                        <td className="px-4 py-3 text-xs text-[#6A5243]">
                          {new Date(order.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handlePrintFoodSheet(order)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#34251E] text-white hover:bg-[#49352A] cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            Print
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {/* 4. ROOM QUERY LOG */}
        {activeTab === 'room-query' && (
          <Card className="overflow-hidden">
            <div className="p-4 border-b border-[#E8DCC8] flex flex-wrap items-center justify-between gap-3 bg-[#FFFDF9]">
              <div>
                <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
                  Room Query Log
                </h2>
                <p className="text-xs text-[#958273]">
                  Live requests from Room QR codes (Room Service, Housekeeping, Maintenance, Reception).
                </p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  void queryClient.invalidateQueries({
                    queryKey: ['dashboard-room-queries', activeBusiness?.id],
                  })
                }
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh
              </Button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F7F3EC] border-b border-[#D4C0A5] text-xs uppercase text-[#958273]">
                  <tr>
                    <th className="px-4 py-3">Room</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Request Details</th>
                    <th className="px-4 py-3">Time</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8DCC8]">
                  {roomQueries.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-[#958273]">
                        No room queries received yet.
                      </td>
                    </tr>
                  ) : (
                    roomQueries.map((q) => (
                      <tr key={q.id} className="hover:bg-[#F7F3EC]/50">
                        <td className="px-4 py-3 font-semibold text-[#1B7B47]">{q.roomNumber}</td>
                        <td className="px-4 py-3">
                          <Badge tone="neutral">{q.category}</Badge>
                        </td>
                        <td className="px-4 py-3 text-[#34251E] max-w-md">{q.message}</td>
                        <td className="px-4 py-3 text-xs text-[#6A5243]">
                          {new Date(q.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={q.status}
                            onChange={(e) =>
                              void handleRoomStatusChange(q.id, e.target.value as RoomQueryStatus)
                            }
                            className="bg-white border border-[#D4C0A5] rounded px-2 py-1 text-xs font-medium"
                          >
                            <option value="NEW">New</option>
                            <option value="IN_PROGRESS">In Progress</option>
                            <option value="COMPLETED">Completed</option>
                          </select>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleReplayRoomVoice(q.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#34251E] text-white hover:bg-[#49352A] cursor-pointer"
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                              Announce
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleReprintRoomQuery(q.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[#D4C0A5] text-[#34251E] hover:bg-[#F7F3EC] cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              Reprint
                            </button>
                            {q.status !== 'COMPLETED' && (
                              <button
                                type="button"
                                onClick={() => void handleRoomStatusChange(q.id, 'COMPLETED')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[#47785B]/40 text-[#47785B] hover:bg-[#47785B]/10 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Done
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        )}
          </>
        )}
      </div>

      {/* Standard Full-Sheet Print Layout (Only visible during window.print()) */}
      {printBooking && (
        <div className="hidden print:block p-8 bg-white text-black max-w-2xl mx-auto">
          <div className="border-b-2 border-black pb-4 mb-6 flex justify-between items-start">
            <div>
              <h1 className="text-2xl font-bold uppercase">{activeBusiness?.name || 'Hotel Booking Sheet'}</h1>
              <p className="text-sm text-gray-600">Booking Confirmation Sheet · {printBooking.provider}</p>
            </div>
            <div className="text-right text-xs">
              <p>
                Booking Date:{' '}
                {printBooking.bookingDate || new Date(printBooking.createdAt).toLocaleString()}
              </p>
              <p>Ref: {printBooking.bookingRef}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4 text-sm border border-gray-300 p-4 rounded mb-6">
            <div>
              <p className="text-xs uppercase text-gray-500">Guest Name</p>
              <p className="font-semibold text-base">{printBooking.guestName}</p>
            </div>
            <div>
              <p className="text-xs uppercase text-gray-500">Phone Number</p>
              <p className="font-semibold text-base">{printBooking.phone}</p>
            </div>
            <div>
              <p className="text-xs uppercase text-gray-500">Booking Amount</p>
              <p className="font-semibold text-base">₹{printBooking.amount}</p>
            </div>
            <div>
              <p className="text-xs uppercase text-gray-500">Status</p>
              <p className="font-semibold text-base">{printBooking.status}</p>
            </div>
          </div>
          <div className="pt-8 border-t border-gray-300 flex justify-between text-xs text-gray-600">
            <span>Guest Signature: ______________________</span>
            <span>Receptionist Signature: ______________________</span>
          </div>
        </div>
      )}

      {printFoodOrder && (
        <div className="hidden print:block p-8 bg-white text-black max-w-2xl mx-auto">
          <div className="border-b-2 border-black pb-4 mb-6 flex justify-between items-start">
            <div>
              <h1 className="text-2xl font-bold uppercase">{activeBusiness?.name || 'Online Food Order'}</h1>
              <p className="text-sm text-gray-600">Platform: {printFoodOrder.platform}</p>
            </div>
            <div className="text-right text-xs">
              <p>Order ID: {printFoodOrder.orderId}</p>
              <p>Time: {new Date(printFoodOrder.createdAt).toLocaleString()}</p>
            </div>
          </div>
          <div className="space-y-3 text-sm border border-gray-300 p-4 rounded">
            <p><strong>Customer:</strong> {printFoodOrder.customerName} ({printFoodOrder.phone || 'N/A'})</p>
            <p><strong>Items:</strong> {printFoodOrder.itemsSummary || '—'}</p>
            <p className="text-lg font-bold pt-2 border-t border-gray-200">
              Total Amount: ₹{printFoodOrder.totalAmount}
            </p>
          </div>
        </div>
      )}
      {/* WhatsApp Check-In -> Book Room Popup Modal */}
      {waBookingTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 no-print">
          <div className="w-full max-w-md rounded-2xl bg-[#FFFDF9] border border-[#D4C0A5] shadow-2xl overflow-hidden animate-[fadeSlide_0.2s_ease-out]">
            <div className="px-6 py-4 bg-[#34251E] text-white flex items-center justify-between">
              <div>
                <h3 className="font-editorial text-xl font-semibold">Book Room for Guest</h3>
                <p className="text-xs text-[#D4C0A5]">
                  Sends directly to Booking Log &amp; activates Room QR.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWaBookingTarget(null)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-white/80 hover:text-white cursor-pointer"
                aria-label="Close booking modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleBookFromWhatsApp} className="p-6 space-y-4">
              <Input
                label="Guest Name (Editable)"
                required
                value={waBookingTarget.guestName}
                onChange={(e) =>
                  setWaBookingTarget({ ...waBookingTarget, guestName: e.target.value })
                }
                placeholder="Enter correct guest name"
              />

              <Input
                label="Phone Number"
                required
                value={waBookingTarget.phone}
                onChange={(e) =>
                  setWaBookingTarget({ ...waBookingTarget, phone: e.target.value })
                }
              />

              <div>
                <label className="block text-xs font-medium text-[#49352A] mb-1">
                  Select Room
                </label>
                <select
                  required
                  value={waBookingTarget.locationId}
                  onChange={(e) =>
                    setWaBookingTarget({ ...waBookingTarget, locationId: e.target.value })
                  }
                  className="w-full bg-white border border-[#D4C0A5] rounded-lg px-3 py-2 text-sm text-[#34251E] focus:outline-none focus:border-[#1B7B47]"
                >
                  <option value="">
                    {availableRooms.length === 0 ? 'All rooms are currently occupied' : 'Choose an available room...'}
                  </option>
                  {availableRooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
                {roomsList.length === 0 ? (
                  <p className="text-[11px] text-amber-700 mt-1">
                    No rooms found. Add rooms in Rooms &amp; Tables first.
                  </p>
                ) : availableRooms.length === 0 ? (
                  <p className="text-[11px] text-amber-700 mt-1">
                    All {roomsList.length} rooms are currently occupied. Check out a guest in Booking Log first.
                  </p>
                ) : null}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Money per Night (₹)"
                  type="number"
                  min={0}
                  required
                  value={waBookingTarget.ratePerNight}
                  onChange={(e) =>
                    setWaBookingTarget({
                      ...waBookingTarget,
                      ratePerNight: Number(e.target.value),
                    })
                  }
                />
                <Input
                  label="Nights"
                  type="number"
                  min={1}
                  required
                  value={waBookingTarget.nights}
                  onChange={(e) =>
                    setWaBookingTarget({
                      ...waBookingTarget,
                      nights: Math.max(1, Number(e.target.value)),
                    })
                  }
                />
              </div>

              <div className="rounded-xl bg-[#F3ECE1] border border-[#D4C0A5] px-4 py-2.5 flex items-center justify-between text-sm">
                <span className="text-[#6A5243]">Total Amount</span>
                <span className="font-bold text-lg text-[#34251E]">
                  ₹{(Number(waBookingTarget.ratePerNight) || 0) * Math.max(1, Number(waBookingTarget.nights) || 1)}
                </span>
              </div>

              <button
                type="submit"
                disabled={waBookingSubmitting || !waBookingTarget.locationId}
                className="group relative w-full overflow-hidden rounded-xl bg-gradient-to-r from-[#1B7B47] via-[#1F8F54] to-[#14532D] px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-[#1B7B47]/25 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-[#1B7B47]/35 active:translate-y-0 disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
              >
                <span className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
                <span className="relative flex items-center justify-center gap-2">
                  <KeyRound className={`w-4 h-4 ${waBookingSubmitting ? 'animate-spin' : 'group-hover:scale-110 transition-transform'}`} />
                  {waBookingSubmitting ? 'Activating Room & Booking...' : 'Confirm Booking & Activate Room QR'}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

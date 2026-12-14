import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Utensils,
  Sparkles,
  Wrench,
  BellRing,
  Mic,
  MicOff,
  Send,
  CheckCircle2,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { apiRequest } from '../services/apiClient';
import type { RoomQueryCategory } from '../types';

interface RoomMetaResponse {
  checkedIn: boolean;
  requiresPhoneVerification?: boolean;
  checkOutAt?: string | null;
  business: {
    id: string;
    name: string;
    logoUrl?: string | null;
    category: string;
  };
  location: {
    id: string;
    name: string;
    code: string;
    locationType: string;
    branchName?: string | null;
  };
}

const CATEGORIES: Array<{
  id: RoomQueryCategory;
  label: string;
  defaultMsg: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'Room Service', label: 'Room Service', defaultMsg: 'Need room service', icon: Utensils },
  { id: 'Housekeeping', label: 'Housekeeping', defaultMsg: 'Need housekeeping', icon: Sparkles },
  { id: 'Maintenance', label: 'Maintenance', defaultMsg: 'Need maintenance help', icon: Wrench },
  { id: 'Reception', label: 'Reception', defaultMsg: 'Please call / assist', icon: BellRing },
];

export default function PublicRoomAssistantPage() {
  const { token } = useParams<{ token: string }>();

  const [meta, setMeta] = useState<RoomMetaResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [verifyToken, setVerifyToken] = useState<string>(() =>
    token ? sessionStorage.getItem(`hotmag_room_verify_${token}`) || '' : '',
  );
  const [last4, setLast4] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState('');

  const [selectedCategory, setSelectedCategory] = useState<RoomQueryCategory>('General');
  const [message, setMessage] = useState('');
  const [listening, setListening] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [sentNotice, setSentNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setLoadError('');
      try {
        const res = await apiRequest<RoomMetaResponse>(`/public/rooms/${token}`);
        if (active) {
          setMeta(res);
          if (!res.checkedIn && token) {
            sessionStorage.removeItem(`hotmag_room_verify_${token}`);
            setVerifyToken('');
          }
        }
      } catch (err: any) {
        if (active) setLoadError(err?.message || 'Room QR not found');
      } finally {
        if (active) setLoading(false);
      }
    }
    if (token) {
      void load();
    }
    return () => {
      active = false;
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, [token]);

  const handleVerifyPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setVerifying(true);
    setVerifyError('');
    try {
      const res = await apiRequest<{ verified: boolean; verifyToken: string }>(
        `/public/rooms/${token}/verify`,
        {
          method: 'POST',
          body: JSON.stringify({ last4: last4.trim() }),
        },
      );
      sessionStorage.setItem(`hotmag_room_verify_${token}`, res.verifyToken);
      setVerifyToken(res.verifyToken);
    } catch (err: any) {
      setVerifyError(
        err?.message || 'Validation failed. Please check the last 4 digits of your booking phone.',
      );
    } finally {
      setVerifying(false);
    }
  };

  const sendQuery = async (
    category: RoomQueryCategory,
    text: string,
    inputType: 'preset' | 'voice' | 'typed' = 'typed',
  ) => {
    const trimmed = text.trim();
    if (!trimmed || !token) return;
    setSubmitting(true);
    setErrorMsg('');
    setSentNotice('');
    try {
      await apiRequest(`/public/rooms/${token}/query`, {
        method: 'POST',
        headers: verifyToken ? { 'x-room-verify-token': verifyToken } : {},
        body: JSON.stringify({
          category,
          message: trimmed,
          inputType,
        }),
      });
      setSentNotice(`Sent to reception (${category}).`);
      setMessage('');
    } catch (err: any) {
      if (err?.status === 403 && token) {
        sessionStorage.removeItem(`hotmag_room_verify_${token}`);
        setVerifyToken('');
      }
      setErrorMsg(err?.message || 'Could not send request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCategoryTap = (cat: (typeof CATEGORIES)[number]) => {
    setSelectedCategory(cat.id);
    if (!message.trim()) {
      void sendQuery(cat.id, cat.defaultMsg, 'preset');
    }
  };

  const handleVoiceToggle = () => {
    setErrorMsg('');
    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setErrorMsg('Voice input not supported on this browser. Please type below.');
      return;
    }

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const recognition = new SpeechRec();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setMessage(transcript);
        void sendQuery(selectedCategory, transcript, 'voice');
      }
      setListening(false);
    };

    recognition.onerror = () => {
      setListening(false);
      setErrorMsg('Could not hear clearly. Please try again or type below.');
    };

    recognition.onend = () => {
      setListening(false);
    };

    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5F7F5] flex items-center justify-center p-6">
        <div className="w-full max-w-sm bg-white rounded-3xl p-8 border border-[#E2E8E4] text-center space-y-4">
          <div className="h-6 w-40 mx-auto bg-[#E8EFEA] rounded animate-pulse" />
          <div className="h-5 w-24 mx-auto bg-[#E8EFEA] rounded-full animate-pulse" />
          <div className="grid grid-cols-2 gap-3 pt-2">
            <div className="h-24 bg-[#F1F5F2] rounded-2xl animate-pulse" />
            <div className="h-24 bg-[#F1F5F2] rounded-2xl animate-pulse" />
            <div className="h-24 bg-[#F1F5F2] rounded-2xl animate-pulse" />
            <div className="h-24 bg-[#F1F5F2] rounded-2xl animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (loadError || !meta) {
    return (
      <div className="min-h-screen bg-[#F5F7F5] flex items-center justify-center p-6">
        <div className="w-full max-w-sm bg-white rounded-3xl p-8 border border-[#E2E8E4] text-center">
          <p className="text-base font-semibold text-[#1E293B]">QR Not Active</p>
          <p className="text-xs text-[#64748B] mt-1">{loadError || 'Please contact reception.'}</p>
        </div>
      </div>
    );
  }

  const roomBadge = meta.location.name.toUpperCase();

  // GATE 1: Room not checked in yet
  if (!meta.checkedIn) {
    return (
      <div className="min-h-screen bg-[#F5F7F5] flex items-start sm:items-center justify-center p-4 py-6">
        <div className="w-full max-w-sm bg-white rounded-[28px] border border-[#E2E8E4] shadow-sm p-7 text-center space-y-4">
          <h1 className="text-2xl font-extrabold tracking-tight text-[#1B7B47] uppercase">
            {meta.business.name}
          </h1>
          <span className="inline-block px-3.5 py-1 rounded-full bg-[#D8F3E2] text-[#166534] text-xs font-bold uppercase">
            {roomBadge}
          </span>
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[#FEF3C7] text-[#B45309] flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <p className="text-base font-bold text-[#111827]">Check-In Required</p>
            <p className="text-xs text-[#64748B]">
              This Room QR is currently locked. Please complete check-in at reception to activate room services.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // GATE 2: Last 4 digits of booking phone verification
  if (!verifyToken) {
    return (
      <div className="min-h-screen bg-[#F5F7F5] flex items-start sm:items-center justify-center p-4 py-6">
        <div className="w-full max-w-sm bg-white rounded-[28px] border border-[#E2E8E4] shadow-sm p-7 space-y-5">
          <div className="text-center space-y-1.5">
            <h1 className="text-2xl font-extrabold tracking-tight text-[#1B7B47] uppercase">
              {meta.business.name}
            </h1>
            <span className="inline-block px-3.5 py-1 rounded-full bg-[#D8F3E2] text-[#166534] text-xs font-bold uppercase">
              {roomBadge}
            </span>
          </div>

          <div className="text-center space-y-1">
            <div className="w-10 h-10 mx-auto rounded-xl bg-[#ECFDF3] text-[#1B7B47] flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h2 className="text-base font-bold text-[#111827]">Verify Your Room</h2>
            <p className="text-xs text-[#64748B]">
              Enter the last 4 digits of the phone number used for your booking.
            </p>
          </div>

          <form onSubmit={handleVerifyPhone} className="space-y-3">
            <input
              type="tel"
              inputMode="numeric"
              maxLength={4}
              required
              pattern="\d{4}"
              value={last4}
              onChange={(e) => setLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="e.g. 4321"
              aria-label="Last 4 digits of phone number"
              className="w-full text-center text-xl font-bold tracking-[0.4em] bg-[#F8FAF9] border border-[#D1DDD6] rounded-2xl py-3 px-4 focus:outline-none focus:border-[#1B7B47]"
            />
            {verifyError && (
              <div className="text-center text-xs font-medium text-[#B91C1C] bg-[#FEE2E2] border border-[#FECACA] rounded-xl py-2 px-3">
                {verifyError}
              </div>
            )}
            <button
              type="submit"
              disabled={verifying || last4.length !== 4}
              className="w-full py-3 rounded-2xl bg-[#1B7B47] text-white text-sm font-bold hover:bg-[#156339] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {verifying ? 'Verifying...' : 'Verify & Open'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F7F5] flex items-start sm:items-center justify-center p-4 py-6">
      <div className="w-full max-w-sm bg-white rounded-[28px] border border-[#E2E8E4] shadow-sm p-6 space-y-5">
        {/* Header */}
        <div className="text-center space-y-1.5">
          <h1 className="text-2xl font-extrabold tracking-tight text-[#1B7B47] uppercase">
            {meta.business.name}
          </h1>
          <p className="text-[11px] font-medium tracking-[0.14em] text-[#64748B] uppercase">
            International · Guest Assistant
          </p>
          <div className="pt-1">
            <span className="inline-block px-3.5 py-1 rounded-full bg-[#D8F3E2] text-[#166534] text-xs font-bold tracking-wide uppercase">
              {roomBadge}
            </span>
          </div>
        </div>

        <h2 className="text-center text-lg font-bold text-[#111827]">How can we help you?</h2>

        {/* 4 Clean Service Cards */}
        <div className="grid grid-cols-2 gap-3">
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const isSelected = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                disabled={submitting}
                onClick={() => handleCategoryTap(cat)}
                className={`flex flex-col items-center justify-center gap-2 py-5 px-3 rounded-2xl border transition-all active:scale-[0.98] ${
                  isSelected
                    ? 'bg-[#ECFDF3] border-[#1B7B47] text-[#14532D]'
                    : 'bg-[#F8FAF9] border-[#E5EAE7] text-[#1F2937] hover:border-[#1B7B47]/50'
                }`}
              >
                <Icon className="w-6 h-6 text-[#1B7B47]" />
                <span className="text-sm font-semibold">{cat.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tap & Speak */}
        <button
          type="button"
          onClick={handleVoiceToggle}
          disabled={submitting}
          className={`w-full rounded-2xl border p-4 text-center transition-all active:scale-[0.99] ${
            listening
              ? 'bg-[#DCFCE7] border-[#16A34A] ring-2 ring-[#16A34A]/30'
              : 'bg-white border-[#E2E8E4] hover:border-[#1B7B47]/60'
          }`}
        >
          <div className="flex flex-col items-center gap-1.5">
            {listening ? (
              <MicOff className="w-6 h-6 text-[#DC2626] animate-pulse" />
            ) : (
              <Mic className="w-6 h-6 text-[#1B7B47]" />
            )}
            <span className="text-sm font-bold text-[#111827]">
              {listening ? 'Listening... Tap to stop' : 'Tap and speak'}
            </span>
            <span className="text-[11px] text-[#6B7280]">
              Example: Please send two bottles of water.
            </span>
          </div>
        </button>

        {/* Type Request */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendQuery(selectedCategory, message, 'typed');
          }}
          className="rounded-2xl bg-[#F1F5F2] border border-[#E2E8E4] p-3 space-y-2"
        >
          <label className="block text-[11px] text-[#4B5563] font-semibold px-1">
            Type &amp; send your order or query
          </label>
          <div className="flex items-end gap-2">
            <textarea
              rows={2}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  if (message.trim() && !submitting) {
                    void sendQuery(selectedCategory, message, 'typed');
                  }
                }
              }}
              placeholder="e.g. 2 Shahi Paneer, 6 Butter Roti, 2 Water Bottles"
              className="flex-1 resize-none bg-transparent text-sm text-[#111827] placeholder-[#9CA3AF] px-1 py-1 focus:outline-none"
            />
            <button
              type="submit"
              disabled={submitting || !message.trim()}
              className="h-9 px-3 rounded-xl bg-[#1B7B47] text-white flex items-center justify-center gap-1.5 text-xs font-semibold disabled:opacity-40 hover:bg-[#156339] transition-colors shrink-0"
              aria-label="Send request"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>Send</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Feedback */}
        {sentNotice && (
          <div className="flex items-center justify-center gap-2 text-xs font-semibold text-[#166534] bg-[#DCFCE7] border border-[#86EFAC] rounded-xl py-2.5 px-3">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{sentNotice}</span>
          </div>
        )}
        {errorMsg && (
          <div className="text-center text-xs font-medium text-[#B91C1C] bg-[#FEE2E2] border border-[#FECACA] rounded-xl py-2 px-3">
            {errorMsg}
          </div>
        )}
      </div>
    </div>
  );
}

import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  QrCode,
  FileSpreadsheet,
  ShieldCheck,
  ArrowRight,
  IndianRupee,
  MessageSquare,
  Utensils,
  Hotel,
  Music,
  Stethoscope,
  Store,
  CheckCircle2,
  Sparkles,
  ChevronDown,
  Smartphone,
  Zap,
  Layers,
  Play,
} from 'lucide-react';
import { Button } from '../components/ui';
import { useAuth } from '../hooks/useAuth';

type FlowTab = 'forms' | 'payments' | 'whatsapp';
type IndustryId = 'restaurant' | 'hotel' | 'club' | 'clinic' | 'retail';

const FLOW_TABS: Record<
  FlowTab,
  {
    id: FlowTab;
    label: string;
    badge: string;
    accentBg: string;
    accentText: string;
    accentBorder: string;
    pillColor: string;
    qrTitle: string;
    qrSub: string;
    phoneTitle: string;
    phoneLines: string[];
    phoneCta: string;
    sheetTab: string;
    headers: string[];
    baseRows: string[][];
    simulatedRow: string[];
  }
> = {
  forms: {
    id: 'forms',
    label: 'Smart Forms QR',
    badge: 'Table & Room Tagged',
    accentBg: 'bg-[#EEF5F0]',
    accentText: 'text-[#1F7A4D]',
    accentBorder: 'border-[#1F7A4D]/30',
    pillColor: 'bg-[#1F7A4D] text-white',
    qrTitle: 'Table 04 · Feedback',
    qrSub: 'Auto-tags location in every row',
    phoneTitle: 'Guest Experience Form',
    phoneLines: ['Location: Table 04 (Patio)', 'Rating: ★★★★★ (5/5)', 'Comments: Loved the pasta!'],
    phoneCta: 'Submit Feedback',
    sheetTab: 'Submissions',
    headers: ['Location', 'Guest Name', 'Rating', 'Feedback'],
    baseRows: [
      ['Table 02', 'Ananya R.', '5 / 5', 'Great ambience!'],
      ['Room 305', 'Vikram S.', '4 / 5', 'Fast check-in'],
    ],
    simulatedRow: ['Table 04', 'Priya M.', '5 / 5', 'Loved the pasta!'],
  },
  payments: {
    id: 'payments',
    label: 'UPI Entry Fee QR',
    badge: 'Data First + Direct UPI',
    accentBg: 'bg-[#FEF6E7]',
    accentText: 'text-[#B45309]',
    accentBorder: 'border-[#D97706]/35',
    pillColor: 'bg-[#D97706] text-white',
    qrTitle: 'Entry Gate · ₹150',
    qrSub: 'Saves customer data, opens GPay/PhonePe',
    phoneTitle: 'Entry Pass · ₹150',
    phoneLines: ['Customer Name: Rohan Kapoor', 'Mobile: +91 98765 43210', 'Opens UPI App (0% Gateway Fee)'],
    phoneCta: 'Pay Now via UPI',
    sheetTab: 'Entry Payments',
    headers: ['Customer Name', 'Mobile', 'Amount', 'Ref ID'],
    baseRows: [
      ['Neha Verma', '9811223344', '₹150', 'ENT-2026-8F1A'],
      ['Arjun Mehta', '9822334455', '₹150', 'ENT-2026-9C2D'],
    ],
    simulatedRow: ['Rohan Kapoor', '9876543210', '₹150', 'ENT-2026-4E7B'],
  },
  whatsapp: {
    id: 'whatsapp',
    label: 'WhatsApp Lead QR',
    badge: 'Direct App Open',
    accentBg: 'bg-[#EAFBF0]',
    accentText: 'text-[#15803D]',
    accentBorder: 'border-[#22C55E]/35',
    pillColor: 'bg-[#16A34A] text-white',
    qrTitle: 'Scan → Opens WhatsApp',
    qrSub: 'No website stop — guest just hits Send',
    phoneTitle: 'WhatsApp Chat (Pre-filled)',
    phoneLines: [
      'To: +91 98765 43210 (Your Business)',
      '"Hello, I visited your business and would like to connect with you."',
      'Webhook captures lead automatically',
    ],
    phoneCta: 'Send on WhatsApp',
    sheetTab: 'WhatsApp Leads',
    headers: ['Customer Name', 'WhatsApp No.', 'Message', 'Source'],
    baseRows: [
      ['Karan M.', '+919900112233', 'Hello, I visited...', 'WhatsApp QR'],
      ['Sanya K.', '+919811009988', 'Need table booking', 'WhatsApp QR'],
    ],
    simulatedRow: ['Abhishek S.', '+919117261314', 'Hello, I visited...', 'WhatsApp QR'],
  },
};

const INDUSTRIES: Record<
  IndustryId,
  {
    id: IndustryId;
    name: string;
    icon: React.ComponentType<{ className?: string }>;
    color: string;
    bgSoft: string;
    borderSoft: string;
    headline: string;
    problems: string[];
    solutions: string[];
    sheetColumns: string[];
  }
> = {
  restaurant: {
    id: 'restaurant',
    name: 'Restaurants & Cafés',
    icon: Utensils,
    color: 'text-[#B45309]',
    bgSoft: 'bg-[#FEF6E7]',
    borderSoft: 'border-[#F59E0B]/30',
    headline: 'Know which table gave feedback & build your own repeat-customer WhatsApp list.',
    problems: [
      'Paper feedback slips get lost and never tell you which table had an issue.',
      'Delivery apps own your customer phone numbers instead of your restaurant.',
      'Staff waste hours copying daily entries into Excel.',
    ],
    solutions: [
      'Place table-tagged QR cards so every rating logs with the exact table number in Google Sheets.',
      'Put a WhatsApp Lead QR on bills & standees to collect verified guest numbers in 1 tap.',
      'Use UPI Entry QR for weekend live-music cover charges with automatic guest phone capture.',
    ],
    sheetColumns: ['Location (Table 04)', 'Guest Name', 'Mobile Number', 'Rating / Message'],
  },
  hotel: {
    id: 'hotel',
    name: 'Hotels & Resorts',
    icon: Hotel,
    color: 'text-[#1F7A4D]',
    bgSoft: 'bg-[#EEF5F0]',
    borderSoft: 'border-[#1F7A4D]/30',
    headline: 'Digitize room service, check-in feedback, spa entry & concierge WhatsApp leads.',
    problems: [
      'Guests hesitate to download a hotel app just to request housekeeping or give feedback.',
      'Front desk struggles to track pool/spa day-pass guests in a centralized sheet.',
      'Concierge WhatsApp inquiries get buried on personal phones.',
    ],
    solutions: [
      'Room-specific QR cards open instant mobile forms tagged by Room Number & Floor.',
      'Collect pool/activity entry fees via standard UPI apps while logging guest details to Sheets.',
      'Route WhatsApp QR scans through Cloud API webhooks straight into a live concierge Sheet.',
    ],
    sheetColumns: ['Room / Suite', 'Guest Name', 'Contact Number', 'Request / Lead'],
  },
  club: {
    id: 'club',
    name: 'Clubs, Lounges & Events',
    icon: Music,
    color: 'text-[#6D28D9]',
    bgSoft: 'bg-[#F3EEFE]',
    borderSoft: 'border-[#7C3AED]/30',
    headline: 'Capture every entry-gate visitor’s name & phone before they pay cover charges via UPI.',
    problems: [
      'Direct UPI static QR codes give you money, but zero customer names or phone numbers.',
      'Payment gateways take 2% fees on every entry ticket.',
      'No searchable guest list for future VIP nights or event promotions.',
    ],
    solutions: [
      'Guests scan the gate QR, enter Name + Mobile, and tap Pay Now to open GPay/PhonePe/Paytm with ₹0 gateway fees.',
      'Every entry generates a unique Reference ID and logs immediately to Google Sheets.',
      'VIP table WhatsApp QR captures high-intent booking leads in real time.',
    ],
    sheetColumns: ['Customer Name', 'Mobile Number', 'Entry Amount', 'Entry Reference ID'],
  },
  clinic: {
    id: 'clinic',
    name: 'Clinics, Salons & Wellness',
    icon: Stethoscope,
    color: 'text-[#0F766E]',
    bgSoft: 'bg-[#ECFDF8]',
    borderSoft: 'border-[#0D9488]/30',
    headline: 'Eliminate clipboards at reception with instant intake forms & WhatsApp booking leads.',
    problems: [
      'Patients & salon clients spend 10 minutes filling paper intake forms at the desk.',
      'Receptionists manually type phone numbers into spreadsheets for reminders.',
      'Walk-in visitors leave without sharing contact details.',
    ],
    solutions: [
      'Reception QR opens a mobile intake form that syncs directly to your clinic Google Sheet.',
      'Consultation fee QR captures visitor info and launches any UPI app seamlessly.',
      'WhatsApp QR lets clients book follow-ups in 1 tap while logging their WhatsApp number.',
    ],
    sheetColumns: ['Client Name', 'Phone / WhatsApp', 'Service / Note', 'Timestamp'],
  },
  retail: {
    id: 'retail',
    name: 'Retail, Showrooms & Co-working',
    icon: Store,
    color: 'text-[#1D4ED8]',
    bgSoft: 'bg-[#EFF6FF]',
    borderSoft: 'border-[#3B82F6]/30',
    headline: 'Convert showroom walk-ins and day-pass visitors into an organized Google Sheets CRM.',
    problems: [
      'Showroom visitors browse products and leave without sales reps capturing their interest.',
      'Co-working day-pass visitors pay at the desk without digital visitor logs.',
      'Multiple branches have scattered spreadsheets instead of one unified workspace.',
    ],
    solutions: [
      'Product standee WhatsApp QRs pre-fill the item name so leads log automatically to Sheets.',
      'Co-working day-pass QR logs guest details and opens UPI in seconds.',
      'Manage multiple branches under one SaaS account with separate Google Sheets per branch.',
    ],
    sheetColumns: ['Visitor Name', 'WhatsApp / Phone', 'Branch / Product', 'Lead Source'],
  },
};

const FAQS = [
  {
    q: 'Do my customers need to download any app?',
    a: 'No. Customers just point their phone camera at the QR code. Smart Forms and UPI Entry pages open in their mobile browser, and WhatsApp Lead QRs open WhatsApp directly with your message pre-filled.',
  },
  {
    q: 'How fast does customer data appear in Google Sheets?',
    a: 'In real time (typically under 1 second). QRFlow saves every submission in MongoDB first and pushes it to your connected Google Sheet immediately, with an automatic background retry worker if Google APIs are temporarily busy.',
  },
  {
    q: 'Can each business use its own Google Sheet and WhatsApp Cloud API?',
    a: 'Yes! QRFlow is built as a multi-tenant SaaS platform. Each property connects its own Google account (OAuth 2.0) and configures its own Meta WhatsApp Cloud API credentials, webhook URL, and separate Google Sheets tabs.',
  },
  {
    q: 'Are there any payment gateway commissions on UPI Entry QR?',
    a: 'Zero commissions from QRFlow. We capture the customer’s Name and Mobile Number first, log them to Google Sheets, and launch a standard upi://pay intent directly to your business UPI ID.',
  },
];

export default function LandingPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<FlowTab>('forms');
  const [simulated, setSimulated] = useState<Record<FlowTab, boolean>>({
    forms: false,
    payments: false,
    whatsapp: false,
  });
  const [activeIndustry, setActiveIndustry] = useState<IndustryId>('restaurant');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const flow = FLOW_TABS[activeTab];
  const industry = INDUSTRIES[activeIndustry];
  const rowsToShow = simulated[activeTab]
    ? [flow.simulatedRow, ...flow.baseRows]
    : flow.baseRows;

  return (
    <div className="min-h-screen bg-[#F7F3EC] text-[#302720] flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-[#D4C0A5]/80 bg-white/95 backdrop-blur">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 bg-gradient-to-br from-[#34251E] to-[#6B4A35] text-[#E8DCC8] rounded-lg flex items-center justify-center font-editorial font-bold shadow-sm">
              Q
            </div>
            <div>
              <span className="font-semibold text-lg text-[#34251E] block leading-none">
                QRFlow
              </span>
              <span className="text-[10px] uppercase tracking-[0.14em] text-[#958273]">
                QR → Real-Time Sheets
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#49352A]">
            <a href="#solutions" className="hover:text-[#1F7A4D] transition-colors">
              Solutions
            </a>
            <a href="#how-it-works" className="hover:text-[#1F7A4D] transition-colors">
              How It Works
            </a>
            <a href="#industries" className="hover:text-[#1F7A4D] transition-colors">
              Who It&apos;s For
            </a>
            <a href="#faq" className="hover:text-[#1F7A4D] transition-colors">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            {user ? (
              <Link to="/dashboard">
                <Button>
                  Open Dashboard
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="ghost">Sign In</Button>
                </Link>
                <Link to="/register">
                  <Button>Get Started Free</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section with Interactive Live Flow Simulator */}
      <section className="relative overflow-hidden border-b border-[#D4C0A5]/70 bg-gradient-to-br from-[#FBF8F3] via-[#F7F3EC] to-[#EFE5D5]">
        <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-[#1F7A4D]/10 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-96 h-96 rounded-full bg-[#D97706]/10 blur-3xl pointer-events-none" />

        <div className="relative max-w-6xl mx-auto px-6 py-14 sm:py-20 grid lg:grid-cols-12 gap-10 items-center">
          {/* Left Hero Copy */}
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-[#D4C0A5] shadow-xs text-xs font-medium text-[#49352A]">
              <Sparkles className="w-3.5 h-3.5 text-[#D97706]" />
              All-in-One QR Data Collection → Google Sheets SaaS
            </div>

            <h1 className="font-editorial text-4xl sm:text-5xl text-[#34251E] leading-[1.12]">
              Turn every QR scan into{' '}
              <span className="text-[#1F7A4D]">live Google Sheets</span>,{' '}
              <span className="text-[#B45309]">UPI entries</span> &amp;{' '}
              <span className="text-[#15803D]">WhatsApp leads</span>.
            </h1>

            <p className="text-base sm:text-lg text-[#49352A]/85 leading-relaxed max-w-xl">
              Stop losing customer contacts at tables, hotel rooms, and entry gates. Generate smart QR codes for forms, UPI payments, and WhatsApp chats — and watch verified customer records arrive in your Google Sheets in real time.
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              <Link to={user ? '/dashboard' : '/register'}>
                <Button size="lg">
                  {user ? 'Go to Workspace' : 'Create Free Workspace'}
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
              <a href="#solutions">
                <Button variant="outline" size="lg">
                  Explore 3 Modules
                </Button>
              </a>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-4 border-t border-[#D4C0A5]/70">
              <div className="bg-white/80 rounded-lg p-3 border border-[#E8DCC8]">
                <p className="text-lg font-bold text-[#1F7A4D]">&lt; 1s</p>
                <p className="text-[11px] text-[#958273]">Real-time Sheet sync</p>
              </div>
              <div className="bg-white/80 rounded-lg p-3 border border-[#E8DCC8]">
                <p className="text-lg font-bold text-[#B45309]">₹0 Fee</p>
                <p className="text-[11px] text-[#958273]">Direct UPI app launch</p>
              </div>
              <div className="bg-white/80 rounded-lg p-3 border border-[#E8DCC8]">
                <p className="text-lg font-bold text-[#15803D]">1 Scan</p>
                <p className="text-[11px] text-[#958273]">Direct WhatsApp chat</p>
              </div>
            </div>
          </div>

          {/* Right Interactive Live Flow Simulator */}
          <div className="lg:col-span-6">
            <div className="bg-white border border-[#D4C0A5] rounded-2xl shadow-[0_12px_36px_rgba(52,37,30,0.09)] overflow-hidden">
              {/* Interactive Module Switcher */}
              <div className="p-3 bg-[#F7F3EC] border-b border-[#E8DCC8] flex flex-wrap gap-2">
                {(Object.keys(FLOW_TABS) as FlowTab[]).map((key) => {
                  const item = FLOW_TABS[key];
                  const active = activeTab === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setActiveTab(key)}
                      className={`flex-1 min-w-[120px] px-3 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                        active
                          ? `${item.pillColor} shadow-xs`
                          : 'bg-white text-[#49352A] border border-[#D4C0A5]/70 hover:bg-[#EFE7DA]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <div className="p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${flow.accentBg} ${flow.accentText} border ${flow.accentBorder}`}
                  >
                    <Zap className="w-3.5 h-3.5" />
                    {flow.badge}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setSimulated((prev) => ({ ...prev, [activeTab]: !prev[activeTab] }))
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-[#34251E] text-white hover:bg-[#49352A] cursor-pointer"
                  >
                    <Play className="w-3 h-3" />
                    {simulated[activeTab] ? 'Reset Demo Scan' : 'Simulate Customer Scan →'}
                  </button>
                </div>

                {/* Visual QR Card -> Mobile Screen Preview */}
                <div className="grid sm:grid-cols-12 gap-3 items-stretch">
                  {/* Illustrated QR Card */}
                  <div
                    className={`sm:col-span-5 rounded-xl p-4 border ${flow.accentBorder} ${flow.accentBg} flex flex-col items-center justify-center text-center`}
                  >
                    <div className="bg-white p-2.5 rounded-lg border border-[#D4C0A5] shadow-xs">
                      <svg
                        viewBox="0 0 64 64"
                        className="w-20 h-20 text-[#34251E]"
                        aria-label="Sample QR Preview"
                      >
                        <rect x="4" y="4" width="18" height="18" rx="2" fill="none" stroke="currentColor" strokeWidth="4" />
                        <rect x="10" y="10" width="6" height="6" fill="currentColor" />
                        <rect x="42" y="4" width="18" height="18" rx="2" fill="none" stroke="currentColor" strokeWidth="4" />
                        <rect x="48" y="10" width="6" height="6" fill="currentColor" />
                        <rect x="4" y="42" width="18" height="18" rx="2" fill="none" stroke="currentColor" strokeWidth="4" />
                        <rect x="10" y="48" width="6" height="6" fill="currentColor" />
                        <rect x="28" y="8" width="6" height="6" fill="currentColor" />
                        <rect x="28" y="20" width="8" height="8" fill="currentColor" />
                        <rect x="10" y="28" width="10" height="6" fill="currentColor" />
                        <rect x="28" y="34" width="6" height="10" fill="currentColor" />
                        <rect x="40" y="28" width="10" height="6" fill="currentColor" />
                        <rect x="42" y="42" width="8" height="8" fill="currentColor" />
                        <rect x="52" y="52" width="8" height="8" fill="currentColor" />
                        <rect x="28" y="50" width="8" height="8" fill="currentColor" />
                      </svg>
                    </div>
                    <p className="text-xs font-semibold text-[#34251E] mt-2.5">{flow.qrTitle}</p>
                    <p className="text-[11px] text-[#49352A]/80 mt-0.5">{flow.qrSub}</p>
                  </div>

                  {/* Mobile Experience Preview */}
                  <div className="sm:col-span-7 rounded-xl border border-[#D4C0A5] bg-[#FBF9F5] p-4 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#958273]">
                        <Smartphone className="w-3.5 h-3.5" />
                        Customer Phone View
                      </div>
                      <p className="font-semibold text-sm text-[#34251E] mt-1">
                        {flow.phoneTitle}
                      </p>
                      <ul className="mt-2 space-y-1.5 text-xs text-[#49352A]">
                        {flow.phoneLines.map((line) => (
                          <li
                            key={line}
                            className="bg-white border border-[#E8DCC8] rounded px-2.5 py-1.5"
                          >
                            {line}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div
                      className={`mt-3 text-center py-1.5 rounded-md text-xs font-semibold ${flow.pillColor}`}
                    >
                      {flow.phoneCta}
                    </div>
                  </div>
                </div>

                {/* Live Google Sheet Preview */}
                <div className="rounded-xl border border-[#1F7A4D]/30 overflow-hidden bg-white">
                  <div className="px-3.5 py-2 bg-[#1F7A4D] text-white flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 font-medium">
                      <FileSpreadsheet className="w-4 h-4" />
                      <span>Google Sheets · Tab: {flow.sheetTab}</span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-semibold">
                      {simulated[activeTab] ? '● New Row Synced!' : '● Live Sync Active'}
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-[11px] text-left">
                      <thead className="bg-[#EEF5F0] text-[#1F7A4D] font-semibold">
                        <tr>
                          {flow.headers.map((h) => (
                            <th key={h} className="px-3 py-2 whitespace-nowrap">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E8DCC8]">
                        {rowsToShow.map((row, idx) => (
                          <tr
                            key={`${row[0]}-${idx}`}
                            className={
                              simulated[activeTab] && idx === 0
                                ? 'bg-[#DCFCE7]/70 font-medium text-[#14532D]'
                                : 'text-[#302720]'
                            }
                          >
                            {row.map((cell, cIdx) => (
                              <td key={cIdx} className="px-3 py-2 whitespace-nowrap">
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3 Core Solutions Section */}
      <section id="solutions" className="max-w-6xl mx-auto px-6 py-16 sm:py-20 space-y-10">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs uppercase tracking-[0.2em] text-[#1F7A4D] font-semibold">
            Three Integrated Modules
          </p>
          <h2 className="font-editorial text-3xl sm:text-4xl text-[#34251E]">
            Everything you need to capture &amp; organize real-world customer data.
          </h2>
          <p className="text-sm sm:text-base text-[#49352A]/80">
            Built for hospitality and local businesses—every module connects directly to its own Google Sheet tab.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {/* Card 1: Smart Forms */}
          <div className="bg-white rounded-2xl border border-[#D4C0A5] p-6 shadow-xs flex flex-col justify-between hover:border-[#1F7A4D] transition-colors">
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-xl bg-[#EEF5F0] text-[#1F7A4D] flex items-center justify-center">
                <QrCode className="w-6 h-6" />
              </div>
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#1F7A4D]">
                  Module 01 · Feedback &amp; Check-In
                </span>
                <h3 className="font-editorial text-2xl text-[#34251E] mt-1">
                  Location-Tagged QR Forms
                </h3>
                <p className="text-sm text-[#49352A]/80 mt-2 leading-relaxed">
                  Build custom mobile forms with drag-and-drop fields. Print unique QR cards for every table, room, or branch so every row knows exactly where it came from.
                </p>
              </div>
              <ul className="space-y-2 text-xs text-[#302720] pt-2 border-t border-[#E8DCC8]">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#1F7A4D] shrink-0" />
                  Print-ready PNG &amp; SVG QR cards
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#1F7A4D] shrink-0" />
                  Idempotent Google Sheets outbox sync
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#1F7A4D] shrink-0" />
                  Spam protection &amp; duplicate guard
                </li>
              </ul>
            </div>
          </div>

          {/* Card 2: QR Payment */}
          <div className="bg-white rounded-2xl border border-[#D4C0A5] p-6 shadow-xs flex flex-col justify-between hover:border-[#D97706] transition-colors">
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-xl bg-[#FEF6E7] text-[#B45309] flex items-center justify-center">
                <IndianRupee className="w-6 h-6" />
              </div>
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#B45309]">
                  Module 02 · UPI + Customer Capture
                </span>
                <h3 className="font-editorial text-2xl text-[#34251E] mt-1">
                  UPI Entry Fee &amp; Data QR
                </h3>
                <p className="text-sm text-[#49352A]/80 mt-2 leading-relaxed">
                  Collect customer Name &amp; Mobile Number before launching their installed UPI app (GPay, PhonePe, Paytm) for your fixed entry fee—with zero gateway fees.
                </p>
              </div>
              <ul className="space-y-2 text-xs text-[#302720] pt-2 border-t border-[#E8DCC8]">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#B45309] shrink-0" />
                  Records customer info in Sheets on click
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#B45309] shrink-0" />
                  Unique Entry Reference ID per visitor
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#B45309] shrink-0" />
                  Zero Razorpay/Stripe transaction cuts
                </li>
              </ul>
            </div>
          </div>

          {/* Card 3: WhatsApp Leads */}
          <div className="bg-white rounded-2xl border border-[#D4C0A5] p-6 shadow-xs flex flex-col justify-between hover:border-[#16A34A] transition-colors">
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-xl bg-[#EAFBF0] text-[#15803D] flex items-center justify-center">
                <MessageSquare className="w-6 h-6" />
              </div>
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#15803D]">
                  Module 03 · WhatsApp Cloud API
                </span>
                <h3 className="font-editorial text-2xl text-[#34251E] mt-1">
                  Direct WhatsApp Lead QR
                </h3>
                <p className="text-sm text-[#49352A]/80 mt-2 leading-relaxed">
                  Scanning the QR opens WhatsApp directly with your pre-filled message. When the guest presses Send, Meta Cloud webhooks automatically log their details to Sheets.
                </p>
              </div>
              <ul className="space-y-2 text-xs text-[#302720] pt-2 border-t border-[#E8DCC8]">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
                  Zero website stop — opens WhatsApp directly
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
                  Captures profile name, phone &amp; message
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
                  Per-business encrypted Meta webhook setup
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works Visual Flow Strip */}
      <section id="how-it-works" className="bg-[#34251E] text-[#F7F3EC] py-16 px-6">
        <div className="max-w-6xl mx-auto space-y-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-[#D4C0A5]">
                End-to-End Architecture
              </p>
              <h2 className="font-editorial text-3xl sm:text-4xl text-white mt-1">
                From physical QR card to Google Sheets in 4 steps.
              </h2>
            </div>
            <Link to={user ? '/dashboard' : '/register'}>
              <Button variant="secondary" size="md">
                Start Building Now
                <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                step: '01',
                title: 'Configure & Print QR',
                desc: 'Create a form, UPI entry fee, or WhatsApp QR in minutes and download print-ready PNG/SVG cards.',
                color: 'bg-[#D97706]',
              },
              {
                step: '02',
                title: 'Guest Scans Anywhere',
                desc: 'No app install needed. Camera scan opens your branded mobile page or launches WhatsApp directly.',
                color: 'bg-[#1F7A4D]',
              },
              {
                step: '03',
                title: 'Saved & Deduplicated',
                desc: 'Backend validates, sanitizes, and stores every record safely in MongoDB with idempotency protection.',
                color: 'bg-[#2563EB]',
              },
              {
                step: '04',
                title: 'Live Google Sheet Sync',
                desc: 'Appends straight into your chosen Google Sheet tab in real time—with automatic background retries.',
                color: 'bg-[#16A34A]',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="bg-white/5 border border-white/15 rounded-xl p-5 space-y-3"
              >
                <span
                  className={`inline-block px-2.5 py-1 rounded text-xs font-bold text-white ${item.color}`}
                >
                  STEP {item.step}
                </span>
                <h3 className="font-editorial text-xl text-white">{item.title}</h3>
                <p className="text-xs text-[#E8DCC8]/85 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive Business Types & Problems Solved */}
      <section id="industries" className="max-w-6xl mx-auto px-6 py-16 sm:py-20 space-y-8">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs uppercase tracking-[0.2em] text-[#958273] font-semibold">
            Built For Every Customer-Facing Business
          </p>
          <h2 className="font-editorial text-3xl sm:text-4xl text-[#34251E]">
            See how QRFlow solves real daily problems in your industry.
          </h2>
        </div>

        {/* Industry Selector Pills */}
        <div className="flex flex-wrap gap-2.5">
          {(Object.keys(INDUSTRIES) as IndustryId[]).map((id) => {
            const item = INDUSTRIES[id];
            const Icon = item.icon;
            const isSelected = activeIndustry === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveIndustry(id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-medium transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[#34251E] text-white shadow-sm'
                    : 'bg-white text-[#49352A] border border-[#D4C0A5] hover:bg-[#EFE7DA]'
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.name}
              </button>
            );
          })}
        </div>

        {/* Dynamic Industry Details Card */}
        <div
          className={`rounded-2xl border ${industry.borderSoft} bg-white p-6 sm:p-8 shadow-xs grid lg:grid-cols-12 gap-8 items-start`}
        >
          <div className="lg:col-span-5 space-y-4">
            <div
              className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold ${industry.bgSoft} ${industry.color}`}
            >
              <Layers className="w-3.5 h-3.5" />
              {industry.name}
            </div>
            <h3 className="font-editorial text-2xl sm:text-3xl text-[#34251E] leading-snug">
              {industry.headline}
            </h3>

            <div className="pt-2">
              <p className="text-xs uppercase tracking-wider font-semibold text-[#958273] mb-2">
                Columns Synced to Your Google Sheet
              </p>
              <div className="flex flex-wrap gap-2">
                {industry.sheetColumns.map((col) => (
                  <span
                    key={col}
                    className="px-2.5 py-1 rounded bg-[#F7F3EC] border border-[#D4C0A5] text-xs font-medium text-[#34251E]"
                  >
                    {col}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 grid sm:grid-cols-2 gap-5">
            <div className="rounded-xl bg-[#FDF2F2] border border-[#B94A48]/25 p-5 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#B94A48]">
                Problems Without QRFlow
              </p>
              <ul className="space-y-2.5 text-sm text-[#49352A]">
                {industry.problems.map((p) => (
                  <li key={p} className="flex gap-2">
                    <span className="text-[#B94A48] font-bold">✕</span>
                    <span>{p}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl bg-[#EEF5F0] border border-[#1F7A4D]/25 p-5 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#1F7A4D]">
                How QRFlow Solves It
              </p>
              <ul className="space-y-2.5 text-sm text-[#302720]">
                {industry.solutions.map((s) => (
                  <li key={s} className="flex gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#1F7A4D] shrink-0 mt-0.5" />
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Multi-Tenant SaaS Security + FAQ */}
      <section id="faq" className="border-t border-[#D4C0A5] bg-white py-16 px-6">
        <div className="max-w-5xl mx-auto grid lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5 space-y-4">
            <div className="w-11 h-11 rounded-xl bg-[#E8DCC8] text-[#34251E] flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h2 className="font-editorial text-3xl text-[#34251E]">
              Built as a secure multi-tenant SaaS.
            </h2>
            <p className="text-sm text-[#49352A]/85 leading-relaxed">
              Every hotel, restaurant, or business gets an isolated workspace with encrypted Google OAuth tokens, per-business Meta WhatsApp Cloud credentials, role-based staff access, and full audit logs.
            </p>
          </div>

          <div className="lg:col-span-7 space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="border border-[#D4C0A5] rounded-xl overflow-hidden bg-[#FBF9F5]"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 font-semibold text-sm text-[#34251E] cursor-pointer"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 text-sm text-[#49352A]/85 leading-relaxed border-t border-[#E8DCC8] pt-3 bg-white">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Bottom CTA Banner */}
      <section className="bg-gradient-to-r from-[#34251E] via-[#49352A] to-[#1F7A4D] text-white py-14 px-6">
        <div className="max-w-4xl mx-auto text-center space-y-5">
          <h2 className="font-editorial text-3xl sm:text-4xl">
            Ready to turn every QR scan into organized Google Sheets data?
          </h2>
          <p className="text-sm sm:text-base text-[#E8DCC8] max-w-2xl mx-auto">
            Create your workspace, connect your Google Sheet in one click, and print your first QR code today.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link to={user ? '/dashboard' : '/register'}>
              <Button size="lg" variant="secondary">
                {user ? 'Open Dashboard' : 'Create Property Account'}
                <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
            <Link to="/login">
              <Button
                size="lg"
                variant="outline"
                className="border-white/40 text-white hover:bg-white/10"
              >
                Sign In
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#D4C0A5] bg-white py-6 px-6 text-xs text-[#958273]">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <span>
            &copy; {new Date().getFullYear()} QRFlow — Smart QR Forms, UPI Data Capture &amp; WhatsApp Leads
          </span>
          <div className="flex items-center gap-5">
            <Link to="/privacy" className="hover:text-[#34251E] hover:underline">
              Privacy Policy
            </Link>
            <Link to="/terms" className="hover:text-[#34251E] hover:underline">
              Terms of Service
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

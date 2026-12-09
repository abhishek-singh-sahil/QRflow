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
  Plus,
  Minus,
  Zap,
  Play,
  RotateCcw,
  Smartphone,
  Clock,
  Lock,
  Phone,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

type FlowTab = 'forms' | 'payments' | 'whatsapp';
type IndustryId = 'restaurant' | 'hotel' | 'club' | 'clinic' | 'retail';

const FLOW_TABS: Record<
  FlowTab,
  {
    id: FlowTab;
    label: string;
    shortLabel: string;
    tagline: string;
    pillClass: string;
    badgeClass: string;
    phoneHeader: string;
    phoneBg: string;
    phoneSubtitle: string;
    phoneFields: Array<{ label: string; value: string }>;
    phoneCta: string;
    sheetTab: string;
    headers: string[];
    baseRows: string[][];
    newRow: string[];
    steps: string[];
  }
> = {
  forms: {
    id: 'forms',
    label: 'QR Smart Forms',
    shortLabel: 'Forms',
    tagline: 'Location-tagged guest feedback & check-ins',
    pillClass: 'bg-[#4F46E5] text-white shadow-sm',
    badgeClass: 'bg-[#EEF2FF] text-[#4338CA]',
    phoneHeader: 'Table 04 · Feedback',
    phoneBg: 'from-[#4F46E5] to-[#6366F1]',
    phoneSubtitle: 'Tell us how your experience was today',
    phoneFields: [
      { label: 'Guest Name', value: 'Priya Mehta' },
      { label: 'Rating', value: '★★★★★ (5 / 5)' },
      { label: 'Notes', value: 'Amazing service & pasta!' },
    ],
    phoneCta: 'Submit Feedback',
    sheetTab: 'Submissions',
    headers: ['Location', 'Guest Name', 'Rating', 'Comments'],
    baseRows: [
      ['Table 02', 'Ananya R.', '5 / 5', 'Great ambience!'],
      ['Room 305', 'Vikram S.', '4 / 5', 'Fast check-in'],
    ],
    newRow: ['Table 04', 'Priya Mehta', '5 / 5', 'Amazing service & pasta!'],
    steps: [
      'Print unique QR cards per table, room, or branch',
      'Guest scans & fills mobile form (no app needed)',
      'Row appends to Google Sheets with exact location tag',
    ],
  },
  payments: {
    id: 'payments',
    label: 'UPI Entry Fee QR',
    shortLabel: 'UPI Pay',
    tagline: 'Capture customer data first, then open GPay/PhonePe',
    pillClass: 'bg-[#D97706] text-white shadow-sm',
    badgeClass: 'bg-[#FEF3C7] text-[#B45309]',
    phoneHeader: 'Entry Pass · ₹150',
    phoneBg: 'from-[#D97706] to-[#F59E0B]',
    phoneSubtitle: 'Enter your details to pay via any UPI app',
    phoneFields: [
      { label: 'Customer Name', value: 'Rohan Kapoor' },
      { label: 'Mobile Number', value: '+91 98765 43210' },
      { label: 'Fixed Fee', value: '₹150 (0% Gateway Fee)' },
    ],
    phoneCta: 'Pay Now via UPI',
    sheetTab: 'Entry Payments',
    headers: ['Customer Name', 'Mobile', 'Amount', 'Reference ID'],
    baseRows: [
      ['Neha Verma', '9811223344', '₹150', 'ENT-2026-8F1A'],
      ['Arjun Mehta', '9822334455', '₹150', 'ENT-2026-9C2D'],
    ],
    newRow: ['Rohan Kapoor', '9876543210', '₹150', 'ENT-2026-4E7B'],
    steps: [
      'Visitor scans gate QR and enters Name & Mobile',
      'Customer data logs to Google Sheets immediately',
      'Launches GPay, PhonePe, or Paytm with pre-filled ₹150',
    ],
  },
  whatsapp: {
    id: 'whatsapp',
    label: 'WhatsApp Lead QR',
    shortLabel: 'WhatsApp',
    tagline: 'Direct WhatsApp open + automatic webhook capture',
    pillClass: 'bg-[#16A34A] text-white shadow-sm',
    badgeClass: 'bg-[#DCFCE7] text-[#15803D]',
    phoneHeader: 'WhatsApp Direct Chat',
    phoneBg: 'from-[#16A34A] to-[#22C55E]',
    phoneSubtitle: 'Opens WhatsApp directly with message pre-filled',
    phoneFields: [
      { label: 'Business No.', value: '+91 98765 43210' },
      { label: 'Pre-filled Text', value: '"Hello, I visited your business..."' },
      { label: 'Capture Mode', value: 'Meta Cloud Webhook → Sheet' },
    ],
    phoneCta: 'Send in WhatsApp',
    sheetTab: 'WhatsApp Leads',
    headers: ['Customer Name', 'WhatsApp No.', 'Message', 'Source'],
    baseRows: [
      ['Karan M.', '+919900112233', 'Hello, I visited...', 'WhatsApp QR'],
      ['Sanya K.', '+919811009988', 'Need VIP booking', 'WhatsApp QR'],
    ],
    newRow: ['Abhishek S.', '+919117261314', 'Hello, I visited...', 'WhatsApp QR'],
    steps: [
      'Guest scans QR → WhatsApp opens directly (zero extra clicks)',
      'Webhook logs Name & Phone to Google Sheets (once per day, anti-spam guarded)',
      'Desktop speaks Welcome + prints 80mm coupon & sends timed follow-ups',
    ],
  },
};

const INDUSTRIES: Record<
  IndustryId,
  {
    id: IndustryId;
    name: string;
    icon: React.ComponentType<{ className?: string }>;
    headline: string;
    problem: string;
    solution: string;
    outcome: string;
    sheetCols: string[];
  }
> = {
  restaurant: {
    id: 'restaurant',
    name: 'Restaurants & Cafés',
    icon: Utensils,
    headline: 'Know which table gave feedback & build your own repeat-customer WhatsApp list.',
    problem: 'Paper feedback slips get lost, delivery apps hide customer phone numbers, and staff waste hours typing into Excel.',
    solution: 'Table-tagged QR feedback forms + WhatsApp Lead QR on bills + UPI entry QR for weekend live events.',
    outcome: 'Every table rating & guest contact syncs automatically into separate Google Sheet tabs in under 1 second.',
    sheetCols: ['Location (Table 04)', 'Guest Name', 'Mobile / WhatsApp', 'Rating / Message'],
  },
  hotel: {
    id: 'hotel',
    name: 'Hotels & Resorts',
    icon: Hotel,
    headline: 'Digitize room requests, check-in feedback, spa entry & WhatsApp concierge leads.',
    problem: 'Guests won’t download a hotel app, pool/spa day-pass logs stay on paper, and concierge WhatsApp leads get lost.',
    solution: 'Room-tagged QR cards, fixed-fee UPI entry QR for amenities, and Cloud API WhatsApp lead capture.',
    outcome: 'Front desk & management see live room requests, visitor contacts, and leads in real time.',
    sheetCols: ['Room / Suite', 'Guest Name', 'Contact Number', 'Request / Lead'],
  },
  club: {
    id: 'club',
    name: 'Clubs, Lounges & Events',
    icon: Music,
    headline: 'Capture every entry-gate visitor’s name & phone before they pay cover charges via UPI.',
    problem: 'Static UPI QR codes collect money with zero customer names or phone numbers, and payment gateways charge 2% fees.',
    solution: 'Guests enter Name + Mobile, get a unique Entry Reference ID logged to Sheets, and pay via GPay/PhonePe/Paytm.',
    outcome: '100% verified visitor phone database in Google Sheets + ₹0 gateway commissions.',
    sheetCols: ['Customer Name', 'Mobile Number', 'Entry Amount', 'Entry Reference ID'],
  },
  clinic: {
    id: 'clinic',
    name: 'Clinics, Salons & Wellness',
    icon: Stethoscope,
    headline: 'Replace reception clipboards with instant mobile intake forms & WhatsApp booking leads.',
    problem: 'Clients wait at the desk filling paper forms and staff manually re-type phone numbers for follow-ups.',
    solution: 'Reception QR intake forms, consultation fee UPI QR, and 1-scan WhatsApp appointment QR.',
    outcome: 'Clean digital client records in Google Sheets from the moment a visitor walks in.',
    sheetCols: ['Client Name', 'Phone / WhatsApp', 'Service / Note', 'Timestamp'],
  },
  retail: {
    id: 'retail',
    name: 'Retail & Co-working',
    icon: Store,
    headline: 'Convert showroom walk-ins and day-pass visitors into a live Google Sheets CRM.',
    problem: 'Walk-in shoppers leave without sharing contact details, and multi-branch visitor logs stay scattered.',
    solution: 'Product standee WhatsApp QRs + Co-working day-pass UPI QR + multi-branch SaaS workspaces.',
    outcome: 'Every branch logs leads and visitor passes into its own organized Google Sheet.',
    sheetCols: ['Visitor Name', 'WhatsApp / Phone', 'Branch / Product', 'Lead Source'],
  },
};

const FAQS = [
  {
    q: 'Do my customers need to install an app?',
    a: 'No. Customers just scan the QR code with their phone camera. Smart Forms and UPI Entry pages open instantly in their browser, and WhatsApp Lead QRs open WhatsApp directly with your message pre-filled.',
  },
  {
    q: 'How fast does customer data appear in Google Sheets?',
    a: 'In real time (typically under 1 second). QRFlow saves every record safely in MongoDB first and appends it to your Google Sheet immediately, with automatic background retries if Google is busy.',
  },
  {
    q: 'Can each business use its own Google Sheet and WhatsApp Cloud API?',
    a: 'Yes! QRFlow is a multi-tenant SaaS platform. Every business connects its own Google account (OAuth 2.0) and enters its own Meta WhatsApp Cloud credentials encrypted inside its dashboard.',
  },
  {
    q: 'Are there any payment gateway charges on UPI Entry QR?',
    a: 'Zero commissions from QRFlow. We collect the customer’s Name and Mobile Number, log them to Google Sheets, and launch a direct upi://pay intent to your business UPI ID.',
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
  const rows = simulated[activeTab] ? [flow.newRow, ...flow.baseRows] : flow.baseRows;

  return (
    <div className="min-h-screen w-full bg-white text-[#1E1B4B] flex flex-col overflow-x-hidden">
      {/* FULL-WIDTH HERO + EMBEDDED NAVBAR (Royal Indigo + Lime Green CTA) */}
      <section className="w-full relative bg-gradient-to-br from-[#5B4DF0] via-[#4F46E5] to-[#3730A3] text-white overflow-hidden">
        {/* Decorative ambient glow */}
        <div className="absolute -top-32 -right-32 w-[480px] h-[480px] rounded-full bg-[#C3F53B]/15 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-32 -left-32 w-[420px] h-[420px] rounded-full bg-[#38BDF8]/15 blur-3xl pointer-events-none" />

        {/* Navbar */}
        <header className="relative z-20 w-full border-b border-white/15">
          <div className="max-w-7xl mx-auto px-6 sm:px-10 h-20 flex items-center justify-between gap-4">
            <Link to="/" className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#C3F53B] text-[#1E1B4B] flex items-center justify-center font-bold text-xl shadow-md">
                <QrCode className="w-6 h-6" />
              </div>
              <span className="font-bold text-xl tracking-tight text-white">QRFlow</span>
            </Link>

            <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-indigo-100">
              <a href="#how-it-works" className="hover:text-[#C3F53B] transition-colors">
                How It Works
              </a>
              <a href="#live-demo" className="hover:text-[#C3F53B] transition-colors">
                Live Demo
              </a>
              <a href="#industries" className="hover:text-[#C3F53B] transition-colors">
                Solutions
              </a>
              <a href="#faq" className="hover:text-[#C3F53B] transition-colors">
                FAQs
              </a>
            </nav>

            <div className="flex items-center gap-3">
              {user ? (
                <Link
                  to="/dashboard"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#C3F53B] text-[#1E1B4B] font-semibold text-sm hover:bg-[#d4ff59] transition-colors shadow-md"
                >
                  Open Dashboard
                  <ArrowRight className="w-4 h-4" />
                </Link>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="px-4 py-2 text-sm font-medium text-white/90 hover:text-white transition-colors"
                  >
                    Sign In
                  </Link>
                  <Link
                    to="/register"
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#C3F53B] text-[#1E1B4B] font-semibold text-sm hover:bg-[#d4ff59] transition-colors shadow-md"
                  >
                    Get Started
                  </Link>
                </>
              )}
            </div>
          </div>
        </header>

        {/* 3-Column Hero Content */}
        <div className="relative z-10 max-w-7xl mx-auto px-6 sm:px-10 py-14 lg:py-20 grid lg:grid-cols-12 gap-10 items-center">
          {/* Left Copy */}
          <div className="lg:col-span-4 space-y-6">
            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.1]">
              Turn Every QR Scan into{' '}
              <span className="text-[#C3F53B] inline-flex items-center gap-1.5">
                Live Data!
                <Sparkles className="w-7 h-7 text-[#C3F53B] inline" />
              </span>
            </h1>

            <p className="text-base sm:text-lg text-indigo-100/90 leading-relaxed">
              Capture guest feedback, WhatsApp check-ins, timed follow-ups, desktop voice welcome, 80mm thermal coupon printing, and external booking APIs in real time.
            </p>

            <div className="pt-2 flex items-center gap-3 text-xs uppercase tracking-[0.2em] text-indigo-200">
              <span className="w-8 h-[2px] bg-[#C3F53B]" />
              Scroll To Explore
            </div>
          </div>

          {/* Center Interactive Phone Mockup */}
          <div className="lg:col-span-4 flex justify-center">
            <div className="w-[290px] sm:w-[310px] rounded-[38px] bg-[#111827] p-3 shadow-[0_24px_60px_rgba(15,23,42,0.55)] border-[3px] border-white/20">
              {/* Notch */}
              <div className="w-24 h-5 bg-[#111827] rounded-b-2xl mx-auto mb-1 flex items-center justify-center">
                <div className="w-10 h-1 rounded-full bg-gray-700" />
              </div>

              {/* Screen */}
              <div className="bg-[#F8FAFC] text-[#0F172A] rounded-[26px] overflow-hidden">
                {/* Interactive Mode Switcher inside Phone */}
                <div className="p-2 bg-white border-b border-slate-200 flex gap-1">
                  {(Object.keys(FLOW_TABS) as FlowTab[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setActiveTab(key)}
                      className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                        activeTab === key
                          ? 'bg-[#4F46E5] text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {FLOW_TABS[key].shortLabel}
                    </button>
                  ))}
                </div>

                {/* Gradient Phone Banner */}
                <div className={`p-4 bg-gradient-to-r ${flow.phoneBg} text-white`}>
                  <p className="text-[10px] uppercase tracking-wider opacity-85 font-semibold">
                    Live Customer View
                  </p>
                  <p className="text-base font-bold mt-0.5">{flow.phoneHeader}</p>
                  <p className="text-[11px] opacity-90 mt-0.5">{flow.phoneSubtitle}</p>
                </div>

                {/* Fields */}
                <div className="p-3.5 space-y-2">
                  {flow.phoneFields.map((f) => (
                    <div
                      key={f.label}
                      className="bg-white border border-slate-200 rounded-lg px-3 py-2"
                    >
                      <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                        {f.label}
                      </p>
                      <p className="text-xs font-semibold text-slate-800 mt-0.5">{f.value}</p>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() =>
                      setSimulated((prev) => ({ ...prev, [activeTab]: !prev[activeTab] }))
                    }
                    className="w-full mt-2 py-2.5 rounded-xl bg-[#C3F53B] text-[#1E1B4B] font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-[#d4ff59] transition-colors cursor-pointer shadow-xs"
                  >
                    {simulated[activeTab] ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
                        Synced to Sheet! (Click to Reset)
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" />
                        {flow.phoneCta} (Try Demo)
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right KPIs & Launch CTA */}
          <div className="lg:col-span-4 space-y-6">
            <div className="grid grid-cols-2 gap-6 border-b border-white/20 pb-5">
              <div>
                <p className="text-xs text-indigo-200 font-medium">Real-Time Sync</p>
                <p className="text-3xl font-extrabold text-white mt-1">&lt; 1 sec</p>
              </div>
              <div>
                <p className="text-xs text-indigo-200 font-medium">Gateway Fees</p>
                <p className="text-3xl font-extrabold text-[#C3F53B] mt-1">₹0 / 0%</p>
              </div>
            </div>

            <p className="text-sm text-indigo-100/90 leading-relaxed">
              Manage QR Smart Forms, UPI Entry Data Collection, and Direct WhatsApp Lead QRs for multiple branches—all syncing into your own Google Sheets.
            </p>

            <div className="flex flex-wrap gap-3">
              <Link
                to={user ? '/dashboard' : '/register'}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#C3F53B] text-[#1E1B4B] font-bold text-sm hover:bg-[#d4ff59] transition-colors shadow-lg"
              >
                {user ? 'Open Workspace' : 'Start Free Workspace'}
                <ArrowRight className="w-4 h-4" />
              </Link>
              <a
                href="#live-demo"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white/10 border border-white/25 text-white font-semibold text-sm hover:bg-white/20 transition-colors"
              >
                Watch Sheet Sync
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* FULL-WIDTH INTEGRATIONS TRUST STRIP */}
      <section className="w-full bg-white border-b border-slate-200 py-8">
        <div className="max-w-7xl mx-auto px-6 sm:px-10 text-center space-y-5">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-slate-400">
            Powered By &amp; Integrated With
          </p>
          <div className="flex flex-wrap items-center justify-center gap-8 sm:gap-14 text-slate-500 font-bold text-base sm:text-lg">
            <span className="flex items-center gap-2 hover:text-[#1F7A4D] transition-colors">
              <FileSpreadsheet className="w-5 h-5 text-[#1F7A4D]" />
              Google Sheets
            </span>
            <span className="flex items-center gap-2 hover:text-[#16A34A] transition-colors">
              <MessageSquare className="w-5 h-5 text-[#16A34A]" />
              WhatsApp Cloud API
            </span>
            <span className="flex items-center gap-2 hover:text-[#D97706] transition-colors">
              <IndianRupee className="w-5 h-5 text-[#D97706]" />
              GPay · PhonePe · Paytm UPI
            </span>
            <span className="flex items-center gap-2 hover:text-[#4F46E5] transition-colors">
              <ShieldCheck className="w-5 h-5 text-[#4F46E5]" />
              Google OAuth 2.0
            </span>
          </div>
        </div>
      </section>

      {/* FULL-WIDTH PASTEL GRADIENT: HOW QRFLOW WORKS (3 Illustrated Cards) */}
      <section
        id="how-it-works"
        className="w-full bg-gradient-to-br from-[#EEF2FF] via-[#FDF4FF] to-[#ECFDF5] py-16 sm:py-24"
      >
        <div className="max-w-7xl mx-auto px-6 sm:px-10 space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#1E1B4B]">
              How QRFlow Works: 3 Simple Steps
            </h2>
            <p className="text-sm sm:text-base text-slate-600">
              Launch your contactless QR data collection in minutes—no coding, no app downloads for customers.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-7">
            {/* Step 1 */}
            <div className="bg-white rounded-2xl p-7 shadow-[0_10px_30px_rgba(79,70,229,0.08)] border border-indigo-100 text-center space-y-4 hover:-translate-y-1 transition-transform">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-[#EEF2FF] to-[#E0E7FF] flex items-center justify-center text-[#4F46E5]">
                <QrCode className="w-9 h-9" />
              </div>
              <h3 className="text-xl font-bold text-[#1E1B4B]">1. Create &amp; Print Your QR</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Set up a smart feedback form, a ₹150 UPI entry page, or a direct WhatsApp QR. Download print-ready PNG &amp; SVG cards for tables, rooms, or entry gates.
              </p>
            </div>

            {/* Step 2 */}
            <div className="bg-white rounded-2xl p-7 shadow-[0_10px_30px_rgba(79,70,229,0.08)] border border-amber-100 text-center space-y-4 hover:-translate-y-1 transition-transform">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-[#FEF3C7] to-[#FDE68A] flex items-center justify-center text-[#B45309]">
                <Smartphone className="w-9 h-9" />
              </div>
              <h3 className="text-xl font-bold text-[#1E1B4B]">2. Guest Scans in 1 Tap</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Customers scan using their phone camera. Forms &amp; UPI pages open in mobile browser, while WhatsApp QRs launch WhatsApp directly with your message pre-filled.
              </p>
            </div>

            {/* Step 3 */}
            <div className="bg-white rounded-2xl p-7 shadow-[0_10px_30px_rgba(79,70,229,0.08)] border border-emerald-100 text-center space-y-4 hover:-translate-y-1 transition-transform">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-[#DCFCE7] to-[#BBF7D0] flex items-center justify-center text-[#15803D]">
                <FileSpreadsheet className="w-9 h-9" />
              </div>
              <h3 className="text-xl font-bold text-[#1E1B4B]">3. Auto-Logged to Sheets</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Every form submission, UPI visitor record, and WhatsApp Cloud API message appends straight into your Google Sheet in real time with zero duplicates.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* FULL-WIDTH WHITE INTERACTIVE LIVE DEMO SECTION */}
      <section id="live-demo" className="w-full bg-white py-16 sm:py-24">
        <div className="max-w-7xl mx-auto px-6 sm:px-10 grid lg:grid-cols-12 gap-12 items-center">
          {/* Left Interactive Controls */}
          <div className="lg:col-span-5 space-y-6">
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${flow.badgeClass}`}>
              <Zap className="w-3.5 h-3.5" />
              Interactive Live Flow
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#1E1B4B] leading-tight">
              Watch how all 3 modules sync into Google Sheets.
            </h2>
            <p className="text-sm sm:text-base text-slate-600">
              Pick a module below and click <strong>Simulate Customer Scan</strong> to test the exact data flow.
            </p>

            {/* Module Tabs */}
            <div className="flex flex-wrap gap-2">
              {(Object.keys(FLOW_TABS) as FlowTab[]).map((key) => {
                const item = FLOW_TABS[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveTab(key)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      activeTab === key
                        ? item.pillClass
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            <ul className="space-y-3 pt-2">
              {flow.steps.map((step, i) => (
                <li key={step} className="flex items-start gap-3 text-sm text-slate-700">
                  <span className="w-6 h-6 rounded-full bg-[#4F46E5] text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {i + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() =>
                  setSimulated((prev) => ({ ...prev, [activeTab]: !prev[activeTab] }))
                }
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#4F46E5] text-white font-semibold text-sm hover:bg-[#4338CA] transition-colors cursor-pointer shadow-md"
              >
                {simulated[activeTab] ? (
                  <>
                    <RotateCcw className="w-4 h-4" />
                    Reset Demo Row
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    Simulate Customer Scan
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Right Live Google Sheet Window */}
          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-slate-200 shadow-[0_16px_45px_rgba(15,23,42,0.08)] overflow-hidden bg-white">
              <div className="bg-[#16A34A] px-5 py-3.5 text-white flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 font-semibold text-sm">
                  <FileSpreadsheet className="w-5 h-5" />
                  <span>Google Sheets — Tab: {flow.sheetTab}</span>
                </div>
                <span className="px-3 py-1 rounded-full bg-white/20 text-xs font-semibold">
                  {simulated[activeTab] ? '● New Row Appended!' : '● Connected & Syncing'}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#F0FDF4] text-[#15803D] border-b border-emerald-100 text-xs uppercase font-bold">
                    <tr>
                      <th className="px-4 py-3 w-10 text-center">#</th>
                      {flow.headers.map((h) => (
                        <th key={h} className="px-4 py-3 whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((row, rIdx) => {
                      const isNew = simulated[activeTab] && rIdx === 0;
                      return (
                        <tr
                          key={`${row[0]}-${rIdx}`}
                          className={
                            isNew
                              ? 'bg-[#DCFCE7] text-[#14532D] font-semibold'
                              : 'hover:bg-slate-50 text-slate-700'
                          }
                        >
                          <td className="px-4 py-3 text-center text-xs text-slate-400">
                            {rIdx + 2}
                          </td>
                          {row.map((cell, cIdx) => (
                            <td key={cIdx} className="px-4 py-3 whitespace-nowrap">
                              {cell}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
                <span>Idempotent deduplication prevents duplicate rows</span>
                <span className="font-semibold text-[#16A34A]">Real-Time Outbox Sync</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FULL-WIDTH RECEPTION AUTOMATION & DESKTOP COMPANION SHOWCASE */}
      <section className="w-full bg-white py-16 sm:py-20 border-t border-slate-200">
        <div className="max-w-7xl mx-auto px-6 sm:px-10 space-y-10">
          <div className="max-w-3xl space-y-2">
            <p className="text-xs uppercase tracking-[0.18em] text-[#4F46E5] font-bold">
              Built for Hotels, Motels &amp; Hospitality Reception
            </p>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#1E1B4B]">
              Hands-Free Reception Automation Suite
            </h2>
            <p className="text-sm sm:text-base text-slate-600">
              From the moment a guest scans your QR code on arrival, QRFlow handles check-in logging, desktop voice announcements, 80mm thermal coupon slips, and timed WhatsApp follow-ups automatically.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="p-5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#4F46E5]">01 · Voice Welcome</p>
              <h3 className="font-bold text-[#1E1B4B] text-base">Instant Reception TTS</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Your Windows Reception Companion App speaks &ldquo;Welcome to Motel Divine, [Guest Name]&rdquo; the second their WhatsApp message arrives.
              </p>
            </div>
            <div className="p-5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#16A34A]">02 · Thermal Coupons</p>
              <h3 className="font-bold text-[#1E1B4B] text-base">Silent 80mm ESC/POS Print</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Configure day-wise Monday–Sunday offers and print delay. Same-day duplicate scans prompt reception before reprinting to stop paper waste.
              </p>
            </div>
            <div className="p-5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#4F46E5]">03 · Timed Follow-Ups</p>
              <h3 className="font-bold text-[#1E1B4B] text-base">Sequential WhatsApp Replies</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Schedule automatic WhatsApp follow-up messages after X minutes or hours with personalized coupon codes and landing-page QR links.
              </p>
            </div>
            <div className="p-5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#16A34A]">04 · External APIs</p>
              <h3 className="font-bold text-[#1E1B4B] text-base">eSavenue &amp; Printable Reports</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Sync third-party booking APIs separately from Google Sheets, print clean reports, and message guests on WhatsApp in one click.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* FULL-WIDTH MINT GREEN: WHY QRFLOW & INDUSTRY SOLUTIONS */}
      <section
        id="industries"
        className="w-full bg-gradient-to-br from-[#DCFCE7] via-[#E6F9EC] to-[#ECFDF5] py-16 sm:py-24 border-y border-emerald-200/70"
      >
        <div className="max-w-7xl mx-auto px-6 sm:px-10 space-y-10">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-2xl space-y-2">
              <h2 className="text-3xl sm:text-4xl font-extrabold text-[#14532D]">
                Which Business Problems Does QRFlow Solve?
              </h2>
              <p className="text-sm sm:text-base text-[#166534]">
                Select your industry below to see exact pain points solved and Google Sheet columns captured.
              </p>
            </div>
            <Link
              to={user ? '/dashboard' : '/register'}
              className="px-5 py-2.5 rounded-xl bg-[#4F46E5] text-white font-semibold text-sm hover:bg-[#4338CA] transition-colors shadow-sm"
            >
              Get Started Free
            </Link>
          </div>

          {/* Interactive Industry Pills */}
          <div className="flex flex-wrap gap-2.5">
            {(Object.keys(INDUSTRIES) as IndustryId[]).map((id) => {
              const item = INDUSTRIES[id];
              const Icon = item.icon;
              const selected = activeIndustry === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveIndustry(id)}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-semibold transition-all cursor-pointer ${
                    selected
                      ? 'bg-[#14532D] text-white shadow-md'
                      : 'bg-white text-[#14532D] border border-emerald-200 hover:bg-emerald-50'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.name}
                </button>
              );
            })}
          </div>

          {/* 4 Benefit / Solution Cards */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="bg-white rounded-2xl p-6 shadow-xs border border-emerald-100 space-y-3">
              <div className="w-11 h-11 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center font-bold">
                ✕
              </div>
              <h3 className="font-bold text-base text-[#1E1B4B]">Problem Solved</h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {industry.problem}
              </p>
            </div>

            <div className="bg-white rounded-2xl p-6 shadow-xs border border-emerald-100 space-y-3">
              <div className="w-11 h-11 rounded-xl bg-indigo-100 text-[#4F46E5] flex items-center justify-center">
                <QrCode className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-base text-[#1E1B4B]">QRFlow Solution</h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {industry.solution}
              </p>
            </div>

            <div className="bg-white rounded-2xl p-6 shadow-xs border border-emerald-100 space-y-3">
              <div className="w-11 h-11 rounded-xl bg-emerald-100 text-[#15803D] flex items-center justify-center">
                <Clock className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-base text-[#1E1B4B]">Real-Time Outcome</h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {industry.outcome}
              </p>
            </div>

            <div className="bg-white rounded-2xl p-6 shadow-xs border border-emerald-100 space-y-3">
              <div className="w-11 h-11 rounded-xl bg-amber-100 text-[#B45309] flex items-center justify-center">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-base text-[#1E1B4B]">Sheet Columns</h3>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {industry.sheetCols.map((col) => (
                  <span
                    key={col}
                    className="px-2 py-1 rounded bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-[#14532D]"
                  >
                    {col}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FULL-WIDTH INDIGO: REAL BUSINESS WORKFLOWS */}
      <section className="w-full bg-gradient-to-br from-[#4F46E5] via-[#4338CA] to-[#312E81] text-white py-16 sm:py-24">
        <div className="max-w-7xl mx-auto px-6 sm:px-10 space-y-10">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <h2 className="text-3xl sm:text-4xl font-extrabold">
              Built for Multi-Property SaaS Teams
            </h2>
            <p className="text-sm sm:text-base text-indigo-200">
              Every restaurant, hotel, club, or clinic runs in its own isolated workspace with encrypted Google &amp; WhatsApp connections.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            <div className="bg-white/10 backdrop-blur border border-white/15 rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-[#C3F53B] text-[#1E1B4B] flex items-center justify-center font-bold">
                  <Utensils className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-bold text-white">Table &amp; Room Forms</p>
                  <p className="text-xs text-indigo-200">Restaurants &amp; Hotels</p>
                </div>
              </div>
              <p className="text-sm text-indigo-100/90 leading-relaxed">
                “One reusable form generates separate QR codes per table and room—so every guest comment lands in Google Sheets tagged with its exact location.”
              </p>
            </div>

            <div className="bg-white/10 backdrop-blur border border-white/15 rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-[#FBBF24] text-[#1E1B4B] flex items-center justify-center font-bold">
                  <IndianRupee className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-bold text-white">Gate Entry UPI + Data</p>
                  <p className="text-xs text-indigo-200">Clubs, Lounges &amp; Events</p>
                </div>
              </div>
              <p className="text-sm text-indigo-100/90 leading-relaxed">
                “Visitors enter their Name &amp; Mobile, log into our Google Sheet with a unique Reference ID, and pay directly via GPay or PhonePe with zero gateway fees.”
              </p>
            </div>

            <div className="bg-white/10 backdrop-blur border border-white/15 rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-[#4ADE80] text-[#1E1B4B] flex items-center justify-center font-bold">
                  <MessageSquare className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-bold text-white">Direct WhatsApp Leads</p>
                  <p className="text-xs text-indigo-200">Clinics, Retail &amp; Hospitality</p>
                </div>
              </div>
              <p className="text-sm text-indigo-100/90 leading-relaxed">
                “Guests scan the standee QR and WhatsApp opens directly with a pre-filled message. As soon as they tap Send, their lead saves to our Sheet.”
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* FULL-WIDTH SPLIT FAQ SECTION */}
      <section id="faq" className="w-full bg-white py-16 sm:py-24">
        <div className="max-w-7xl mx-auto px-6 sm:px-10 grid lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-5 space-y-5">
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#1E1B4B]">
              Have Questions?
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              We’ve got answers on how QRFlow connects your physical QR touchpoints to Google Sheets, UPI apps, and Meta WhatsApp Cloud API.
            </p>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#4F46E5]">
              <Lock className="w-4 h-4" />
              AES-256-GCM Encrypted Credentials &amp; Multi-Tenant Isolation
            </div>
            <Link
              to={user ? '/dashboard' : '/register'}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#4F46E5] text-white font-semibold text-sm hover:bg-[#4338CA] transition-colors shadow-md"
            >
              {user ? 'Go to Dashboard' : 'Create Free Account'}
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="lg:col-span-7 space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50/70"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 font-semibold text-sm text-[#1E1B4B] cursor-pointer hover:bg-slate-100/70 transition-colors"
                  >
                    <span>{item.q}</span>
                    {isOpen ? (
                      <Minus className="w-4 h-4 text-[#4F46E5] shrink-0" />
                    ) : (
                      <Plus className="w-4 h-4 text-slate-500 shrink-0" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 pt-2 text-sm text-slate-600 leading-relaxed bg-white border-t border-slate-200">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* FULL-WIDTH OWNER CONTACT & ACCESS APPROVAL BANNER */}
      <section className="w-full bg-gradient-to-r from-[#1E1B4B] via-[#312E81] to-[#1E1B4B] py-14 sm:py-16 border-t border-white/10">
        <div className="max-w-5xl mx-auto px-6 sm:px-10 text-center space-y-5">
          <p className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/10 text-indigo-100 text-xs font-semibold uppercase tracking-[0.16em]">
            Direct Owner Support &amp; Plan Pricing
          </p>
          <h2 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight">
            Abhishek Singh Sahil
          </h2>
          <p className="text-3xl sm:text-5xl font-extrabold text-emerald-300 tracking-wide tabular-nums">
            <a href="tel:+916204635073" className="hover:underline">
              +91 6204635073
            </a>
          </p>
          <p className="text-sm sm:text-base text-indigo-100/90 max-w-2xl mx-auto">
            Contact directly for SaaS pricing, plan costs, onboarding help, and instant permission grants for Forms &amp; QR, QR Payments, and WhatsApp QR.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <a
              href="tel:+916204635073"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-white text-[#1E1B4B] font-bold text-sm hover:bg-indigo-50 transition-colors shadow-lg"
            >
              <Phone className="w-4 h-4" />
              Call +91 6204635073
            </a>
            <a
              href="https://wa.me/916204635073"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-500 text-white font-bold text-sm hover:bg-emerald-600 transition-colors shadow-lg"
            >
              <MessageSquare className="w-4 h-4" />
              WhatsApp for Pricing &amp; Access
            </a>
          </div>
        </div>
      </section>

      {/* FULL-WIDTH DEEP INDIGO FOOTER */}
      <footer className="w-full bg-[#312E81] text-indigo-100 py-12">
        <div className="max-w-7xl mx-auto px-6 sm:px-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-8 pb-8 border-b border-white/15">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#C3F53B] text-[#1E1B4B] flex items-center justify-center font-bold">
                <QrCode className="w-5 h-5" />
              </div>
              <span className="font-bold text-lg text-white">QRFlow</span>
            </div>
            <p className="text-xs text-indigo-200 leading-relaxed">
              Multi-tenant QR Forms, UPI Entry Data Collection &amp; Direct WhatsApp Lead Capture synced live to Google Sheets.
            </p>
          </div>

          <div className="space-y-2 text-xs">
            <p className="font-bold text-white uppercase tracking-wider mb-3">Quick Links</p>
            <a href="#how-it-works" className="block hover:text-[#C3F53B]">
              How It Works
            </a>
            <a href="#live-demo" className="block hover:text-[#C3F53B]">
              Interactive Demo
            </a>
            <a href="#industries" className="block hover:text-[#C3F53B]">
              Industries
            </a>
            <a href="#faq" className="block hover:text-[#C3F53B]">
              FAQs
            </a>
          </div>

          <div className="space-y-2 text-xs">
            <p className="font-bold text-white uppercase tracking-wider mb-3">Legal</p>
            <Link to="/privacy" className="block hover:text-[#C3F53B]">
              Privacy Policy
            </Link>
            <Link to="/terms" className="block hover:text-[#C3F53B]">
              Terms of Service
            </Link>
          </div>

          <div className="space-y-3 text-xs">
            <p className="font-bold text-white uppercase tracking-wider">Get Started</p>
            <p className="text-indigo-200">
              Launch your property workspace and start syncing Google Sheets today.
            </p>
            <Link
              to={user ? '/dashboard' : '/register'}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#C3F53B] text-[#1E1B4B] font-bold hover:bg-[#d4ff59]"
            >
              {user ? 'Open Dashboard' : 'Create Free Workspace'}
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-6 sm:px-10 pt-6 flex flex-wrap items-center justify-between gap-4 text-xs text-indigo-300">
          <span>&copy; {new Date().getFullYear()} QRFlow. All rights reserved.</span>
          <span>Real-Time Google Sheets &amp; WhatsApp Cloud SaaS</span>
        </div>
      </footer>
    </div>
  );
}

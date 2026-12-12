import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BellRing,
  CalendarCheck2,
  CheckCircle2,
  FileSpreadsheet,
  Hotel,
  Menu,
  MessageSquare,
  Phone,
  Play,
  Printer,
  QrCode,
  ShieldCheck,
  Sparkles,
  UtensilsCrossed,
  Volume2,
  X,
  Pause,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

interface HeroSlide {
  num: string;
  eyebrow: string;
  titleTop: string;
  titleBottom: string;
  cardTitleTop: string;
  cardTitleBottom: string;
  subtitle: string;
  image: string;
}

const HERO_SLIDES: HeroSlide[] = [
  {
    num: '01',
    eyebrow: 'RECEPTION & WHATSAPP',
    titleTop: 'HOTMAG',
    titleBottom: 'RECEPTION',
    cardTitleTop: 'WHATSAPP',
    cardTitleBottom: 'CHECK-IN',
    subtitle:
      'Guests scan your reception QR, receive an instant WhatsApp greeting with offer coupon, hear a neural voice welcome, and get an 80mm printed slip automatically.',
    image:
      'https://images.unsplash.com/photo-1618773928121-c32242e63f39?auto=format&fit=crop&w=1800&q=80',
  },
  {
    num: '02',
    eyebrow: 'IN-ROOM GUEST QR',
    titleTop: 'SMART',
    titleBottom: 'ROOMS',
    cardTitleTop: 'ROOM QR',
    cardTitleBottom: 'ASSISTANT',
    subtitle:
      'Every room QR stays locked until check-in. Guests verify with the last 4 digits of their phone and send tap or voice requests straight to reception speakers.',
    image:
      'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1800&q=80',
  },
  {
    num: '03',
    eyebrow: 'RESAVENUE & FOOD',
    titleTop: 'UNIFIED',
    titleBottom: 'COMMAND',
    cardTitleTop: 'BOOKING',
    cardTitleBottom: 'AUTOMATION',
    subtitle:
      'Real-time ResAvenue bookings, automatic Google Sheets sync, online food orders, and live reception alerts unified in one clean hospitality command center.',
    image:
      'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1800&q=80',
  },
];

interface SimScenario {
  id: string;
  step: string;
  label: string;
  guestActionTitle: string;
  guestActionLines: string[];
  pipelineNodes: string[];
  speakerText: string;
  slipTitle: string;
  slipLines: string[];
  sheetRow: string;
}

const SIM_SCENARIOS: SimScenario[] = [
  {
    id: 'whatsapp',
    step: '01',
    label: 'WhatsApp Check-In',
    guestActionTitle: 'Guest Scans Reception QR',
    guestActionLines: [
      'Guest sends "Hi" on WhatsApp (+91 98765 43210)',
      'Auto-Greeting + Hotel Photo delivered in 1.2s',
      'Timed Catalogue Follow-up scheduled (+5 min)',
    ],
    pipelineNodes: ['DotPe / Meta Webhook', 'HotMag Cloud', 'Socket.io Live', 'Google Sheet Row'],
    speakerText: '"Welcome to Motel Divine International, Aarav Sharma."',
    slipTitle: 'MOTEL DIVINE · WELCOME SLIP',
    slipLines: ['Guest: Aarav Sharma', 'Coupon: DIVINE-SAT-4821', 'Offer: 15% OFF Dinner & Bar'],
    sheetRow: 'Synced to Sheet: Aarav Sharma | 9876543210 | DIVINE-SAT-4821',
  },
  {
    id: 'resavenue',
    step: '02',
    label: 'ResAvenue Booking',
    guestActionTitle: 'Booking Arrives from ResAvenue',
    guestActionLines: [
      'OTA_HotelResNotifRQ received in real time',
      'Reception assigns Room 204 & clicks Check-In',
      'Room 204 QR unlocks until Checkout Date',
    ],
    pipelineNodes: ['ResAvenue Push', 'HotMag Booking Log', 'Google Sheet Sync', 'Room 204 QR Armed'],
    speakerText: 'Room 204 unlocked for Aarav Sharma (PIN: last 4 digits 3210)',
    slipTitle: 'BOOKING CONFIRMATION SHEET',
    slipLines: ['Ref: RA-90412 · Deluxe Room', 'Assigned: Room 204', 'Amount: ₹3,499 · Confirmed'],
    sheetRow: 'Synced to ResAvenue Sheet: RA-90412 | Room 204 | Checked-In',
  },
  {
    id: 'room-query',
    step: '03',
    label: 'Room QR Request',
    guestActionTitle: 'Guest Scans Room 204 QR',
    guestActionLines: [
      'Enters last 4 digits (3210) -> Verified!',
      'Taps Room Service or speaks into mic:',
      '"Please send two bottles of chilled water."',
    ],
    pipelineNodes: ['Room 204 Portal', 'HotMag API', 'Socket.io Alert', 'Speaker 2 Output'],
    speakerText: '"Attention reception. Room 204, Room Service. Send two bottles of water."',
    slipTitle: 'LIVE ROOM QUERY ALERT',
    slipLines: ['Room: 204 · Category: Room Service', 'Request: 2 bottles chilled water', 'Status: NEW · Repeat button ready'],
    sheetRow: 'Logged in Room Query Dashboard with live blinking badge',
  },
  {
    id: 'food',
    step: '04',
    label: 'Online Food Order',
    guestActionTitle: 'Online Order Synced',
    guestActionLines: [
      'Zomato / Swiggy order #ZMT-8821 arrives',
      'Logged instantly in Online Food Order tab',
      'One-click KOT / Bill print at reception',
    ],
    pipelineNodes: ['Order Aggregator', 'HotMag Food Log', 'Dashboard Alert', 'Printer Ready'],
    speakerText: 'New Zomato order #ZMT-8821 logged on Reception Dashboard.',
    slipTitle: 'ONLINE FOOD ORDER · ZOMATO',
    slipLines: ['Order #ZMT-8821 · Rahul Verma', '2x Paneer Tikka, 3x Butter Naan', 'Total: ₹640 · Ready to Print'],
    sheetRow: 'Saved in Online Food Order Log with instant print view',
  },
];

export default function LandingPage() {
  const { user } = useAuth();
  const [activeSlide, setActiveSlide] = useState(0);
  const [mobileMenu, setMobileMenu] = useState(false);

  // Interactive Glassmorphism Simulation State
  const [simIndex, setSimIndex] = useState(0);
  const [simPlaying, setSimPlaying] = useState(true);
  const [simPulseStep, setSimPulseStep] = useState(0);

  // Hero auto-advance every 6.5s
  useEffect(() => {
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 6500);
    return () => clearInterval(timer);
  }, []);

  // Simulation pipeline pulse & scenario advance
  useEffect(() => {
    if (!simPlaying) return;
    const pulseTimer = setInterval(() => {
      setSimPulseStep((prev) => {
        if (prev >= 3) {
          setSimIndex((s) => (s + 1) % SIM_SCENARIOS.length);
          return 0;
        }
        return prev + 1;
      });
    }, 1500);
    return () => clearInterval(pulseTimer);
  }, [simPlaying]);

  const slide = HERO_SLIDES[activeSlide];
  const sim = SIM_SCENARIOS[simIndex];

  const prevSlide = () =>
    setActiveSlide((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length);
  const nextSlide = () => setActiveSlide((prev) => (prev + 1) % HERO_SLIDES.length);

  return (
    <div className="min-h-screen bg-[#120F0D] text-white selection:bg-[#1B7B47] selection:text-white">
      {/* ==================== HERO SECTION (VIDEO-INSPIRED) ==================== */}
      <section className="relative min-h-[94vh] flex flex-col justify-between overflow-hidden">
        {/* Background Crossfade Images */}
        {HERO_SLIDES.map((s, idx) => (
          <div
            key={s.num}
            className={`absolute inset-0 transition-all duration-1000 ease-out ${
              idx === activeSlide ? 'opacity-100 scale-105' : 'opacity-0 scale-100 pointer-events-none'
            }`}
          >
            <img
              src={s.image}
              alt={s.eyebrow}
              className="w-full h-full object-cover"
              loading={idx === 0 ? 'eager' : 'lazy'}
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#0E0B09]/90 via-[#0E0B09]/60 to-[#0E0B09]/45" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0E0B09] via-transparent to-[#0E0B09]/70" />
          </div>
        ))}

        {/* Top Minimal Header */}
        <header className="relative z-20 max-w-7xl w-full mx-auto px-4 sm:px-8 h-20 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3 group">
            <div className="w-9 h-9 rounded-lg border border-white/30 bg-white/10 backdrop-blur-md flex items-center justify-center font-editorial font-bold text-lg text-white group-hover:bg-white group-hover:text-[#120F0D] transition-colors">
              H
            </div>
            <span className="font-editorial text-xl tracking-[0.18em] font-semibold uppercase">
              HotMag
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-8 text-xs tracking-[0.2em] uppercase text-white/80">
            <a href="#flow" className="hover:text-white transition-colors">
              System Flow
            </a>
            <a href="#simulation" className="hover:text-white transition-colors">
              Live Simulation
            </a>
            <a href="#industries" className="hover:text-white transition-colors">
              Industries
            </a>
            <a href="#contact" className="hover:text-white transition-colors">
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-3">
            {user ? (
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white text-[#120F0D] text-xs font-semibold tracking-wider uppercase hover:bg-[#E8DCC8] transition-colors"
              >
                Dashboard
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="hidden sm:inline-block px-3 py-2 text-xs tracking-[0.15em] uppercase text-white/85 hover:text-white"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-white/35 bg-white/10 backdrop-blur-md text-xs font-semibold tracking-wider uppercase hover:bg-white hover:text-[#120F0D] transition-all"
                >
                  Get Started
                </Link>
              </>
            )}
            <button
              type="button"
              onClick={() => setMobileMenu((v) => !v)}
              className="md:hidden p-2 rounded-lg border border-white/20 bg-white/10 backdrop-blur-md"
              aria-label="Toggle menu"
            >
              {mobileMenu ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Mobile Nav Drawer */}
        {mobileMenu && (
          <div className="relative z-20 md:hidden mx-4 rounded-2xl border border-white/20 bg-black/75 backdrop-blur-xl p-4 space-y-3 text-xs tracking-widest uppercase">
            <a href="#flow" onClick={() => setMobileMenu(false)} className="block py-1.5">
              System Flow
            </a>
            <a href="#simulation" onClick={() => setMobileMenu(false)} className="block py-1.5">
              Live Simulation
            </a>
            <a href="#industries" onClick={() => setMobileMenu(false)} className="block py-1.5">
              Industries
            </a>
            <a href="#contact" onClick={() => setMobileMenu(false)} className="block py-1.5">
              Contact
            </a>
            {!user && (
              <Link to="/login" onClick={() => setMobileMenu(false)} className="block py-1.5 text-[#86EFAC]">
                Sign In
              </Link>
            )}
          </div>
        )}

        {/* Hero Main Content */}
        <div className="relative z-10 max-w-7xl w-full mx-auto px-4 sm:px-8 pb-8 sm:pb-12 pt-10">
          {/* Slide Indicator & Arrows Row */}
          <div className="flex items-center gap-4 mb-6 sm:mb-8">
            <span className="font-editorial text-2xl sm:text-3xl tracking-widest text-white/90">
              {slide.num}
              <span className="text-white/40 text-lg sm:text-xl">/03</span>
            </span>
            <div className="flex-1 h-px bg-white/25" />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={prevSlide}
                aria-label="Previous slide"
                className="w-9 h-9 rounded-full border border-white/35 bg-white/5 backdrop-blur-md flex items-center justify-center hover:bg-white hover:text-[#120F0D] transition-all cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={nextSlide}
                aria-label="Next slide"
                className="w-9 h-9 rounded-full border border-white/35 bg-white/5 backdrop-blur-md flex items-center justify-center hover:bg-white hover:text-[#120F0D] transition-all cursor-pointer"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid lg:grid-cols-12 gap-8 items-end">
            {/* Left Editorial Title */}
            <div className="lg:col-span-6 space-y-5">
              <div className="flex items-center gap-3 text-xs tracking-[0.25em] uppercase text-[#E8DCC8]">
                <span className="w-8 h-px bg-[#E8DCC8]" />
                <span>{slide.eyebrow}</span>
              </div>

              <h1 className="font-editorial text-5xl sm:text-6xl lg:text-7xl font-normal tracking-tight leading-[0.95] uppercase">
                <span className="block">{slide.titleTop}</span>
                <span className="block text-white/90">{slide.titleBottom}</span>
              </h1>

              <p className="text-sm sm:text-base text-white/75 max-w-md leading-relaxed">
                {slide.subtitle}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  to={user ? '/dashboard' : '/register'}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-white text-[#120F0D] text-xs font-bold tracking-widest uppercase hover:bg-[#E8DCC8] transition-colors"
                >
                  {user ? 'Open Dashboard' : 'Start Free Account'}
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <a
                  href="#simulation"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-full border border-white/30 bg-white/10 backdrop-blur-md text-xs font-semibold tracking-widest uppercase hover:bg-white/20 transition-colors"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Watch Simulation
                </a>
              </div>
            </div>

            {/* Right 3 Vertical Architectural Preview Cards (matching video) */}
            <div className="lg:col-span-6 grid grid-cols-3 gap-2.5 sm:gap-4">
              {HERO_SLIDES.map((item, idx) => {
                const isActive = idx === activeSlide;
                return (
                  <button
                    key={item.num}
                    type="button"
                    onClick={() => setActiveSlide(idx)}
                    className={`group relative h-44 sm:h-64 rounded-xl overflow-hidden text-left transition-all duration-500 cursor-pointer border ${
                      isActive
                        ? 'border-white shadow-2xl -translate-y-1.5'
                        : 'border-white/20 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={item.image}
                      alt={item.cardTitleTop}
                      className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
                    />
                    <div
                      className={`absolute inset-0 transition-colors ${
                        isActive
                          ? 'bg-gradient-to-t from-black/85 via-black/35 to-black/25'
                          : 'bg-black/55 group-hover:bg-black/40'
                      }`}
                    />
                    <div className="absolute inset-0 p-3 sm:p-4 flex flex-col justify-between">
                      <span className="text-[11px] sm:text-xs tracking-widest text-white/75 font-medium">
                        {item.num}
                      </span>
                      <div>
                        <div className="w-4 h-px bg-white/50 mb-2" />
                        <p className="font-editorial text-xs sm:text-base tracking-wide uppercase leading-tight">
                          {item.cardTitleTop}
                          <br />
                          {item.cardTitleBottom}
                        </p>
                        {isActive && (
                          <span className="mt-2 hidden sm:inline-flex items-center gap-1 text-[10px] tracking-[0.2em] uppercase text-[#E8DCC8]">
                            DISCOVER <ArrowRight className="w-3 h-3" />
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ==================== SYSTEM FLOW EXPLANATION ==================== */}
      <section id="flow" className="relative py-20 sm:py-24 bg-[#F7F3EC] text-[#302720]">
        <div className="max-w-7xl mx-auto px-4 sm:px-8">
          <div className="max-w-2xl mb-12">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E8DCC8] text-xs font-semibold text-[#34251E] mb-3">
              <Sparkles className="w-3.5 h-3.5 text-[#1B7B47]" />
              Complete Hospitality Automation
            </div>
            <h2 className="font-editorial text-3xl sm:text-5xl font-bold text-[#34251E]">
              How HotMag Works End-to-End
            </h2>
            <p className="text-sm sm:text-base text-[#6A5243] mt-3 leading-relaxed">
              Every touchpoint—from the moment a guest walks into reception to room service and
              online food orders—runs automatically in real time.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                step: '01',
                icon: MessageSquare,
                title: 'WhatsApp Reception QR',
                desc: 'Guest scans reception QR and sends "Hi". HotMag sends your custom greeting + image, schedules timed follow-up offers, logs to Google Sheets, announces their name on speakers, and prints an 80mm coupon slip.',
                tag: 'DotPe / Meta + Desktop .exe',
              },
              {
                step: '02',
                icon: CalendarCheck2,
                title: 'ResAvenue Booking Sync',
                desc: 'Every new booking from ResAvenue arrives instantly in your Booking Log & Google Sheet. Assign a room at check-in to unlock that room’s QR code until checkout.',
                tag: 'Real-Time XML Relay',
              },
              {
                step: '03',
                icon: BellRing,
                title: 'Room QR Guest Assistant',
                desc: 'Locked against misuse after checkout. Verified guests tap Room Service, Housekeeping, Maintenance, or speak into their mic—played live on reception Speaker 2.',
                tag: '4-Digit Phone Verification',
              },
              {
                step: '04',
                icon: UtensilsCrossed,
                title: 'Online Food Order Log',
                desc: 'Zomato, Swiggy, and direct online orders are captured in one clean dashboard with guest details, order items, and instant one-click printing.',
                tag: 'Centralized Order Feed',
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.step}
                  className="group rounded-2xl border border-[#D9CBB8] bg-white/80 backdrop-blur-md p-6 hover:-translate-y-1 hover:shadow-xl transition-all duration-300 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-5">
                      <div className="w-11 h-11 rounded-xl bg-[#34251E] text-[#E8DCC8] flex items-center justify-center group-hover:bg-[#1B7B47] group-hover:text-white transition-colors">
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="font-editorial text-2xl font-bold text-[#CBBBA6]">
                        {card.step}
                      </span>
                    </div>
                    <h3 className="font-editorial text-xl font-bold text-[#34251E] mb-2">
                      {card.title}
                    </h3>
                    <p className="text-sm text-[#6A5243] leading-relaxed">{card.desc}</p>
                  </div>
                  <div className="mt-5 pt-3 border-t border-[#EFE7DB] text-[11px] font-semibold uppercase tracking-wider text-[#1B7B47]">
                    {card.tag}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ==================== INTERACTIVE GLASSMORPHISM SIMULATION ==================== */}
      <section
        id="simulation"
        className="relative py-20 sm:py-24 overflow-hidden bg-gradient-to-br from-[#14100E] via-[#1B2B22] to-[#120F0D] text-white"
      >
        {/* Ambient Glowing Orbs for Glassmorphism */}
        <div className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-[#1B7B47]/30 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 right-0 w-[28rem] h-[28rem] rounded-full bg-[#C89D66]/20 blur-3xl" />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <span className="text-xs uppercase tracking-[0.25em] text-[#86EFAC] font-semibold">
                Interactive Live Simulation
              </span>
              <h2 className="font-editorial text-3xl sm:text-5xl font-bold mt-2">
                Watch the Entire Flow in Action
              </h2>
              <p className="text-sm sm:text-base text-white/75 mt-2 max-w-2xl">
                Click any scenario below or let Auto-Play walk you through how a guest scan turns
                into voice greetings, thermal slips, room verification, and Google Sheet records.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSimPlaying((p) => !p)}
              className="self-start md:self-auto inline-flex items-center gap-2 px-4 py-2 rounded-full border border-white/25 bg-white/10 backdrop-blur-md text-xs font-semibold uppercase tracking-wider hover:bg-white/20 transition-colors cursor-pointer"
            >
              {simPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {simPlaying ? 'Pause Auto-Play' : 'Resume Auto-Play'}
            </button>
          </div>

          {/* Scenario Selector Pills */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-8">
            {SIM_SCENARIOS.map((item, idx) => {
              const active = idx === simIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSimIndex(idx);
                    setSimPulseStep(0);
                  }}
                  className={`rounded-2xl p-4 text-left transition-all cursor-pointer border backdrop-blur-xl ${
                    active
                      ? 'bg-white/20 border-white/50 shadow-lg scale-[1.01]'
                      : 'bg-white/5 border-white/15 hover:bg-white/10 text-white/75'
                  }`}
                >
                  <div className="text-[11px] font-semibold uppercase tracking-widest text-[#86EFAC]">
                    Flow {item.step}
                  </div>
                  <div className="font-semibold text-sm sm:text-base mt-1 text-white">
                    {item.label}
                  </div>
                </button>
              );
            })}
          </div>

          {/* 3-Column Glassmorphism Simulation Stage */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left: Guest Mobile / Trigger */}
            <div className="lg:col-span-4 rounded-3xl border border-white/20 bg-white/10 backdrop-blur-xl p-6 shadow-2xl flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="inline-flex items-center gap-1.5 text-xs uppercase tracking-wider text-[#E8DCC8] font-semibold">
                    <QrCode className="w-4 h-4" />
                    Step 1 · Guest Trigger
                  </span>
                  <span className="w-2.5 h-2.5 rounded-full bg-[#4ADE80] animate-ping" />
                </div>
                <h3 className="font-editorial text-2xl font-bold text-white mb-4">
                  {sim.guestActionTitle}
                </h3>
                <div className="space-y-2.5">
                  {sim.guestActionLines.map((line, i) => (
                    <div
                      key={line}
                      className={`rounded-xl px-3.5 py-2.5 text-xs sm:text-sm border transition-all duration-500 ${
                        simPulseStep >= i
                          ? 'bg-white/15 border-white/35 text-white translate-x-0'
                          : 'bg-white/5 border-white/10 text-white/50'
                      }`}
                    >
                      {line}
                    </div>
                  ))}
                </div>
              </div>
              <div className="mt-5 pt-3 border-t border-white/15 text-xs text-white/65 flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-[#86EFAC] shrink-0" />
                <span>{sim.sheetRow}</span>
              </div>
            </div>

            {/* Center: Live Pipeline */}
            <div className="lg:col-span-3 rounded-3xl border border-white/20 bg-white/5 backdrop-blur-xl p-6 flex flex-col justify-center">
              <div className="text-xs uppercase tracking-widest text-white/60 text-center mb-4">
                Real-Time Pipeline
              </div>
              <div className="space-y-3">
                {sim.pipelineNodes.map((node, i) => {
                  const lit = simPulseStep >= i;
                  return (
                    <div
                      key={node}
                      className={`rounded-xl px-4 py-3 border text-xs sm:text-sm font-medium flex items-center justify-between transition-all duration-500 ${
                        lit
                          ? 'bg-[#1B7B47]/40 border-[#86EFAC]/60 text-white shadow-md'
                          : 'bg-white/5 border-white/10 text-white/50'
                      }`}
                    >
                      <span>{node}</span>
                      <CheckCircle2
                        className={`w-4 h-4 transition-opacity ${
                          lit ? 'text-[#86EFAC] opacity-100' : 'opacity-20'
                        }`}
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right: Reception Desktop + Thermal Slip Output */}
            <div className="lg:col-span-5 rounded-3xl border border-white/20 bg-white/10 backdrop-blur-xl p-6 shadow-2xl flex flex-col justify-between space-y-5">
              {/* Neural Voice Box */}
              <div className="rounded-2xl border border-white/20 bg-black/30 p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#86EFAC]">
                    <Volume2 className="w-4 h-4 animate-pulse" />
                    HotMag Reception Voice
                  </span>
                  <span className="text-[11px] text-white/60">Edge Neural TTS</span>
                </div>
                <p className="text-sm sm:text-base font-medium text-white italic">
                  {sim.speakerText}
                </p>
              </div>

              {/* Simulated 80mm Thermal Slip */}
              <div className="rounded-2xl bg-[#FFFDF9] text-[#1F1A17] p-4 shadow-xl border border-[#D4C0A5] font-mono text-xs space-y-2">
                <div className="flex items-center justify-between border-b border-dashed border-[#C5B39A] pb-2">
                  <span className="font-bold tracking-wider">{sim.slipTitle}</span>
                  <Printer className="w-4 h-4 text-[#1B7B47]" />
                </div>
                {sim.slipLines.map((l) => (
                  <div key={l} className="text-[#34251E]">
                    {l}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== INDUSTRIES & OWNER CONTACT ==================== */}
      <section id="industries" className="py-16 sm:py-20 bg-[#F7F3EC] text-[#302720]">
        <div className="max-w-7xl mx-auto px-4 sm:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <h2 className="font-editorial text-3xl sm:text-4xl font-bold text-[#34251E]">
                Built for Every Hospitality Business
              </h2>
              <p className="text-sm text-[#6A5243] mt-1">
                Modular access controlled by Owner Admin—enable only what your property needs.
              </p>
            </div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1B7B47]">
              <ShieldCheck className="w-4 h-4" />
              Role &amp; Module-Based SaaS Platform
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
            {[
              'Hotels & Motels',
              'Resorts & Villas',
              'Restaurants & Dining',
              'Bars & Lounges',
              'Cafes & Bakeries',
              'Banquet Halls',
              'Guest Houses',
              'Service Apartments',
            ].map((biz) => (
              <div
                key={biz}
                className="rounded-2xl border border-[#D9CBB8] bg-white px-4 py-4 flex items-center gap-3 text-sm font-semibold text-[#34251E]"
              >
                <Hotel className="w-4 h-4 text-[#1B7B47] shrink-0" />
                <span>{biz}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ==================== CONTACT CTA & FOOTER ==================== */}
      <section id="contact" className="py-16 bg-[#34251E] text-[#F7F3EC]">
        <div className="max-w-5xl mx-auto px-4 sm:px-8 text-center space-y-6">
          <h2 className="font-editorial text-3xl sm:text-5xl font-bold">
            Ready to Automate Your Reception?
          </h2>
          <p className="text-sm sm:text-base text-[#E8DCC8] max-w-2xl mx-auto">
            Create your free HotMag account, request the modules you need, or call directly for
            instant setup and pricing.
          </p>
          <div className="inline-flex flex-col sm:flex-row items-center gap-3 bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl px-6 py-4">
            <div className="text-left">
              <div className="text-xs uppercase tracking-widest text-[#E8DCC8]">
                Direct Owner Support
              </div>
              <div className="text-lg sm:text-2xl font-bold text-white">
                Abhishek Singh Sahil · +91 6204635073
              </div>
            </div>
            <a
              href="tel:+916204635073"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1B7B47] text-white text-sm font-semibold hover:bg-[#156339] transition-colors"
            >
              <Phone className="w-4 h-4" />
              Call Now
            </a>
          </div>
          <div className="pt-4 flex flex-wrap items-center justify-center gap-4 text-xs text-[#D4C0A5]">
            <Link to="/privacy" className="hover:text-white">
              Privacy Policy
            </Link>
            <span>·</span>
            <Link to="/terms" className="hover:text-white">
              Terms of Service
            </Link>
            <span>·</span>
            <span>HotMag Hotel Management System</span>
          </div>
        </div>
      </section>
    </div>
  );
}

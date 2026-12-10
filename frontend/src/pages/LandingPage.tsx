import React from 'react';
import { Link } from 'react-router-dom';
import {
  Hotel,
  MessageSquare,
  BellRing,
  Printer,
  CalendarCheck2,
  UtensilsCrossed,
  FileSpreadsheet,
  ArrowRight,
  Phone,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

export default function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-[#F7F3EC] text-[#302720]">
      {/* Navbar */}
      <header className="border-b border-[#D4C0A5]/70 bg-[#F7F3EC]/90 backdrop-blur sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 bg-[#34251E] text-[#E8DCC8] rounded-lg flex items-center justify-center font-editorial font-bold text-lg">
              H
            </div>
            <div>
              <span className="font-editorial font-bold text-xl tracking-tight text-[#34251E]">
                HotMag
              </span>
              <span className="hidden sm:inline-block ml-2 text-xs text-[#958273] font-medium">
                Hotel Management System
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-3">
            {user ? (
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#34251E] text-white text-sm font-medium hover:bg-[#49352A] transition-colors"
              >
                Open Dashboard
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-4 py-2 text-sm font-medium text-[#34251E] hover:text-[#6A5243]"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#34251E] text-white text-sm font-medium hover:bg-[#49352A] transition-colors"
                >
                  Get Started
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-14 pb-16 grid lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-7 space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E8DCC8]/70 border border-[#D4C0A5] text-xs font-semibold text-[#34251E]">
            <Sparkles className="w-3.5 h-3.5 text-[#47785B]" />
            Built for Hotels, Motels, Resorts &amp; Restaurants
          </div>

          <h1 className="font-editorial text-4xl sm:text-5xl lg:text-6xl font-bold text-[#34251E] leading-[1.1]">
            Smart Reception, Room QR &amp; Hotel Operations in One Place.
          </h1>

          <p className="text-base sm:text-lg text-[#6A5243] max-w-2xl leading-relaxed">
            <strong>HotMag</strong> automates your entire guest journey—from WhatsApp reception check-in
            with live voice greeting &amp; thermal coupon printing, to in-room QR guest requests,
            ResAvenue bookings, and online food order logs.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              to={user ? '/dashboard' : '/register'}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#34251E] text-white font-semibold text-sm hover:bg-[#49352A] transition-colors shadow-sm"
            >
              {user ? 'Go to Dashboard' : 'Start Free Account'}
              <ArrowRight className="w-4 h-4" />
            </Link>
            <a
              href="tel:+916204635073"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white border border-[#D4C0A5] text-[#34251E] font-semibold text-sm hover:bg-[#FFFDF9] transition-colors"
            >
              <Phone className="w-4 h-4 text-[#1B7B47]" />
              +91 6204635073 · Abhishek Singh Sahil
            </a>
          </div>
        </div>

        {/* Visual Overview Card */}
        <div className="lg:col-span-5">
          <div className="bg-[#34251E] text-white rounded-3xl p-6 border border-[#49352A] shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#49352A] pb-3">
              <div className="flex items-center gap-2">
                <Hotel className="w-5 h-5 text-[#E8DCC8]" />
                <span className="font-semibold text-sm">HotMag Live Suite</span>
              </div>
              <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#47785B] text-white font-semibold">
                Real-Time
              </span>
            </div>

            <div className="space-y-3 text-sm">
              {[
                {
                  icon: MessageSquare,
                  title: 'Reception WhatsApp QR',
                  desc: 'Guest scans & sends Hi -> Name/Phone logged -> Voice greet + 80mm slip printed.',
                },
                {
                  icon: BellRing,
                  title: 'Room QR Guest Assistant',
                  desc: 'Guest taps Room Service / Housekeeping or speaks -> Live announcement at reception.',
                },
                {
                  icon: CalendarCheck2,
                  title: 'ResAvenue Booking Log',
                  desc: 'All bookings in one dashboard with clean A4 sheet printing & WhatsApp alerts.',
                },
                {
                  icon: UtensilsCrossed,
                  title: 'Online Food Order Log',
                  desc: 'Centralized order tracking from aggregator mid-manager with instant print.',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="flex items-start gap-3 p-3 rounded-xl bg-[#49352A]/60 border border-[#6A5243]/40"
                  >
                    <Icon className="w-4 h-4 text-[#E8DCC8] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-white text-xs">{item.title}</p>
                      <p className="text-xs text-[#D4C0A5] mt-0.5">{item.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Core Modules */}
      <section className="bg-white border-y border-[#E8DCC8] py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <h2 className="font-editorial text-3xl font-bold text-[#34251E]">
              Everything Your Front Desk &amp; Rooms Need
            </h2>
            <p className="text-sm text-[#6A5243]">
              Simple, fast, and built for real hospitality staff.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              {
                icon: Printer,
                title: 'HotMag Reception Desktop App',
                points: [
                  'Dual speaker selection (Welcome vs Room Query)',
                  '5-second announcement queue (never overlaps)',
                  'Silent 80mm thermal slip printing + PDF test mode',
                ],
              },
              {
                icon: BellRing,
                title: 'Room QR Assistant',
                points: [
                  'Clean mobile screen per Room Number',
                  '1-tap Room Service, Housekeeping & Maintenance',
                  'Tap-and-speak voice request to reception',
                ],
              },
              {
                icon: FileSpreadsheet,
                title: 'Google Sheets & Logs',
                points: [
                  'Auto-sync guest names & phones to Google Sheets',
                  'ResAvenue booking sheet printing (A4)',
                  'Daily day-wise offers & payment QR on slip',
                ],
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.title}
                  className="p-6 rounded-2xl bg-[#F7F3EC]/60 border border-[#D4C0A5] space-y-3"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#34251E] text-[#E8DCC8] flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-editorial text-lg font-bold text-[#34251E]">{card.title}</h3>
                  <ul className="space-y-2 text-sm text-[#6A5243]">
                    {card.points.map((pt) => (
                      <li key={pt} className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#47785B] shrink-0 mt-0.5" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-wrap items-center justify-between gap-4 text-xs text-[#958273]">
        <p>© {new Date().getFullYear()} HotMag Hotel Management System. All rights reserved.</p>
        <div className="flex items-center gap-4">
          <Link to="/privacy" className="hover:text-[#34251E]">
            Privacy Policy
          </Link>
          <Link to="/terms" className="hover:text-[#34251E]">
            Terms of Service
          </Link>
        </div>
      </footer>
    </div>
  );
}

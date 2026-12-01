import React from 'react';
import { Link } from 'react-router-dom';
import { QrCode, FileSpreadsheet, ShieldCheck, ArrowRight } from 'lucide-react';
import { Button } from '../components/ui';
import { useAuth } from '../hooks/useAuth';

export default function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-[#F7F3EC] text-[#302720] flex flex-col">
      <header className="border-b border-[#D4C0A5] bg-white">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-[#34251E] text-[#E8DCC8] rounded flex items-center justify-center font-editorial font-bold">
              Q
            </div>
            <span className="font-semibold text-lg text-[#34251E]">QRFlow</span>
          </div>
          <div className="flex items-center gap-3">
            {user ? (
              <Link to="/dashboard">
                <Button>Open Dashboard</Button>
              </Link>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="ghost">Sign In</Button>
                </Link>
                <Link to="/register">
                  <Button>Get Started</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto px-6 py-16 sm:py-24 grid lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-7 space-y-6">
          <p className="text-xs uppercase tracking-[0.2em] text-[#958273] font-medium">
            Built for Restaurants, Hotels, Cafés &amp; Resorts
          </p>
          <h1 className="font-editorial text-4xl sm:text-5xl text-[#34251E] leading-[1.15]">
            Turn every table and room QR scan into structured Google Sheets insights.
          </h1>
          <p className="text-base sm:text-lg text-[#49352A]/85 max-w-xl leading-relaxed">
            Create tailored hospitality forms, generate location-tagged print QR cards, and archive every guest submission reliably into MongoDB and Google Sheets.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link to={user ? '/dashboard' : '/register'}>
              <Button size="lg">
                {user ? 'Go to Workspace' : 'Create Property Workspace'}
                <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
            <Link to="/login">
              <Button variant="outline" size="lg">
                Sign In
              </Button>
            </Link>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white border border-[#D4C0A5] rounded-lg p-5 flex gap-4">
            <div className="w-10 h-10 rounded bg-[#E8DCC8] text-[#34251E] flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-[#34251E]">Table &amp; Room QR Cards</h3>
              <p className="text-sm text-[#958273] mt-1">
                One reusable feedback form with unique QR codes per table, suite, or branch.
              </p>
            </div>
          </div>
          <div className="bg-white border border-[#D4C0A5] rounded-lg p-5 flex gap-4">
            <div className="w-10 h-10 rounded bg-[#E8DCC8] text-[#34251E] flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-[#34251E]">Durable Google Sheets Sync</h3>
              <p className="text-sm text-[#958273] mt-1">
                Outbox-backed synchronization appends rows idempotently with automatic retries.
              </p>
            </div>
          </div>
          <div className="bg-white border border-[#D4C0A5] rounded-lg p-5 flex gap-4">
            <div className="w-10 h-10 rounded bg-[#E8DCC8] text-[#34251E] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-[#34251E]">Hospitality-Grade Security</h3>
              <p className="text-sm text-[#958273] mt-1">
                Isolated tenant records, encrypted OAuth tokens, and strict input sanitization.
              </p>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-[#D4C0A5] bg-white py-6 px-6 text-xs text-[#958273]">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <span>&copy; {new Date().getFullYear()} QRFlow — Smart QR Form &amp; Google Sheets Platform</span>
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

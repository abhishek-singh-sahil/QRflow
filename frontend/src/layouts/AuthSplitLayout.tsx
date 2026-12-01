import React from 'react';
import { Link } from 'react-router-dom';

export function AuthSplitLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#F7F3EC]">
      {/* Left Hospitality Editorial Panel */}
      <div className="hidden lg:flex lg:col-span-5 bg-[#34251E] text-[#F7F3EC] p-12 flex-col justify-between border-r border-[#49352A]">
        <div>
          <Link to="/" className="inline-flex items-center gap-3">
            <div className="w-9 h-9 bg-[#E8DCC8] text-[#34251E] flex items-center justify-center font-editorial font-bold text-lg rounded">
              Q
            </div>
            <span className="text-xl font-semibold tracking-tight text-[#FFFFFF]">
              QRFlow
            </span>
          </Link>
        </div>

        <div className="max-w-md space-y-6">
          <p className="text-xs uppercase tracking-[0.2em] text-[#D4C0A5] font-medium">
            Hospitality Operations &amp; Guest Feedback
          </p>
          <h1 className="font-editorial text-4xl leading-tight text-[#FFFFFF]">
            Every table, room, and guest touchpoint — directly into your ledger.
          </h1>
          <p className="text-[#E8DCC8]/85 text-base leading-relaxed">
            Design refined mobile forms, print location-aware QR cards, and synchronize every guest response automatically to Google Sheets.
          </p>
        </div>

        <div className="border-t border-[#49352A] pt-6 grid grid-cols-3 gap-4 text-xs text-[#D4C0A5]">
          <div>
            <p className="text-[#FFFFFF] font-medium mb-1">Zero App Required</p>
            <p className="text-[#E8DCC8]/70">Instant mobile web forms</p>
          </div>
          <div>
            <p className="text-[#FFFFFF] font-medium mb-1">Outbox Sync</p>
            <p className="text-[#E8DCC8]/70">Zero lost guest entries</p>
          </div>
          <div>
            <p className="text-[#FFFFFF] font-medium mb-1">Table &amp; Room QR</p>
            <p className="text-[#E8DCC8]/70">Location-tagged insights</p>
          </div>
        </div>
      </div>

      {/* Right Auth Form Panel */}
      <div className="lg:col-span-7 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md">
          <div className="lg:hidden mb-8 flex items-center gap-2.5">
            <div className="w-8 h-8 bg-[#49352A] text-[#FFFFFF] flex items-center justify-center font-editorial font-bold rounded">
              Q
            </div>
            <span className="text-lg font-semibold text-[#34251E]">QRFlow</span>
          </div>

          <div className="bg-white border border-[#D4C0A5] rounded-lg p-7 sm:p-9 shadow-[0_1px_4px_rgba(52,37,30,0.05)]">
            <div className="mb-7">
              <h2 className="font-editorial text-2xl sm:text-3xl text-[#34251E] font-semibold">
                {title}
              </h2>
              <p className="mt-1.5 text-sm text-[#958273]">{subtitle}</p>
            </div>
            {children}
          </div>

          <div className="mt-6 flex items-center justify-center gap-4 text-xs text-[#958273]">
            <Link to="/privacy" className="hover:text-[#34251E] hover:underline">
              Privacy Policy
            </Link>
            <span>·</span>
            <Link to="/terms" className="hover:text-[#34251E] hover:underline">
              Terms of Service
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

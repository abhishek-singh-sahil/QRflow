import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

export default function TermsOfServicePage() {
  return (
    <div className="min-h-screen bg-[#F7F3EC] text-[#302720] flex flex-col">
      <header className="border-b border-[#D4C0A5] bg-white">
        <div className="max-w-4xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-[#34251E] text-[#E8DCC8] rounded flex items-center justify-center font-editorial font-bold">
              Q
            </div>
            <span className="font-semibold text-lg text-[#34251E]">QRFlow</span>
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#49352A] hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            Home
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-4xl mx-auto w-full px-6 py-12">
        <article className="bg-white border border-[#D4C0A5] rounded-lg p-7 sm:p-10 space-y-6 shadow-[0_1px_3px_rgba(52,37,30,0.05)]">
          <div className="border-b border-[#E8DCC8] pb-5">
            <p className="text-xs uppercase tracking-[0.18em] text-[#958273] font-medium">
              Service Agreement
            </p>
            <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#34251E] mt-1">
              Terms of Service
            </h1>
            <p className="text-xs text-[#958273] mt-2">
              Effective Date: December 1, 2026
            </p>
          </div>

          <section className="space-y-2 text-sm leading-relaxed text-[#302720]">
            <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
              1. Acceptance of Terms
            </h2>
            <p>
              By creating a QRFlow account or using the QRFlow platform, you agree to be bound by these Terms of Service and our{' '}
              <Link to="/privacy" className="text-[#49352A] underline font-medium">
                Privacy Policy
              </Link>
              . If you are using QRFlow on behalf of a business or hospitality property, you represent that you have authority to bind that organization.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[#302720]">
            <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
              2. Service Description
            </h2>
            <p>
              QRFlow enables businesses to create custom web forms, generate location-aware QR codes, collect mobile submissions from guests, manage records in a dashboard, and optionally synchronize submissions with connected Google Sheets spreadsheets.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[#302720]">
            <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
              3. Business Owner Responsibilities &amp; Acceptable Use
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                You are responsible for safeguarding your account credentials and managing staff access roles within your workspace.
              </li>
              <li>
                You must only collect guest information lawfully, provide clear privacy notices where required, and avoid using QRFlow to collect prohibited sensitive credentials (such as payment card PINs or government secret keys) or distribute malicious links.
              </li>
              <li>
                You may not attempt to bypass rate limits, exploit multi-tenant boundaries, or upload executable/malicious files.
              </li>
            </ul>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[#302720]">
            <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
              4. Third-Party Integrations (Google Sheets)
            </h2>
            <p>
              Google Sheets synchronization depends on your authorization via Google OAuth 2.0 and availability of Google APIs. While QRFlow stores every valid submission in its database and retries failed Google Sheets deliveries, uninterrupted availability of third-party APIs cannot be guaranteed.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[#302720]">
            <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
              5. Termination &amp; Contact
            </h2>
            <p>
              You may stop using QRFlow and disconnect your Google account at any time. For support or questions regarding these terms, contact{' '}
              <a href="mailto:abhishek2023gdsc@gmail.com" className="text-[#49352A] underline font-medium">
                abhishek2023gdsc@gmail.com
              </a>
              .
            </p>
          </section>
        </article>
      </main>

      <footer className="border-t border-[#D4C0A5] bg-white py-5 px-6 text-xs text-[#958273]">
        <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <span>&copy; {new Date().getFullYear()} QRFlow Hospitality Platform</span>
          <div className="flex items-center gap-4">
            <Link to="/privacy" className="hover:text-[#34251E] hover:underline">
              Privacy Policy
            </Link>
            <Link to="/terms" className="text-[#49352A] font-medium hover:underline">
              Terms of Service
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

export default function PrivacyPolicyPage() {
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
              Legal &amp; Data Protection
            </p>
            <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#34251E] mt-1">
              Privacy Policy
            </h1>
            <p className="text-xs text-[#958273] mt-2">
              Effective Date: December 1, 2026
            </p>
          </div>

          <section className="space-y-2 text-sm leading-relaxed text-[#302720]">
            <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
              1. Overview
            </h2>
            <p>
              QRFlow (&ldquo;we&rdquo;, &ldquo;our&rdquo;, or &ldquo;us&rdquo;) provides QR-based form management and Google Sheets synchronization software for restaurants, hotels, cafés, resorts, and service organizations. This Privacy Policy explains how we collect, use, store, and protect information for both business account holders and guests submitting public QR forms.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[#302720]">
            <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
              2. Information We Collect
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Business Account Information:</strong> Name, work email address, encrypted password hash (Argon2id), business/property name, and configured table, room, or branch identifiers.
              </li>
              <li>
                <strong>Guest Form Submissions:</strong> Responses, ratings, location identifiers (such as table or room numbers), and optional uploaded files submitted by guests through published QR forms. Client IP addresses are one-way hashed for rate-limiting and abuse prevention.
              </li>
              <li>
                <strong>Google Account &amp; Spreadsheet Metadata:</strong> When a business owner connects Google Sheets via OAuth 2.0, we store their connected Google email address, AES-256-GCM encrypted OAuth tokens, and the selected spreadsheet IDs and worksheet tab names.
              </li>
            </ul>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[#302720]">
            <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
              3. Google API Services &amp; Limited Use Disclosure
            </h2>
            <p>
              QRFlow&rsquo;s use and transfer of information received from Google APIs strictly adheres to the{' '}
              <a
                href="https://developers.google.com/terms/api-services-user-data-policy"
                target="_blank"
                rel="noreferrer"
                className="text-[#49352A] underline font-medium"
              >
                Google API Services User Data Policy
              </a>
              , including the Limited Use requirements.
            </p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                We request only minimal scopes needed to list spreadsheet metadata (<code>drive.metadata.readonly</code>), read/write rows to your chosen Google Sheets (<code>spreadsheets</code>), and display your connected email (<code>userinfo.email</code>).
              </li>
              <li>
                QRFlow never sells Google user data, never uses it for advertising, and never reads unrelated Drive files or spreadsheets not explicitly linked by the business owner.
              </li>
              <li>
                Business owners may revoke access and disconnect their Google account at any time from <strong>Sheets &amp; Settings</strong>, which revokes and deletes stored OAuth tokens.
              </li>
            </ul>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[#302720]">
            <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
              4. Data Security &amp; Retention
            </h2>
            <p>
              All traffic is encrypted over HTTPS/TLS in production. Passwords are hashed using Argon2id, OAuth tokens are encrypted at rest with AES-256-GCM, and tenant data is isolated per business. Business owners can configure submission retention windows, archive records, and export or delete forms and data in accordance with applicable data protection laws, including the Digital Personal Data Protection (DPDP) Act.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[#302720]">
            <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
              5. Contact Us
            </h2>
            <p>
              For privacy inquiries, data deletion requests, or security reports, contact our team at{' '}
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
            <Link to="/privacy" className="text-[#49352A] font-medium hover:underline">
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

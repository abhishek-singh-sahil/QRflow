import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { IndianRupee, ShieldCheck, ExternalLink, CheckCircle2 } from 'lucide-react';
import { getApiBaseUrl, resolveApiAssetUrl } from '../services/apiClient';
import { Skeleton } from '../components/ui';

interface PublicPaymentPayload {
  publicSlug: string;
  businessName: string;
  entryFeeAmount: number;
  allowCustomAmount?: boolean;
  pageHeading: string;
  pageDescription: string;
  logoUrl?: string | null;
  brandColor?: string;
}

interface SubmitPaymentResult {
  submissionId: string;
  referenceId: string;
  entryAmount: number;
  paymentStatus: string;
  upiIntentUrl: string;
}

export default function PublicPaymentPage() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const qrToken = searchParams.get('t') ?? undefined;
  const prefillName = searchParams.get('name') ?? '';
  const prefillPhone = searchParams.get('phone') ?? '';
  const prefillAmount = searchParams.get('amount') ?? '';

  const [config, setConfig] = useState<PublicPaymentPayload | null>(null);
  const [loadError, setLoadError] = useState('');
  const [customerName, setCustomerName] = useState(prefillName);
  const [mobileNumber, setMobileNumber] = useState(prefillPhone);
  const [customAmount, setCustomAmount] = useState(prefillAmount);
  const [honeypot, setHoneypot] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    customerName?: string;
    mobileNumber?: string;
    amount?: string;
  }>({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<SubmitPaymentResult | null>(null);

  const idempotencyKey = useMemo(() => {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
      return crypto.randomUUID();
    }
    return `pay-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  }, []);

  useEffect(() => {
    if (!slug) return;
    const qs = qrToken ? `?t=${encodeURIComponent(qrToken)}` : '';
    fetch(`${getApiBaseUrl()}/public/payments/${slug}${qs}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error?.message || 'Payment page is unavailable.');
        }
        setConfig(data.payment);
        if (!prefillAmount && data.payment?.entryFeeAmount) {
          setCustomAmount(String(data.payment.entryFeeAmount));
        }
      })
      .catch((err) => {
        setLoadError(err instanceof Error ? err.message : 'Unable to load payment page');
      });
  }, [slug, qrToken]);

  const handlePayNow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slug || !config) return;

    const errors: { customerName?: string; mobileNumber?: string; amount?: string } = {};
    if (customerName.trim().length < 2) {
      errors.customerName = 'Please enter your full name';
    }
    if (!/^[+\d][\d\s().-]{7,20}$/.test(mobileNumber.trim())) {
      errors.mobileNumber = 'Please enter a valid mobile number';
    }
    const parsedAmount = Number(customAmount);
    if (config.allowCustomAmount && (!Number.isFinite(parsedAmount) || parsedAmount < 1 || parsedAmount > 100000)) {
      errors.amount = 'Enter a valid amount between ₹1 and ₹100,000';
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setSubmitError('');
    setSubmitting(true);

    try {
      const res = await fetch(`${getApiBaseUrl()}/public/payments/${slug}/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          customerName: customerName.trim(),
          mobileNumber: mobileNumber.trim(),
          ...(config.allowCustomAmount ? { amount: Number(customAmount) } : {}),
          qrToken,
          idempotencyKey,
          _hp_field: honeypot,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error?.message || 'Could not process entry details');
      }
      setSubmitted(data);
      // Launch standard UPI app selector on mobile devices
      if (data.upiIntentUrl) {
        window.location.href = data.upiIntentUrl;
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (loadError) {
    return (
      <div className="min-h-screen bg-[#F7F3EC] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#D4C0A5] rounded-xl p-8 text-center space-y-3">
          <h1 className="font-editorial text-2xl font-semibold text-[#34251E]">
            Payment Page Unavailable
          </h1>
          <p className="text-sm text-[#958273]">{loadError}</p>
        </div>
      </div>
    );
  }

  if (!config) {
    return (
      <div className="min-h-screen bg-[#F7F3EC] flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-[#D4C0A5] rounded-xl p-6 space-y-4">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-64" />
          <Skeleton className="h-14 w-full rounded" />
          <Skeleton className="h-11 w-full rounded" />
          <Skeleton className="h-11 w-full rounded" />
          <Skeleton className="h-11 w-full rounded" />
        </div>
      </div>
    );
  }

  const brandColor = config.brandColor || '#49352A';

  if (submitted) {
    return (
      <div className="min-h-screen bg-[#F7F3EC] flex items-center justify-center p-5">
        <div className="max-w-md w-full bg-white border border-[#D4C0A5] rounded-xl p-7 text-center space-y-5 shadow-sm">
          <div className="w-12 h-12 rounded-full bg-[#47785B]/15 text-[#47785B] flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <p className="text-xs uppercase tracking-[0.18em] text-[#958273] font-medium">
              {config.businessName}
            </p>
            <h1 className="font-editorial text-2xl font-semibold text-[#34251E]">
              Complete UPI Payment
            </h1>
          </div>

          <div className="bg-[#F7F3EC] border border-[#D4C0A5] rounded-lg p-4 text-sm space-y-1.5">
            <p className="text-[#958273]">
              Amount: <strong className="text-[#34251E]">₹{submitted.entryAmount}</strong>
            </p>
            <p className="text-[#958273]">
              Reference ID: <strong className="font-mono text-[#34251E]">{submitted.referenceId}</strong>
            </p>
            <p className="text-xs font-medium text-[#47785B] pt-1">
              Details saved — opening your UPI app now
            </p>
          </div>

          <a
            href={submitted.upiIntentUrl}
            style={{ backgroundColor: brandColor }}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 text-white font-medium text-base rounded-md hover:opacity-95"
          >
            <ExternalLink className="w-4 h-4" />
            Open UPI App to Pay ₹{submitted.entryAmount}
          </a>

          <p className="text-xs text-[#958273] leading-relaxed">
            If your UPI app did not open automatically, tap the button above to complete payment in Google Pay, PhonePe, Paytm, or another UPI app.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F3EC] py-6 px-4 sm:py-10">
      <div className="max-w-md mx-auto bg-white border border-[#D4C0A5] rounded-xl shadow-[0_2px_8px_rgba(52,37,30,0.06)] overflow-hidden">
        <div className="h-2" style={{ backgroundColor: brandColor }} />

        <div className="p-6 sm:p-8 space-y-6">
          <div className="space-y-3 border-b border-[#E8DCC8] pb-5">
            <div className="flex items-center gap-3">
              {config.logoUrl && (
                <img
                  src={resolveApiAssetUrl(config.logoUrl)}
                  alt={config.businessName}
                  className="w-11 h-11 rounded object-cover border border-[#D4C0A5]"
                />
              )}
              <span className="text-xs uppercase tracking-[0.16em] text-[#958273] font-semibold">
                {config.businessName}
              </span>
            </div>

            <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#34251E]">
              {config.pageHeading}
            </h1>
            {config.pageDescription && (
              <p className="text-sm text-[#49352A]/80 leading-relaxed">
                {config.pageDescription}
              </p>
            )}

            {config.allowCustomAmount ? (
              <div className="bg-[#F7F3EC] border border-[#D4C0A5] rounded-lg px-4 py-3 space-y-1.5">
                <label htmlFor="customAmount" className="block text-xs uppercase tracking-wider font-semibold text-[#49352A]">
                  Enter Amount to Pay (₹ INR) <span className="text-[#B94A48]">*</span>
                </label>
                <div className="relative flex items-center">
                  <IndianRupee className="w-5 h-5 text-[#34251E] absolute left-3 pointer-events-none" />
                  <input
                    id="customAmount"
                    type="number"
                    min={1}
                    max={100000}
                    step="0.01"
                    required
                    placeholder="Enter amount (e.g. 250)"
                    value={customAmount}
                    onChange={(e) => setCustomAmount(e.target.value)}
                    className={`w-full min-h-[44px] bg-white border rounded-md pl-9 pr-3.5 py-2 text-lg font-semibold text-[#34251E] tabular-nums ${
                      fieldErrors.amount ? 'border-[#B94A48]' : 'border-[#D4C0A5]'
                    }`}
                  />
                </div>
                {fieldErrors.amount && (
                  <p className="text-xs text-[#B94A48]">{fieldErrors.amount}</p>
                )}
              </div>
            ) : (
              <div className="bg-[#F7F3EC] border border-[#D4C0A5] rounded-lg px-4 py-3 flex items-center justify-between">
                <span className="text-sm font-medium text-[#49352A]">Entry Fee</span>
                <span className="text-2xl font-semibold text-[#34251E] inline-flex items-center tabular-nums">
                  <IndianRupee className="w-5 h-5 mr-0.5" />
                  {config.entryFeeAmount}
                </span>
              </div>
            )}
          </div>

          <form onSubmit={handlePayNow} className="space-y-4" noValidate>
            <div className="hidden" aria-hidden="true">
              <input
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="customerName" className="block text-sm font-medium text-[#34251E]">
                Customer Name <span className="text-[#B94A48]">*</span>
              </label>
              <input
                id="customerName"
                type="text"
                required
                placeholder="Enter your full name"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className={`w-full min-h-[44px] bg-white border rounded-md px-3.5 py-2.5 text-base sm:text-sm ${
                  fieldErrors.customerName ? 'border-[#B94A48]' : 'border-[#D4C0A5]'
                }`}
              />
              {fieldErrors.customerName && (
                <p className="text-xs text-[#B94A48]">{fieldErrors.customerName}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="mobileNumber" className="block text-sm font-medium text-[#34251E]">
                Mobile Number <span className="text-[#B94A48]">*</span>
              </label>
              <input
                id="mobileNumber"
                type="tel"
                inputMode="tel"
                required
                placeholder="e.g. 9876543210"
                value={mobileNumber}
                onChange={(e) => setMobileNumber(e.target.value)}
                className={`w-full min-h-[44px] bg-white border rounded-md px-3.5 py-2.5 text-base sm:text-sm ${
                  fieldErrors.mobileNumber ? 'border-[#B94A48]' : 'border-[#D4C0A5]'
                }`}
              />
              {fieldErrors.mobileNumber && (
                <p className="text-xs text-[#B94A48]">{fieldErrors.mobileNumber}</p>
              )}
            </div>

            {submitError && (
              <div className="p-3 rounded border border-[#B94A48]/40 bg-[#B94A48]/10 text-sm text-[#B94A48]">
                {submitError}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              style={{ backgroundColor: brandColor }}
              className="w-full min-h-[48px] text-white font-medium text-base rounded-md hover:opacity-95 transition-opacity disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Preparing UPI Payment...' : `Pay Now · ₹${config.entryFeeAmount}`}
            </button>

            <p className="flex items-start gap-1.5 text-[11px] text-[#958273] pt-1 leading-relaxed">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>
                Your details are logged for entry verification. Staff will confirm your UPI payment at the counter.
              </span>
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}

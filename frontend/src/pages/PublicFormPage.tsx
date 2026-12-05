import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { getApiBaseUrl, resolveApiAssetUrl } from '../services/apiClient';
import { Skeleton } from '../components/ui';
import { FormFieldRenderer } from '../features/publicForm/FormFieldRenderer';
import type { FormField } from '../types';

interface PublicFormPayload {
  publicId: string;
  title: string;
  description?: string | null;
  successMessage: string;
  privacyNotice?: string | null;
  requireConsent: boolean;
  consentLabel?: string | null;
  enableCaptcha: boolean;
  business: {
    name: string;
    logoUrl?: string | null;
    brandColor: string;
    accentColor: string;
  };
  locationLabel?: string | null;
  fields: FormField[];
}

export default function PublicFormPage() {
  const { publicId } = useParams<{ publicId: string }>();
  const [searchParams] = useSearchParams();
  const qrToken = searchParams.get('qr') ?? undefined;
  const locCode = searchParams.get('loc') ?? undefined;

  const [form, setForm] = useState<PublicFormPayload | null>(null);
  const [loadError, setLoadError] = useState('');
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [consentGiven, setConsentGiven] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const [captchaInput, setCaptchaInput] = useState('');
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<
    Array<{ fieldKey: string; storedName: string; originalName: string; mimeType: string; size: number }>
  >([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);

  const idempotencyKey = useMemo(() => {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
      return crypto.randomUUID();
    }
    return `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  }, []);

  const challenge = useMemo(() => {
    const a = Math.floor(Math.random() * 6) + 2;
    const b = Math.floor(Math.random() * 6) + 2;
    return { prompt: `${a} + ${b}`, expected: String(a + b) };
  }, []);

  useEffect(() => {
    if (!publicId) return;
    const qs = new URLSearchParams();
    if (qrToken) qs.set('qr', qrToken);
    if (locCode) qs.set('loc', locCode);

    fetch(`${getApiBaseUrl()}/public/forms/${publicId}${qs.toString() ? `?${qs.toString()}` : ''}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error?.message || 'This form is currently unavailable.');
        }
        const loaded = data.form as PublicFormPayload;
        setForm(loaded);

        const initial: Record<string, unknown> = {};
        for (const f of loaded.fields) {
          if (f.defaultValue) initial[f.key] = f.defaultValue;
          if ((f.type === 'TABLE_NUMBER' || f.type === 'ROOM_NUMBER') && loaded.locationLabel) {
            initial[f.key] = loaded.locationLabel;
          }
        }
        setAnswers(initial);
      })
      .catch((err) => {
        setLoadError(err instanceof Error ? err.message : 'Unable to load form');
      });
  }, [publicId, qrToken, locCode]);

  const handleFileUpload = async (fieldKey: string, file: File) => {
    if (!publicId) return;
    setUploadingKey(fieldKey);
    setSubmitError('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`${getApiBaseUrl()}/public/forms/${publicId}/upload`, {
        method: 'POST',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error?.message || 'File upload failed');
      }
      const att = { fieldKey, ...data.attachment };
      setAttachments((prev) => [...prev.filter((a) => a.fieldKey !== fieldKey), att]);
      setAnswers((prev) => ({ ...prev, [fieldKey]: data.attachment.storedName }));
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'File upload failed');
    } finally {
      setUploadingKey(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || !publicId) return;

    const nextErrors: Record<string, string> = {};
    for (const f of form.fields) {
      const val = answers[f.key];
      const empty =
        val === undefined ||
        val === null ||
        val === '' ||
        (Array.isArray(val) && val.length === 0);
      if (f.required && empty) {
        nextErrors[f.key] = `${f.label} is required`;
      }
    }

    if (form.requireConsent && !consentGiven) {
      setSubmitError('Please confirm your consent before submitting.');
      return;
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setSubmitError('Please complete all required fields.');
      return;
    }

    setFieldErrors({});
    setSubmitError('');
    setSubmitting(true);

    try {
      const res = await fetch(`${getApiBaseUrl()}/public/forms/${publicId}/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          answers,
          qrToken,
          locationCode: locCode,
          consentGiven,
          idempotencyKey,
          _hp_field: honeypot,
          ...(form.enableCaptcha
            ? { captchaAnswer: captchaInput.trim(), captchaExpected: challenge.expected }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (Array.isArray(data?.error?.details)) {
          const map: Record<string, string> = {};
          for (const d of data.error.details) {
            if (d.field) map[d.field] = d.message;
          }
          setFieldErrors(map);
        }
        throw new Error(data?.error?.message || 'Submission failed. Please try again.');
      }

      setSubmittedMsg(data.successMessage || form.successMessage);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to submit response');
    } finally {
      setSubmitting(false);
    }
  };

  if (loadError) {
    return (
      <div className="min-h-screen bg-[#F7F3EC] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#D4C0A5] rounded-xl p-8 text-center space-y-3">
          <h1 className="font-editorial text-2xl font-semibold text-[#34251E]">
            Form Unavailable
          </h1>
          <p className="text-sm text-[#958273]">{loadError}</p>
        </div>
      </div>
    );
  }

  if (!form) {
    return (
      <div className="min-h-screen bg-[#F7F3EC] flex items-center justify-center p-6">
        <div className="w-full max-w-lg bg-white border border-[#D4C0A5] rounded-xl p-6 space-y-4">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-72 max-w-full" />
          <Skeleton className="h-11 w-full rounded" />
          <Skeleton className="h-11 w-full rounded" />
          <Skeleton className="h-24 w-full rounded" />
          <Skeleton className="h-11 w-full rounded" />
        </div>
      </div>
    );
  }

  const brandColor = form.business.brandColor || '#49352A';

  if (submittedMsg) {
    return (
      <div className="min-h-screen bg-[#F7F3EC] flex items-center justify-center p-5">
        <div className="max-w-md w-full bg-white border border-[#D4C0A5] rounded-xl p-8 text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-full bg-[#47785B]/10 text-[#47785B] flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <p className="text-xs uppercase tracking-[0.18em] text-[#958273] font-medium">
            {form.business.name}
          </p>
          <h1 className="font-editorial text-2xl font-semibold text-[#34251E]">
            Thank You
          </h1>
          <p className="text-sm text-[#49352A] leading-relaxed">{submittedMsg}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F3EC] py-6 px-4 sm:py-10">
      <div className="max-w-lg mx-auto bg-white border border-[#D4C0A5] rounded-xl shadow-[0_2px_8px_rgba(52,37,30,0.06)] overflow-hidden">
        {/* Top Accent Strip */}
        <div className="h-2" style={{ backgroundColor: brandColor }} />

        <div className="p-6 sm:p-8 space-y-6">
          {/* Header */}
          <div className="space-y-2 border-b border-[#E8DCC8] pb-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {form.business.logoUrl && (
                  <img
                    src={resolveApiAssetUrl(form.business.logoUrl)}
                    alt={form.business.name}
                    className="w-11 h-11 rounded object-cover border border-[#D4C0A5]"
                  />
                )}
                <span className="text-xs uppercase tracking-[0.16em] text-[#958273] font-semibold">
                  {form.business.name}
                </span>
              </div>

              {form.locationLabel && (
                <span className="px-3 py-1 rounded-full bg-[#E8DCC8] text-[#34251E] text-xs font-semibold">
                  {form.locationLabel}
                </span>
              )}
            </div>

            <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#34251E] pt-1">
              {form.title}
            </h1>
            {form.description && (
              <p className="text-sm text-[#49352A]/80 leading-relaxed">
                {form.description}
              </p>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            {/* Honeypot field hidden from human users */}
            <div className="hidden" aria-hidden="true">
              <label htmlFor="_hp_field">Leave blank</label>
              <input
                id="_hp_field"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
              />
            </div>

            {form.fields.map((field) => (
              <FormFieldRenderer
                key={field.key}
                field={field}
                value={answers[field.key]}
                onChange={(val) => {
                  setAnswers((prev) => ({ ...prev, [field.key]: val }));
                  if (fieldErrors[field.key]) {
                    setFieldErrors((prev) => {
                      const copy = { ...prev };
                      delete copy[field.key];
                      return copy;
                    });
                  }
                }}
                error={fieldErrors[field.key]}
                brandColor={brandColor}
                onFileUpload={handleFileUpload}
                uploading={uploadingKey === field.key}
                uploadedFileName={
                  attachments.find((a) => a.fieldKey === field.key)?.originalName
                }
              />
            ))}

            {form.enableCaptcha && (
              <div className="p-3.5 rounded-md border border-[#D4C0A5] bg-[#F7F3EC] space-y-1.5">
                <label className="block text-xs font-medium text-[#34251E]">
                  Quick Verification: What is {challenge.prompt}?
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={captchaInput}
                  onChange={(e) => setCaptchaInput(e.target.value)}
                  className="w-28 bg-white border border-[#D4C0A5] rounded px-3 py-2 text-sm"
                />
              </div>
            )}

            {form.requireConsent && (
              <label className="flex items-start gap-2.5 text-xs text-[#49352A] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={consentGiven}
                  onChange={(e) => setConsentGiven(e.target.checked)}
                  className="mt-0.5 accent-[#49352A]"
                />
                <span>{form.consentLabel}</span>
              </label>
            )}

            {submitError && (
              <div className="p-3 rounded border border-[#B94A48]/40 bg-[#B94A48]/10 text-sm text-[#B94A48]">
                {submitError}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || uploadingKey !== null}
              style={{ backgroundColor: brandColor }}
              className="w-full min-h-[48px] text-white font-medium text-base rounded-md hover:opacity-95 transition-opacity disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Submitting...' : 'Submit Feedback'}
            </button>

            {form.privacyNotice && (
              <p className="flex items-start gap-1.5 text-[11px] text-[#958273] pt-2 leading-relaxed">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{form.privacyNotice}</span>
              </p>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}

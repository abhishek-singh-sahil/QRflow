import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { MessageSquare, ExternalLink } from 'lucide-react';
import { getApiBaseUrl, resolveApiAssetUrl } from '../services/apiClient';
import { Skeleton } from '../components/ui';

interface PublicWhatsAppPayload {
  publicSlug: string;
  businessName: string;
  defaultMessage: string;
  waMeUrl: string;
  logoUrl?: string | null;
  brandColor?: string;
}

export default function PublicWhatsAppPage() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('t') ?? undefined;

  const [data, setData] = useState<PublicWhatsAppPayload | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!slug) return;
    const qs = token ? `?t=${encodeURIComponent(token)}` : '';
    fetch(`${getApiBaseUrl()}/public/whatsapp/${slug}${qs}`)
      .then(async (res) => {
        const payload = await res.json();
        if (!res.ok) {
          throw new Error(payload?.error?.message || 'WhatsApp link unavailable');
        }
        setData(payload.whatsapp);
        if (payload?.whatsapp?.waMeUrl) {
          try {
            window.location.replace(payload.whatsapp.waMeUrl);
          } catch {
            // Fallback button remains visible if browser blocks automatic navigation
          }
        }
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to open WhatsApp');
      });
  }, [slug, token]);

  if (error) {
    return (
      <div className="min-h-screen bg-[#F7F3EC] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#D4C0A5] rounded-xl p-8 text-center space-y-3">
          <h1 className="font-editorial text-2xl font-semibold text-[#34251E]">
            Link Unavailable
          </h1>
          <p className="text-sm text-[#958273]">{error}</p>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-[#F7F3EC] flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-[#D4C0A5] rounded-xl p-6 space-y-4">
          <Skeleton className="h-12 w-12 rounded-full mx-auto" />
          <Skeleton className="h-6 w-48 mx-auto" />
          <Skeleton className="h-4 w-64 mx-auto" />
          <Skeleton className="h-20 w-full rounded-lg" />
          <Skeleton className="h-11 w-full rounded" />
        </div>
      </div>
    );
  }

  const brandColor = data.brandColor || '#49352A';

  return (
    <div className="min-h-screen bg-[#F7F3EC] flex items-center justify-center p-5">
      <div className="max-w-md w-full bg-white border border-[#D4C0A5] rounded-xl shadow-[0_2px_8px_rgba(52,37,30,0.06)] overflow-hidden">
        <div className="h-2" style={{ backgroundColor: brandColor }} />

        <div className="p-6 sm:p-8 text-center space-y-5">
          {data.logoUrl ? (
            <img
              src={resolveApiAssetUrl(data.logoUrl)}
              alt={data.businessName}
              className="w-14 h-14 mx-auto rounded object-cover border border-[#D4C0A5]"
            />
          ) : (
            <div className="w-12 h-12 rounded-full bg-[#E8DCC8] text-[#34251E] flex items-center justify-center mx-auto">
              <MessageSquare className="w-6 h-6" />
            </div>
          )}

          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-[#958273] font-semibold">
              {data.businessName}
            </p>
            <h1 className="font-editorial text-2xl font-semibold text-[#34251E] mt-1">
              Connect on WhatsApp
            </h1>
            <p className="text-sm text-[#958273] mt-1">
              Tap below to open WhatsApp with your message pre-filled. Just press Send.
            </p>
          </div>

          <div className="bg-[#F7F3EC] border border-[#D4C0A5] rounded-lg p-4 text-left text-sm text-[#302720]">
            <p className="text-[11px] uppercase tracking-wider text-[#958273] mb-1">
              Pre-filled Message
            </p>
            <p>&ldquo;{data.defaultMessage}&rdquo;</p>
          </div>

          <a
            href={data.waMeUrl}
            style={{ backgroundColor: brandColor }}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 text-white font-medium text-base rounded-md hover:opacity-95"
          >
            <ExternalLink className="w-4 h-4" />
            Open WhatsApp &amp; Send
          </a>
        </div>
      </div>
    </div>
  );
}

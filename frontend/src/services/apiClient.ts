function normalizeApiBase(raw?: string): string {
  // On Vercel deployments, use same-origin /api proxy (configured in vercel.json)
  // so HttpOnly session cookies are first-party and never blocked by browsers.
  if (
    typeof window !== 'undefined' &&
    window.location.hostname.endsWith('.vercel.app')
  ) {
    return '/api';
  }
  if (!raw || !raw.trim()) return '/api';
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.pathname === '/' || parsed.pathname === '') {
        return `${parsed.origin}/api`;
      }
    } catch {
      return trimmed;
    }
  }
  return trimmed;
}

const API_BASE = normalizeApiBase(import.meta.env.VITE_API_BASE_URL);

export const BACKEND_ORIGIN = (() => {
  const envBase = import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL;
  if (envBase && /^https?:\/\//i.test(envBase.trim())) {
    try {
      return new URL(envBase.trim()).origin;
    } catch {
      // ignore
    }
  }
  if (typeof window !== 'undefined' && window.location.hostname.endsWith('.vercel.app')) {
    return 'https://qrflow-ing2.onrender.com';
  }
  if (typeof window !== 'undefined') {
    return window.location.origin;
  }
  return 'https://qrflow-ing2.onrender.com';
})();

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: Array<{ path?: string; field?: string; message: string }>;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: Array<{ path?: string; field?: string; message: string }>,
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let activeBusinessId: string | null = null;
let refreshPromise: Promise<boolean> | null = null;

export function setActiveBusinessHeader(businessId: string | null) {
  activeBusinessId = businessId;
}

export function getApiBaseUrl() {
  return API_BASE;
}

export function resolveApiAssetUrl(assetPath?: string | null): string | undefined {
  if (!assetPath) return undefined;
  if (/^https?:\/\//i.test(assetPath)) return assetPath;
  if (assetPath.startsWith('/api/') && /^https?:\/\//i.test(API_BASE)) {
    const origin = new URL(API_BASE).origin;
    return `${origin}${assetPath}`;
  }
  return assetPath;
}

async function tryRefreshSession(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { skipAuthRefresh?: boolean } = {},
): Promise<T> {
  const { skipAuthRefresh, headers, ...rest } = options;

  const requestHeaders = new Headers(headers);
  if (!(rest.body instanceof FormData) && !requestHeaders.has('Content-Type')) {
    requestHeaders.set('Content-Type', 'application/json');
  }
  if (activeBusinessId && !requestHeaders.has('X-Business-Id')) {
    requestHeaders.set('X-Business-Id', activeBusinessId);
  }

  let response: Response | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      response = await fetch(`${API_BASE}${path}`, {
        ...rest,
        credentials: 'include',
        headers: requestHeaders,
      });
      if (response.status >= 502 && response.status <= 504 && attempt === 0) {
        await new Promise((r) => setTimeout(r, 1200));
        continue;
      }
      break;
    } catch {
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 1200));
        continue;
      }
      throw new ApiError(
        0,
        'NETWORK_ERROR',
        'Cannot reach the API server. Please check your internet connection and try again.',
      );
    }
  }

  if (!response) {
    throw new ApiError(0, 'NETWORK_ERROR', 'Cannot reach the API server. Please try again.');
  }

  if (response.status === 401 && !skipAuthRefresh && !path.startsWith('/auth/')) {
    const refreshed = await tryRefreshSession();
    if (refreshed) {
      return apiRequest<T>(path, { ...options, skipAuthRefresh: true });
    }
  }

  if (!response.ok) {
    let errPayload: any = null;
    try {
      errPayload = await response.json();
    } catch {
      errPayload = null;
    }
    throw new ApiError(
      response.status,
      errPayload?.error?.code || 'REQUEST_FAILED',
      errPayload?.error?.message || `Request failed with status ${response.status}`,
      errPayload?.error?.details,
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

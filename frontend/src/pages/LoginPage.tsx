import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthSplitLayout } from '../layouts/AuthSplitLayout';
import { Button, Input } from '../components/ui';
import { apiRequest, ApiError, getApiBaseUrl } from '../services/apiClient';
import { useAuth } from '../hooks/useAuth';
import type { BusinessSummary, UserProfile } from '../types';

export default function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { setSessionData } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const authErr = searchParams.get('authError');
    if (authErr) setError(authErr);

    const googleCode = searchParams.get('googleCode');
    if (!googleCode) return;

    let cancelled = false;
    setSubmitting(true);
    setError('');
    apiRequest<{
      user: UserProfile;
      activeBusiness: BusinessSummary;
      businesses: BusinessSummary[];
    }>('/auth/google/exchange', {
      method: 'POST',
      body: JSON.stringify({ code: googleCode }),
    })
      .then((data) => {
        if (cancelled) return;
        setSessionData(data);
        navigate('/dashboard', { replace: true });
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof ApiError ? err.message : 'Unable to complete Google sign-in');
        setSubmitting(false);
      });

    return () => {
      cancelled = true;
    };
  }, [searchParams, setSessionData, navigate]);

  const handleGoogleLogin = () => {
    window.location.href = `${getApiBaseUrl()}/auth/google`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const data = await apiRequest<{
        user: UserProfile;
        activeBusiness: BusinessSummary;
        businesses: BusinessSummary[];
      }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setSessionData(data);
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitLayout
      title="Welcome back"
      subtitle="Sign in to manage your properties, QR codes, and guest feedback."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded border border-[#B94A48]/40 bg-[#B94A48]/10 text-sm text-[#B94A48]">
            {error}
          </div>
        )}

        <Input
          label="Work Email"
          type="email"
          name="email"
          required
          autoComplete="email"
          placeholder="manager@grandhotel.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <Input
          label="Password"
          type="password"
          name="password"
          required
          autoComplete="current-password"
          placeholder="Enter your password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        <div className="flex items-center justify-end">
          <Link
            to="/forgot-password"
            className="text-xs font-medium text-[#49352A] hover:underline"
          >
            Forgot password?
          </Link>
        </div>

        <Button type="submit" disabled={submitting} className="w-full">
          {submitting ? 'Signing in...' : 'Sign In'}
        </Button>

        <div className="relative my-4">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-[#E8DCC8]" />
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-white px-3 text-[#958273]">Or continue with</span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleGoogleLogin}
          className="w-full min-h-[42px] inline-flex items-center justify-center gap-2.5 px-4 py-2 rounded border border-[#D4C0A5] bg-white text-sm font-medium text-[#302720] hover:bg-[#F7F3EC] transition-colors cursor-pointer"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
          Continue with Google
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-[#958273]">
        New to QRFlow?{' '}
        <Link to="/register" className="text-[#49352A] font-medium hover:underline">
          Create a property account
        </Link>
      </p>
    </AuthSplitLayout>
  );
}

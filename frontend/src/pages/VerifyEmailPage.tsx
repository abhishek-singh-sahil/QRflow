import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AuthSplitLayout } from '../layouts/AuthSplitLayout';
import { Button } from '../components/ui';
import { apiRequest, ApiError } from '../services/apiClient';

export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>(
    token ? 'verifying' : 'error',
  );
  const [message, setMessage] = useState(
    token ? 'Verifying your email address...' : 'Missing verification token.',
  );

  useEffect(() => {
    if (!token) return;
    apiRequest<{ message: string }>('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    })
      .then((res) => {
        setStatus('success');
        setMessage(res.message);
      })
      .catch((err) => {
        setStatus('error');
        setMessage(err instanceof ApiError ? err.message : 'Verification failed.');
      });
  }, [token]);

  return (
    <AuthSplitLayout
      title="Email verification"
      subtitle="Confirming your account ownership."
    >
      <div className="space-y-5">
        <div
          className={`p-4 rounded border text-sm ${
            status === 'success'
              ? 'border-[#47785B]/40 bg-[#47785B]/10 text-[#47785B]'
              : status === 'error'
                ? 'border-[#B94A48]/40 bg-[#B94A48]/10 text-[#B94A48]'
                : 'border-[#D4C0A5] bg-[#F7F3EC] text-[#49352A]'
          }`}
        >
          {message}
        </div>
        <Link to="/dashboard" className="block">
          <Button className="w-full">Go to Dashboard</Button>
        </Link>
      </div>
    </AuthSplitLayout>
  );
}

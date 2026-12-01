import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AuthSplitLayout } from '../layouts/AuthSplitLayout';
import { Button, Input } from '../components/ui';
import { apiRequest, ApiError } from '../services/apiClient';

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, password }),
      });
      setMessage(res.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to reset password');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitLayout
      title="Set a new password"
      subtitle="Choose a strong password for your QRFlow account."
    >
      {message ? (
        <div className="space-y-4">
          <div className="p-3 rounded border border-[#47785B]/40 bg-[#47785B]/10 text-sm text-[#47785B]">
            {message}
          </div>
          <Link to="/login" className="block">
            <Button className="w-full">Continue to Sign In</Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-3 rounded border border-[#B94A48]/40 bg-[#B94A48]/10 text-sm text-[#B94A48]">
              {error}
            </div>
          )}
          <Input
            label="New Password"
            type="password"
            required
            hint="At least 8 characters with uppercase, lowercase, and a number."
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Button type="submit" disabled={submitting || !token} className="w-full">
            {submitting ? 'Updating...' : 'Update Password'}
          </Button>
        </form>
      )}
    </AuthSplitLayout>
  );
}

import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthSplitLayout } from '../layouts/AuthSplitLayout';
import { Button, Input } from '../components/ui';
import { apiRequest, ApiError } from '../services/apiClient';
import { useAuth } from '../hooks/useAuth';
import type { BusinessSummary, UserProfile } from '../types';

export default function LoginPage() {
  const navigate = useNavigate();
  const { setSessionData } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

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

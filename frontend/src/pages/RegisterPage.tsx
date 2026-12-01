import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthSplitLayout } from '../layouts/AuthSplitLayout';
import { Button, Input } from '../components/ui';
import { apiRequest, ApiError } from '../services/apiClient';
import { useAuth } from '../hooks/useAuth';
import type { BusinessCategory, BusinessSummary, UserProfile } from '../types';

const categories: Array<{ value: BusinessCategory; label: string }> = [
  { value: 'RESTAURANT', label: 'Restaurant & Dining' },
  { value: 'HOTEL', label: 'Hotel & Suites' },
  { value: 'CAFE', label: 'Café & Bakery' },
  { value: 'RESORT', label: 'Resort & Retreat' },
  { value: 'HOSPITALITY', label: 'Hospitality Venue' },
  { value: 'OTHER', label: 'Other Organization' },
];

export default function RegisterPage() {
  const navigate = useNavigate();
  const { setSessionData } = useAuth();
  const [fullName, setFullName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [businessCategory, setBusinessCategory] = useState<BusinessCategory>('RESTAURANT');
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
      }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          fullName,
          businessName,
          businessCategory,
          email,
          password,
        }),
      });
      setSessionData(data);
      navigate('/dashboard');
    } catch (err) {
      if (err instanceof ApiError && err.details?.length) {
        setError(err.details.map((d) => d.message).join('. '));
      } else {
        setError(err instanceof ApiError ? err.message : 'Unable to register');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitLayout
      title="Establish your account"
      subtitle="Set up your restaurant, hotel, or venue workspace in under a minute."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded border border-[#B94A48]/40 bg-[#B94A48]/10 text-sm text-[#B94A48]">
            {error}
          </div>
        )}

        <Input
          label="Your Full Name"
          name="fullName"
          required
          placeholder="Aarav Mehta"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
        />

        <Input
          label="Business / Property Name"
          name="businessName"
          required
          placeholder="The Verandah Bistro"
          value={businessName}
          onChange={(e) => setBusinessName(e.target.value)}
        />

        <div className="space-y-1.5">
          <label htmlFor="businessCategory" className="block text-sm font-medium text-[#34251E]">
            Property Type
          </label>
          <select
            id="businessCategory"
            value={businessCategory}
            onChange={(e) => setBusinessCategory(e.target.value as BusinessCategory)}
            className="w-full bg-white border border-[#D4C0A5] rounded px-3.5 py-2.5 text-sm text-[#302720] focus:outline-none focus:border-[#49352A]"
          >
            {categories.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <Input
          label="Work Email"
          type="email"
          name="email"
          required
          placeholder="owner@verandahbistro.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <Input
          label="Password"
          type="password"
          name="password"
          required
          hint="At least 8 characters with uppercase, lowercase, and a number."
          placeholder="Create a strong password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        <Button type="submit" disabled={submitting} className="w-full">
          {submitting ? 'Creating workspace...' : 'Create Account'}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-[#958273]">
        Already registered?{' '}
        <Link to="/login" className="text-[#49352A] font-medium hover:underline">
          Sign in
        </Link>
      </p>
    </AuthSplitLayout>
  );
}

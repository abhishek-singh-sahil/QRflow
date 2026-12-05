import React from 'react';
import { Loader2 } from 'lucide-react';

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  loadingText,
  disabled,
  className = '',
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  loadingText?: string;
}) {
  const base =
    'inline-flex items-center justify-center gap-2 font-medium rounded transition-all focus:outline-none focus:ring-2 focus:ring-[#49352A]/30 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer active:scale-[0.99]';
  const variants = {
    primary: 'bg-[#49352A] text-white hover:bg-[#34251E]',
    secondary: 'bg-[#E8DCC8] text-[#34251E] hover:bg-[#D4C0A5]',
    outline: 'bg-white border border-[#D4C0A5] text-[#34251E] hover:bg-[#F7F3EC]',
    danger: 'bg-[#B94A48] text-white hover:bg-[#9b3b39]',
    ghost: 'text-[#49352A] hover:bg-[#E8DCC8]/60',
  };
  const sizes = {
    sm: 'text-xs px-3 py-1.5',
    md: 'text-sm px-4 py-2.5',
    lg: 'text-base px-5 py-3',
  };

  return (
    <button
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
      {loading && loadingText ? <span>{loadingText}</span> : children}
    </button>
  );
}

export function Card({
  className = '',
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`bg-white border border-[#D4C0A5] rounded-lg shadow-[0_1px_3px_rgba(52,37,30,0.05)] ${className}`}
    >
      {children}
    </div>
  );
}

export function Input({
  label,
  error,
  hint,
  id,
  className = '',
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  error?: string;
  hint?: string;
}) {
  const inputId = id || props.name;
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-sm font-medium text-[#34251E]">
          {label}
          {props.required && <span className="text-[#B94A48] ml-1">*</span>}
        </label>
      )}
      <input
        id={inputId}
        className={`w-full bg-white border rounded px-3.5 py-2.5 text-sm text-[#302720] placeholder-[#958273] focus:outline-none focus:border-[#49352A] ${
          error ? 'border-[#B94A48]' : 'border-[#D4C0A5]'
        } ${className}`}
        {...props}
      />
      {hint && !error && <p className="text-xs text-[#958273]">{hint}</p>}
      {error && <p className="text-xs text-[#B94A48]">{error}</p>}
    </div>
  );
}

export function Badge({
  tone = 'neutral',
  children,
}: {
  tone?: 'neutral' | 'success' | 'warning' | 'error' | 'accent';
  children: React.ReactNode;
}) {
  const tones = {
    neutral: 'bg-[#F7F3EC] text-[#49352A] border-[#D4C0A5]',
    success: 'bg-[#47785B]/10 text-[#47785B] border-[#47785B]/30',
    warning: 'bg-[#E8DCC8] text-[#49352A] border-[#D4C0A5]',
    error: 'bg-[#B94A48]/10 text-[#B94A48] border-[#B94A48]/30',
    accent: 'bg-[#49352A] text-white border-[#49352A]',
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded text-xs font-medium border ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded bg-[#E8DCC8]/80 ${className}`}
    />
  );
}

export function SkeletonPageHeader() {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div className="space-y-2">
        <Skeleton className="h-3 w-36" />
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <Skeleton className="h-10 w-36 rounded" />
    </div>
  );
}

export function SkeletonDashboard() {
  return (
    <div className="space-y-8" aria-label="Loading dashboard">
      <SkeletonPageHeader />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {[1, 2, 3, 4, 5].map((i) => (
          <Card key={i} className="p-5 space-y-3">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-8 w-16" />
            <Skeleton className="h-3 w-28" />
          </Card>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="p-6 lg:col-span-2 space-y-4">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-4 w-64" />
          <Skeleton className="h-44 w-full rounded" />
        </Card>
        <Card className="p-6 space-y-4">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-10 w-full rounded" />
        </Card>
      </div>
    </div>
  );
}

export function SkeletonCardsGrid({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-6" aria-label="Loading content">
      <SkeletonPageHeader />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {Array.from({ length: count }).map((_, i) => (
          <Card key={i} className="p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-2 flex-1">
                <Skeleton className="h-5 w-44" />
                <Skeleton className="h-3.5 w-60 max-w-full" />
              </div>
              <Skeleton className="h-6 w-20 rounded" />
            </div>
            <div className="flex gap-2">
              <Skeleton className="h-9 w-24 rounded" />
              <Skeleton className="h-9 w-24 rounded" />
              <Skeleton className="h-9 w-20 rounded" />
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function SkeletonTable({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-6" aria-label="Loading table">
      <SkeletonPageHeader />
      <Card className="p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <Skeleton className="h-10 w-full rounded" />
          <Skeleton className="h-10 w-full rounded" />
          <Skeleton className="h-10 w-full rounded" />
          <Skeleton className="h-10 w-full rounded" />
        </div>
        <div className="space-y-3 pt-2">
          {Array.from({ length: rows }).map((_, i) => (
            <div key={i} className="flex items-center justify-between gap-4 py-3 border-t border-[#E8DCC8]">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-4 w-48 hidden sm:block" />
              <Skeleton className="h-6 w-20 rounded" />
              <Skeleton className="h-8 w-24 rounded" />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

export function SkeletonWorkspaceSplit() {
  return (
    <div className="space-y-6" aria-label="Loading workspace">
      <SkeletonPageHeader />
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <Card key={i} className="p-5 space-y-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-7 w-14" />
          </Card>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6 space-y-4">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-10 w-full rounded" />
          <Skeleton className="h-10 w-full rounded" />
          <Skeleton className="h-24 w-full rounded" />
          <Skeleton className="h-10 w-40 rounded" />
        </Card>
        <Card className="p-6 space-y-4">
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-56 w-56 mx-auto rounded-lg" />
          <Skeleton className="h-10 w-full rounded" />
        </Card>
      </div>
    </div>
  );
}

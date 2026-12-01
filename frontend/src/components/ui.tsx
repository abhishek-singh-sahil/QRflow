import React from 'react';

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
}) {
  const base =
    'inline-flex items-center justify-center gap-2 font-medium rounded transition-colors focus:outline-none focus:ring-2 focus:ring-[#49352A]/30 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer';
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
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {children}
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

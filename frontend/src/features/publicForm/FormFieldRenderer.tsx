import React from 'react';
import { Star, Upload, Check } from 'lucide-react';
import type { FormField } from '../../types';

interface FormFieldRendererProps {
  field: FormField;
  value: unknown;
  onChange: (value: unknown) => void;
  error?: string;
  brandColor?: string;
  onFileUpload?: (fieldKey: string, file: File) => Promise<void>;
  uploading?: boolean;
  uploadedFileName?: string;
}

export function FormFieldRenderer({
  field,
  value,
  onChange,
  error,
  brandColor = '#49352A',
  onFileUpload,
  uploading,
  uploadedFileName,
}: FormFieldRendererProps) {
  const inputBase =
    'w-full min-h-[44px] bg-white border rounded-md px-3.5 py-2.5 text-base sm:text-sm text-[#302720] placeholder-[#958273] focus:outline-none focus:ring-2 focus:ring-[#49352A]/20 focus:border-[#49352A]';
  const borderClass = error ? 'border-[#B94A48]' : 'border-[#D4C0A5]';

  const options = field.config?.options ?? [];

  return (
    <div className="space-y-1.5">
      <label className="block text-sm font-medium text-[#34251E]">
        {field.label}
        {field.required && <span className="text-[#B94A48] ml-1">*</span>}
      </label>

      {field.helpText && (
        <p className="text-xs text-[#958273]">{field.helpText}</p>
      )}

      {field.type === 'LONG_TEXT' && (
        <textarea
          rows={3}
          placeholder={field.placeholder ?? ''}
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value)}
          className={`${inputBase} ${borderClass} min-h-[96px]`}
        />
      )}

      {(field.type === 'SHORT_TEXT' ||
        field.type === 'FULL_NAME' ||
        field.type === 'TABLE_NUMBER' ||
        field.type === 'ROOM_NUMBER') && (
        <input
          type="text"
          placeholder={field.placeholder ?? ''}
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value)}
          className={`${inputBase} ${borderClass}`}
        />
      )}

      {field.type === 'EMAIL' && (
        <input
          type="email"
          inputMode="email"
          placeholder={field.placeholder ?? 'guest@example.com'}
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value)}
          className={`${inputBase} ${borderClass}`}
        />
      )}

      {field.type === 'PHONE' && (
        <input
          type="tel"
          inputMode="tel"
          placeholder={field.placeholder ?? '+91 98765 43210'}
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value)}
          className={`${inputBase} ${borderClass}`}
        />
      )}

      {(field.type === 'NUMBER' || field.type === 'GUEST_COUNT') && (
        <input
          type="number"
          inputMode="numeric"
          min={field.config?.min}
          max={field.config?.max}
          placeholder={field.placeholder ?? ''}
          value={value === undefined || value === null ? '' : String(value)}
          onChange={(e) =>
            onChange(e.target.value === '' ? '' : Number(e.target.value))
          }
          className={`${inputBase} ${borderClass}`}
        />
      )}

      {field.type === 'DATE' && (
        <input
          type="date"
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value)}
          className={`${inputBase} ${borderClass}`}
        />
      )}

      {field.type === 'TIME' && (
        <input
          type="time"
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value)}
          className={`${inputBase} ${borderClass}`}
        />
      )}

      {field.type === 'RATING' && (
        <div className="flex items-center gap-2 py-1" role="radiogroup" aria-label={field.label}>
          {[1, 2, 3, 4, 5].map((star) => {
            const active = Number(value ?? 0) >= star;
            return (
              <button
                key={star}
                type="button"
                aria-label={`${star} star${star > 1 ? 's' : ''}`}
                onClick={() => onChange(star)}
                className={`w-11 h-11 rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
                  active
                    ? 'border-[#49352A] bg-[#E8DCC8]'
                    : 'border-[#D4C0A5] bg-white hover:bg-[#F7F3EC]'
                }`}
              >
                <Star
                  className="w-5 h-5"
                  fill={active ? brandColor : 'none'}
                  stroke={active ? brandColor : '#958273'}
                />
              </button>
            );
          })}
          {Number(value ?? 0) > 0 && (
            <span className="text-xs font-medium text-[#49352A] ml-1">
              {String(value)} / 5
            </span>
          )}
        </div>
      )}

      {field.type === 'YES_NO' && (
        <div className="grid grid-cols-2 gap-3">
          {[
            { label: 'Yes', val: true },
            { label: 'No', val: false },
          ].map((opt) => {
            const selected = value === opt.val;
            return (
              <button
                key={opt.label}
                type="button"
                onClick={() => onChange(opt.val)}
                className={`min-h-[44px] rounded-md border text-sm font-medium transition-colors cursor-pointer ${
                  selected
                    ? 'bg-[#49352A] text-white border-[#49352A]'
                    : 'bg-white text-[#302720] border-[#D4C0A5] hover:bg-[#F7F3EC]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      )}

      {(field.type === 'DROPDOWN' || field.type === 'FOOD_PREFERENCE') && (
        <select
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value)}
          className={`${inputBase} ${borderClass}`}
        >
          <option value="">Select an option</option>
          {options.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      )}

      {(field.type === 'RADIO' || field.type === 'MULTIPLE_CHOICE') && (
        <div className="space-y-2">
          {options.map((opt) => {
            const selected = value === opt;
            return (
              <label
                key={opt}
                className={`flex items-center gap-3 min-h-[44px] px-3.5 py-2 rounded-md border cursor-pointer transition-colors ${
                  selected
                    ? 'border-[#49352A] bg-[#E8DCC8]/40'
                    : 'border-[#D4C0A5] bg-white hover:bg-[#F7F3EC]'
                }`}
              >
                <input
                  type="radio"
                  name={field.key}
                  checked={selected}
                  onChange={() => onChange(opt)}
                  className="accent-[#49352A]"
                />
                <span className="text-sm text-[#302720]">{opt}</span>
              </label>
            );
          })}
        </div>
      )}

      {field.type === 'CHECKBOXES' && (
        <div className="space-y-2">
          {options.map((opt) => {
            const arr = Array.isArray(value) ? (value as string[]) : [];
            const checked = arr.includes(opt);
            return (
              <label
                key={opt}
                className={`flex items-center gap-3 min-h-[44px] px-3.5 py-2 rounded-md border cursor-pointer transition-colors ${
                  checked
                    ? 'border-[#49352A] bg-[#E8DCC8]/40'
                    : 'border-[#D4C0A5] bg-white hover:bg-[#F7F3EC]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => {
                    if (e.target.checked) onChange([...arr, opt]);
                    else onChange(arr.filter((v) => v !== opt));
                  }}
                  className="accent-[#49352A]"
                />
                <span className="text-sm text-[#302720]">{opt}</span>
              </label>
            );
          })}
        </div>
      )}

      {field.type === 'FILE_UPLOAD' && (
        <div className="border border-dashed border-[#D4C0A5] rounded-md p-4 bg-[#F7F3EC]/60">
          <label className="flex flex-col items-center gap-2 cursor-pointer text-center">
            <Upload className="w-5 h-5 text-[#49352A]" />
            <span className="text-sm font-medium text-[#34251E]">
              {uploading
                ? 'Uploading securely...'
                : uploadedFileName
                  ? uploadedFileName
                  : 'Tap to attach photo or PDF (max 5 MB)'}
            </span>
            <input
              type="file"
              accept=".png,.jpg,.jpeg,.webp,.pdf"
              className="hidden"
              disabled={uploading || !onFileUpload}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file && onFileUpload) {
                  void onFileUpload(field.key, file);
                }
              }}
            />
          </label>
          {uploadedFileName && (
            <div className="mt-2 flex items-center justify-center gap-1.5 text-xs text-[#47785B]">
              <Check className="w-3.5 h-3.5" />
              File attached
            </div>
          )}
        </div>
      )}

      {error && <p className="text-xs text-[#B94A48] font-medium">{error}</p>}
    </div>
  );
}

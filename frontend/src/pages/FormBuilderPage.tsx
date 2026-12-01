import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  GripVertical,
  Trash2,
  Eye,
  Save,
  Globe,
  QrCode,
  Plus,
  Upload,
} from 'lucide-react';
import { apiRequest, ApiError, resolveApiAssetUrl } from '../services/apiClient';
import { Button, Card, Input, Badge } from '../components/ui';
import { FIELD_CATALOG, createNewField } from '../features/formBuilder/fieldCatalog';
import { FormFieldRenderer } from '../features/publicForm/FormFieldRenderer';
import type { FormField, FormRecord } from '../types';

function SortableFieldRow({
  field,
  selected,
  index,
  total,
  onSelect,
  onMove,
  onDelete,
}: {
  field: FormField;
  selected: boolean;
  index: number;
  total: number;
  onSelect: () => void;
  onMove: (dir: -1 | 1) => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id: field.key,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      onClick={onSelect}
      className={`p-3.5 rounded-md border transition-colors cursor-pointer flex items-center gap-3 ${
        selected
          ? 'border-[#49352A] bg-[#F7F3EC]'
          : 'border-[#D4C0A5] bg-white hover:bg-[#F7F3EC]/50'
      }`}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Drag ${field.label}`}
        className="text-[#958273] hover:text-[#49352A] cursor-grab active:cursor-grabbing p-1"
        onClick={(e) => e.stopPropagation()}
      >
        <GripVertical className="w-4 h-4" />
      </button>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-medium text-sm text-[#34251E] truncate">
            {field.label}
          </span>
          {field.required && (
            <span className="text-[11px] text-[#B94A48] font-medium">Required</span>
          )}
        </div>
        <p className="text-xs text-[#958273] mt-0.5">
          {field.type.replace(/_/g, ' ')} · key: {field.key}
        </p>
      </div>

      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          disabled={index === 0}
          onClick={() => onMove(-1)}
          aria-label="Move field up"
          className="p-1.5 rounded text-[#958273] hover:text-[#34251E] disabled:opacity-30"
        >
          <ArrowUp className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          disabled={index === total - 1}
          onClick={() => onMove(1)}
          aria-label="Move field down"
          className="p-1.5 rounded text-[#958273] hover:text-[#34251E] disabled:opacity-30"
        >
          <ArrowDown className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onDelete}
          aria-label={`Remove ${field.label}`}
          className="p-1.5 rounded text-[#958273] hover:text-[#B94A48]"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

export default function FormBuilderPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [form, setForm] = useState<FormRecord | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [privacyNotice, setPrivacyNotice] = useState('');
  const [requireConsent, setRequireConsent] = useState(false);
  const [enableCaptcha, setEnableCaptcha] = useState(false);
  const [fields, setFields] = useState<FormField[]>([]);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [mode, setMode] = useState<'build' | 'preview' | 'settings'>('build');
  const [previewAnswers, setPreviewAnswers] = useState<Record<string, unknown>>({});
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  useEffect(() => {
    if (!id) return;
    apiRequest<{ form: FormRecord }>(`/forms/${id}`)
      .then((res) => {
        setForm(res.form);
        setTitle(res.form.title);
        setDescription(res.form.description ?? '');
        setSuccessMessage(res.form.successMessage);
        setPrivacyNotice(res.form.privacyNotice ?? '');
        setRequireConsent(res.form.requireConsent);
        setEnableCaptcha(res.form.enableCaptcha);
        const loadedFields = res.form.fields ?? [];
        setFields(loadedFields);
        if (loadedFields[0]) setSelectedKey(loadedFields[0].key);
      })
      .catch((err) => {
        setBanner({
          type: 'error',
          text: err instanceof ApiError ? err.message : 'Failed to load form',
        });
      });
  }, [id]);

  const selectedField = fields.find((f) => f.key === selectedKey) ?? null;

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setFields((items) => {
        const oldIdx = items.findIndex((i) => i.key === active.id);
        const newIdx = items.findIndex((i) => i.key === over.id);
        return arrayMove(items, oldIdx, newIdx).map((f, i) => ({ ...f, order: i }));
      });
    }
  };

  const addFieldFromCatalog = (catalogIndex: number) => {
    const item = FIELD_CATALOG[catalogIndex];
    if (!item) return;
    const newField = createNewField(item, fields.length);
    setFields((prev) => [...prev, newField]);
    setSelectedKey(newField.key);
  };

  const updateSelectedField = (patch: Partial<FormField>) => {
    if (!selectedKey) return;
    setFields((prev) =>
      prev.map((f) => (f.key === selectedKey ? { ...f, ...patch } : f)),
    );
  };

  const moveField = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= fields.length) return;
    setFields((prev) =>
      arrayMove(prev, index, target).map((f, i) => ({ ...f, order: i })),
    );
  };

  const removeField = (key: string) => {
    setFields((prev) => prev.filter((f) => f.key !== key).map((f, i) => ({ ...f, order: i })));
    if (selectedKey === key) setSelectedKey(null);
  };

  const saveForm = async (silent = false): Promise<boolean> => {
    if (!id) return false;
    setSaving(true);
    if (!silent) setBanner(null);
    try {
      const payload = {
        title,
        description: description || null,
        successMessage,
        privacyNotice: privacyNotice || null,
        requireConsent,
        enableCaptcha,
        fields: fields.map((f, idx) => ({
          key: f.key,
          type: f.type,
          label: f.label,
          placeholder: f.placeholder ?? null,
          helpText: f.helpText ?? null,
          defaultValue: f.defaultValue ?? null,
          required: f.required,
          order: idx,
          config: f.config ?? {},
        })),
      };
      const res = await apiRequest<{ form: FormRecord }>(`/forms/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setForm(res.form);
      if (!silent) setBanner({ type: 'success', text: 'Form changes saved.' });
      return true;
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to save form',
      });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!id) return;
    const saved = await saveForm(true);
    if (!saved) return;
    setPublishing(true);
    try {
      const res = await apiRequest<{ form: FormRecord }>(`/forms/${id}/publish`, {
        method: 'POST',
      });
      setForm(res.form);
      setBanner({
        type: 'success',
        text: 'Form published and live for QR scans.',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to publish form',
      });
    } finally {
      setPublishing(false);
    }
  };

  const handleLogoUpload = async (file: File) => {
    if (!id) return;
    const fd = new FormData();
    fd.append('logo', file);
    try {
      const res = await apiRequest<{ logoUrl: string }>(`/forms/${id}/logo`, {
        method: 'POST',
        body: fd,
      });
      setForm((prev) => (prev ? { ...prev, logoUrl: res.logoUrl } : prev));
      setBanner({ type: 'success', text: 'Form logo updated.' });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Logo upload failed',
      });
    }
  };

  if (!form) {
    return <div className="p-8 text-sm text-[#958273]">Loading form workspace...</div>;
  }

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#D4C0A5] pb-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => navigate('/forms')}>
            <ArrowLeft className="w-4 h-4" />
            Forms
          </Button>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="font-editorial text-2xl font-semibold text-[#34251E]">
                {title || 'Untitled Form'}
              </h1>
              <Badge tone={form.status === 'PUBLISHED' ? 'success' : 'warning'}>
                {form.status}
              </Badge>
            </div>
            <p className="text-xs text-[#958273]">
              Public ID: <code className="text-[#49352A]">{form.publicId}</code>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded border border-[#D4C0A5] bg-white p-0.5">
            {(['build', 'preview', 'settings'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setMode(tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded capitalize cursor-pointer ${
                  mode === tab
                    ? 'bg-[#49352A] text-white'
                    : 'text-[#49352A] hover:bg-[#F7F3EC]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <Button variant="outline" size="sm" onClick={() => navigate(`/forms/${form.id}/qr`)}>
            <QrCode className="w-4 h-4" />
            QR Studio
          </Button>
          <Button variant="secondary" size="sm" onClick={() => void saveForm()} disabled={saving}>
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Draft'}
          </Button>
          <Button size="sm" onClick={() => void handlePublish()} disabled={publishing}>
            <Globe className="w-4 h-4" />
            {publishing ? 'Publishing...' : form.status === 'PUBLISHED' ? 'Update Live' : 'Publish'}
          </Button>
        </div>
      </div>

      {banner && (
        <div
          className={`p-3.5 rounded border text-sm ${
            banner.type === 'success'
              ? 'bg-[#47785B]/10 border-[#47785B]/40 text-[#47785B]'
              : 'bg-[#B94A48]/10 border-[#B94A48]/40 text-[#B94A48]'
          }`}
        >
          {banner.text}
        </div>
      )}

      {mode === 'build' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Left Palette */}
          <Card className="lg:col-span-3 p-4 space-y-4">
            <h2 className="text-xs uppercase tracking-wider font-semibold text-[#958273]">
              Add Fields
            </h2>
            {(['Hospitality', 'Text & Identity', 'Choices & Ratings', 'Schedule & Files'] as const).map(
              (cat) => (
                <div key={cat} className="space-y-1.5">
                  <p className="text-xs font-medium text-[#49352A]">{cat}</p>
                  <div className="grid grid-cols-1 gap-1">
                    {FIELD_CATALOG.map((item, idx) =>
                      item.category === cat ? (
                        <button
                          key={item.type}
                          type="button"
                          onClick={() => addFieldFromCatalog(idx)}
                          className="flex items-center justify-between px-2.5 py-2 text-xs rounded border border-[#E8DCC8] bg-[#F7F3EC]/50 hover:bg-[#E8DCC8] text-[#302720] transition-colors cursor-pointer text-left"
                        >
                          <span>{item.label}</span>
                          <Plus className="w-3.5 h-3.5 text-[#49352A]" />
                        </button>
                      ) : null,
                    )}
                  </div>
                </div>
              ),
            )}
          </Card>

          {/* Center Canvas */}
          <Card className="lg:col-span-5 p-5 space-y-4">
            <div className="space-y-3 border-b border-[#E8DCC8] pb-4">
              <Input
                label="Form Title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <div className="space-y-1">
                <label className="block text-sm font-medium text-[#34251E]">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Brief welcome note shown to guests..."
                  className="w-full bg-white border border-[#D4C0A5] rounded px-3 py-2 text-sm focus:outline-none focus:border-[#49352A]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between">
              <h3 className="text-xs uppercase tracking-wider font-semibold text-[#958273]">
                Form Fields ({fields.length})
              </h3>
              <span className="text-xs text-[#958273]">Drag or use arrows to reorder</span>
            </div>

            {fields.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-[#D4C0A5] rounded-md text-sm text-[#958273]">
                Select any field from the left palette to begin building your form.
              </div>
            ) : (
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
              >
                <SortableContext
                  items={fields.map((f) => f.key)}
                  strategy={verticalListSortingStrategy}
                >
                  <div className="space-y-2.5">
                    {fields.map((field, index) => (
                      <SortableFieldRow
                        key={field.key}
                        field={field}
                        selected={field.key === selectedKey}
                        index={index}
                        total={fields.length}
                        onSelect={() => setSelectedKey(field.key)}
                        onMove={(dir) => moveField(index, dir)}
                        onDelete={() => removeField(field.key)}
                      />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
            )}
          </Card>

          {/* Right Field Inspector */}
          <Card className="lg:col-span-4 p-5 space-y-4">
            <h2 className="text-xs uppercase tracking-wider font-semibold text-[#958273]">
              Field Properties
            </h2>
            {!selectedField ? (
              <p className="text-sm text-[#958273] py-6">
                Select a field in the center canvas to configure its label, validation, and options.
              </p>
            ) : (
              <div className="space-y-4">
                <Input
                  label="Field Label"
                  value={selectedField.label}
                  onChange={(e) => updateSelectedField({ label: e.target.value })}
                />
                <Input
                  label="Placeholder"
                  value={selectedField.placeholder ?? ''}
                  onChange={(e) =>
                    updateSelectedField({ placeholder: e.target.value || null })
                  }
                />
                <Input
                  label="Help Text"
                  value={selectedField.helpText ?? ''}
                  onChange={(e) =>
                    updateSelectedField({ helpText: e.target.value || null })
                  }
                />
                <Input
                  label="Default Value"
                  value={selectedField.defaultValue ?? ''}
                  onChange={(e) =>
                    updateSelectedField({ defaultValue: e.target.value || null })
                  }
                />

                <label className="flex items-center gap-2.5 text-sm text-[#34251E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedField.required}
                    onChange={(e) =>
                      updateSelectedField({ required: e.target.checked })
                    }
                    className="accent-[#49352A]"
                  />
                  Required field
                </label>

                {['SHORT_TEXT', 'LONG_TEXT', 'FULL_NAME', 'TABLE_NUMBER', 'ROOM_NUMBER'].includes(
                  selectedField.type,
                ) && (
                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      label="Min Length"
                      type="number"
                      min={0}
                      value={selectedField.config?.minLength ?? ''}
                      onChange={(e) =>
                        updateSelectedField({
                          config: {
                            ...selectedField.config,
                            minLength: e.target.value ? Number(e.target.value) : undefined,
                          },
                        })
                      }
                    />
                    <Input
                      label="Max Length"
                      type="number"
                      min={1}
                      value={selectedField.config?.maxLength ?? ''}
                      onChange={(e) =>
                        updateSelectedField({
                          config: {
                            ...selectedField.config,
                            maxLength: e.target.value ? Number(e.target.value) : undefined,
                          },
                        })
                      }
                    />
                  </div>
                )}

                {['NUMBER', 'GUEST_COUNT'].includes(selectedField.type) && (
                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      label="Min Value"
                      type="number"
                      value={selectedField.config?.min ?? ''}
                      onChange={(e) =>
                        updateSelectedField({
                          config: {
                            ...selectedField.config,
                            min: e.target.value ? Number(e.target.value) : undefined,
                          },
                        })
                      }
                    />
                    <Input
                      label="Max Value"
                      type="number"
                      value={selectedField.config?.max ?? ''}
                      onChange={(e) =>
                        updateSelectedField({
                          config: {
                            ...selectedField.config,
                            max: e.target.value ? Number(e.target.value) : undefined,
                          },
                        })
                      }
                    />
                  </div>
                )}

                {['DROPDOWN', 'RADIO', 'CHECKBOXES', 'MULTIPLE_CHOICE', 'FOOD_PREFERENCE'].includes(
                  selectedField.type,
                ) && (
                  <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-[#34251E]">
                      Options (one per line)
                    </label>
                    <textarea
                      rows={4}
                      value={(selectedField.config?.options ?? []).join('\n')}
                      onChange={(e) =>
                        updateSelectedField({
                          config: {
                            ...selectedField.config,
                            options: e.target.value
                              .split('\n')
                              .map((s) => s.trim())
                              .filter(Boolean),
                          },
                        })
                      }
                      className="w-full bg-white border border-[#D4C0A5] rounded px-3 py-2 text-sm focus:outline-none focus:border-[#49352A]"
                    />
                  </div>
                )}

                <Input
                  label="Validation Pattern (Optional Regex)"
                  placeholder="e.g. ^[A-Z0-9-]+$"
                  value={selectedField.config?.pattern ?? ''}
                  onChange={(e) =>
                    updateSelectedField({
                      config: {
                        ...selectedField.config,
                        pattern: e.target.value || undefined,
                      },
                    })
                  }
                />
              </div>
            )}
          </Card>
        </div>
      )}

      {mode === 'preview' && (
        <div className="max-w-md mx-auto">
          <div className="bg-white border-2 border-[#34251E] rounded-2xl p-6 shadow-sm space-y-5">
            <div className="flex items-center justify-between border-b border-[#E8DCC8] pb-3">
              <div className="flex items-center gap-2 text-xs text-[#958273]">
                <Eye className="w-3.5 h-3.5" />
                Mobile Guest Preview
              </div>
              <Badge tone="neutral">Table 04 (Sample)</Badge>
            </div>
            <div>
              <h2 className="font-editorial text-2xl font-semibold text-[#34251E]">
                {title}
              </h2>
              {description && (
                <p className="text-sm text-[#958273] mt-1">{description}</p>
              )}
            </div>
            <div className="space-y-4">
              {fields.map((field) => (
                <FormFieldRenderer
                  key={field.key}
                  field={field}
                  value={previewAnswers[field.key] ?? field.defaultValue ?? ''}
                  onChange={(val) =>
                    setPreviewAnswers((prev) => ({ ...prev, [field.key]: val }))
                  }
                />
              ))}
            </div>
            <Button className="w-full" disabled>
              Submit Response (Preview)
            </Button>
          </div>
        </div>
      )}

      {mode === 'settings' && (
        <Card className="max-w-2xl p-6 space-y-5">
          <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
            Form Branding &amp; Privacy Settings
          </h2>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-[#34251E]">
              Form Logo (Optional override)
            </label>
            <div className="flex items-center gap-4">
              {form.logoUrl && (
                <img
                  src={resolveApiAssetUrl(form.logoUrl)}
                  alt="Form logo"
                  className="w-12 h-12 rounded object-cover border border-[#D4C0A5]"
                />
              )}
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded border border-[#D4C0A5] text-sm font-medium text-[#34251E] hover:bg-[#F7F3EC] cursor-pointer">
                <Upload className="w-4 h-4" />
                Upload Logo
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleLogoUpload(file);
                  }}
                />
              </label>
            </div>
          </div>

          <Input
            label="Confirmation Message After Submission"
            value={successMessage}
            onChange={(e) => setSuccessMessage(e.target.value)}
          />

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-[#34251E]">
              Guest Privacy Notice
            </label>
            <textarea
              rows={3}
              value={privacyNotice}
              onChange={(e) => setPrivacyNotice(e.target.value)}
              placeholder="Explain briefly how guest feedback and contact details are used..."
              className="w-full bg-white border border-[#D4C0A5] rounded px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#49352A]"
            />
          </div>

          <div className="space-y-3 pt-2">
            <label className="flex items-center gap-2.5 text-sm text-[#34251E] cursor-pointer">
              <input
                type="checkbox"
                checked={requireConsent}
                onChange={(e) => setRequireConsent(e.target.checked)}
                className="accent-[#49352A]"
              />
              Require explicit guest consent checkbox before submission
            </label>
            <label className="flex items-center gap-2.5 text-sm text-[#34251E] cursor-pointer">
              <input
                type="checkbox"
                checked={enableCaptcha}
                onChange={(e) => setEnableCaptcha(e.target.checked)}
                className="accent-[#49352A]"
              />
              Enable lightweight anti-bot verification challenge on public form
            </label>
          </div>

          <Button onClick={() => void saveForm()} disabled={saving}>
            {saving ? 'Saving...' : 'Save Settings'}
          </Button>
        </Card>
      )}
    </div>
  );
}

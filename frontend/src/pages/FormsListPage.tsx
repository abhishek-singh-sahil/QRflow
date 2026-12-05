import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Plus,
  QrCode,
  Pencil,
  Copy,
  Archive,
  ExternalLink,
  Power,
  Trash2,
  Loader2,
} from 'lucide-react';
import { apiRequest, ApiError } from '../services/apiClient';
import { useAuth } from '../hooks/useAuth';
import { Button, Card, Input, Badge, SkeletonCardsGrid } from '../components/ui';
import type { FormRecord } from '../types';

const TEMPLATES = [
  { id: 'RESTAURANT_FEEDBACK', name: 'Restaurant Table Feedback', desc: 'Food, service, cleanliness ratings & dietary preference' },
  { id: 'HOTEL_GUEST', name: 'Hotel Guest Experience', desc: 'Room number, check-in, housekeeping & overall stay' },
  { id: 'HOUSEKEEPING', name: 'Housekeeping & Room Request', desc: 'Room service checklist & preferred time slot' },
  { id: 'CAFE_REVIEW', name: 'Café Quick Review', desc: 'Beverage rating, pastries & recommendation' },
  { id: 'BLANK', name: 'Blank Form', desc: 'Start with an empty canvas and add custom fields' },
] as const;

export default function FormsListPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { activeBusiness } = useAuth();

  const [showCreate, setShowCreate] = useState(searchParams.get('create') === 'true');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [template, setTemplate] = useState<string>('RESTAURANT_FEEDBACK');
  const [creating, setCreating] = useState(false);
  const [busyActionKey, setBusyActionKey] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (searchParams.get('create') === 'true') setShowCreate(true);
  }, [searchParams]);

  const formsQuery = useQuery({
    queryKey: ['forms', activeBusiness?.id],
    queryFn: () => apiRequest<{ forms: FormRecord[] }>('/forms'),
    enabled: Boolean(activeBusiness?.id),
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setCreating(true);
    try {
      const res = await apiRequest<{ form: FormRecord }>('/forms', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description: description || null,
          template,
          category: template,
        }),
      });
      await queryClient.invalidateQueries({ queryKey: ['forms'] });
      setShowCreate(false);
      setSearchParams({});
      navigate(`/forms/${res.form.id}/builder`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to create form');
    } finally {
      setCreating(false);
    }
  };

  const runAction = async (key: string, path: string, method = 'POST') => {
    setBusyActionKey(key);
    try {
      await apiRequest(path, { method });
      await queryClient.invalidateQueries({ queryKey: ['forms'] });
    } finally {
      setBusyActionKey(null);
    }
  };

  if (formsQuery.isLoading) {
    return <SkeletonCardsGrid count={4} />;
  }

  const forms = formsQuery.data?.forms ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#D4C0A5] pb-4">
        <div>
          <h1 className="font-editorial text-3xl font-semibold text-[#34251E]">
            Forms &amp; QR Codes
          </h1>
          <p className="text-sm text-[#958273] mt-0.5">
            Build mobile-first forms, publish them, and generate table or room QR cards.
          </p>
        </div>
        <Button onClick={() => setShowCreate(true)}>
          <Plus className="w-4 h-4" />
          New Form
        </Button>
      </div>

      {showCreate && (
        <Card className="p-6 space-y-5 border-[#49352A]">
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-xl font-semibold text-[#34251E]">
              Create a New Form
            </h2>
            <button
              type="button"
              onClick={() => {
                setShowCreate(false);
                setSearchParams({});
              }}
              className="text-xs text-[#958273] hover:text-[#34251E]"
            >
              Cancel
            </button>
          </div>

          {error && (
            <div className="p-3 rounded border border-[#B94A48]/40 bg-[#B94A48]/10 text-sm text-[#B94A48]">
              {error}
            </div>
          )}

          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <Input
                label="Form Title"
                required
                placeholder="e.g. Dining Room Guest Feedback"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <Input
                label="Short Description"
                placeholder="Shown beneath the form heading"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <label className="block text-sm font-medium text-[#34251E]">
                Starter Template
              </label>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {TEMPLATES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTemplate(t.id)}
                    className={`p-3.5 rounded-md border text-left transition-colors cursor-pointer ${
                      template === t.id
                        ? 'border-[#49352A] bg-[#E8DCC8]/50'
                        : 'border-[#D4C0A5] bg-white hover:bg-[#F7F3EC]'
                    }`}
                  >
                    <p className="text-sm font-semibold text-[#34251E]">{t.name}</p>
                    <p className="text-xs text-[#958273] mt-1">{t.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button type="submit" loading={creating} loadingText="Creating...">
                Create &amp; Open Builder
              </Button>
            </div>
          </form>
        </Card>
      )}

      {forms.length === 0 ? (
        <Card className="p-12 text-center space-y-3">
          <p className="font-editorial text-xl text-[#34251E]">No forms created yet</p>
          <p className="text-sm text-[#958273] max-w-md mx-auto">
            Choose a restaurant or hotel template to launch your first QR feedback form in seconds.
          </p>
          <Button onClick={() => setShowCreate(true)}>Create First Form</Button>
        </Card>
      ) : (
        <div className="grid md:grid-cols-2 gap-5">
          {forms.map((form) => (
            <Card key={form.id} className="p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-editorial text-xl font-semibold text-[#34251E]">
                      {form.title}
                    </h3>
                    {form.description && (
                      <p className="text-xs text-[#958273] mt-0.5 line-clamp-2">
                        {form.description}
                      </p>
                    )}
                  </div>
                  <Badge
                    tone={
                      form.status === 'PUBLISHED'
                        ? 'success'
                        : form.status === 'INACTIVE'
                          ? 'warning'
                          : 'neutral'
                    }
                  >
                    {form.status}
                  </Badge>
                </div>

                <div className="flex flex-wrap gap-3 text-xs text-[#958273] pt-1">
                  <span>{form._count?.fields ?? 0} fields</span>
                  <span>·</span>
                  <span>{form._count?.submissions ?? 0} submissions</span>
                  <span>·</span>
                  <span>{form._count?.qrCodes ?? 0} QR codes</span>
                  {form.spreadsheetConnection && (
                    <>
                      <span>·</span>
                      <span className="text-[#47785B] font-medium">
                        Sheets: {form.spreadsheetConnection.spreadsheetTitle}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E8DCC8]">
                <div className="flex flex-wrap gap-2">
                  <Link to={`/forms/${form.id}/builder`}>
                    <Button size="sm" variant="primary">
                      <Pencil className="w-3.5 h-3.5" />
                      Builder
                    </Button>
                  </Link>
                  <Link to={`/forms/${form.id}/qr`}>
                    <Button size="sm" variant="secondary">
                      <QrCode className="w-3.5 h-3.5" />
                      QR Studio
                    </Button>
                  </Link>
                  {form.status === 'PUBLISHED' && (
                    <a
                      href={`/f/${form.publicId}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border border-[#D4C0A5] text-[#34251E] hover:bg-[#F7F3EC]"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open
                    </a>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={busyActionKey !== null}
                    title={form.status === 'PUBLISHED' ? 'Deactivate' : 'Publish'}
                    onClick={() =>
                      void runAction(
                        `${form.id}:toggle`,
                        `/forms/${form.id}/${form.status === 'PUBLISHED' ? 'deactivate' : 'publish'}`,
                      )
                    }
                    className="p-2 rounded text-[#49352A] hover:bg-[#F7F3EC] cursor-pointer disabled:opacity-50"
                  >
                    {busyActionKey === `${form.id}:toggle` ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Power className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={busyActionKey !== null}
                    title="Duplicate form"
                    onClick={() => void runAction(`${form.id}:dup`, `/forms/${form.id}/duplicate`)}
                    className="p-2 rounded text-[#49352A] hover:bg-[#F7F3EC] cursor-pointer disabled:opacity-50"
                  >
                    {busyActionKey === `${form.id}:dup` ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={busyActionKey !== null}
                    title="Archive form"
                    onClick={() => void runAction(`${form.id}:arch`, `/forms/${form.id}/archive`)}
                    className="p-2 rounded text-[#958273] hover:text-[#B94A48] hover:bg-[#F7F3EC] cursor-pointer disabled:opacity-50"
                  >
                    {busyActionKey === `${form.id}:arch` ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Archive className="w-4 h-4" />
                    )}
                  </button>
                  {activeBusiness?.role === 'OWNER' && (
                    <button
                      type="button"
                      disabled={busyActionKey !== null}
                      title="Delete form"
                      onClick={() => {
                        if (window.confirm('Permanently delete this form and its submissions?')) {
                          void runAction(`${form.id}:del`, `/forms/${form.id}`, 'DELETE');
                        }
                      }}
                      className="p-2 rounded text-[#958273] hover:text-[#B94A48] hover:bg-[#F7F3EC] cursor-pointer disabled:opacity-50"
                    >
                      {busyActionKey === `${form.id}:del` ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

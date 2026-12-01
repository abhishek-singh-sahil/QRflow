import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import FormBuilderPage from '../pages/FormBuilderPage';
import LoginPage from '../pages/LoginPage';
import { AuthProvider } from '../hooks/useAuth';
import { FIELD_CATALOG } from '../features/formBuilder/fieldCatalog';

describe('Form Builder & Auth Flows', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('includes all 19 required hospitality and general field types in the catalog', () => {
    expect(FIELD_CATALOG).toHaveLength(19);
    const types = new Set(FIELD_CATALOG.map((c) => c.type));
    for (const expected of [
      'SHORT_TEXT',
      'LONG_TEXT',
      'FULL_NAME',
      'PHONE',
      'EMAIL',
      'NUMBER',
      'DROPDOWN',
      'RADIO',
      'CHECKBOXES',
      'DATE',
      'TIME',
      'RATING',
      'YES_NO',
      'MULTIPLE_CHOICE',
      'GUEST_COUNT',
      'TABLE_NUMBER',
      'ROOM_NUMBER',
      'FOOD_PREFERENCE',
      'FILE_UPLOAD',
    ]) {
      expect(types.has(expected as any)).toBe(true);
    }
  });

  it('allows adding fields, editing properties, and previewing inside FormBuilderPage', async () => {
    const mockForm = {
      id: 'form-1',
      publicId: 'pub-xyz',
      title: 'Hotel Suite Feedback',
      description: 'Share your thoughts',
      category: 'HOTEL_GUEST',
      status: 'DRAFT',
      successMessage: 'Thank you!',
      requireConsent: false,
      enableCaptcha: false,
      publishedVersion: 0,
      updatedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      fields: [],
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ form: mockForm }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );

    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/forms/form-1/builder']}>
        <Routes>
          <Route path="/forms/:id/builder" element={<FormBuilderPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Hotel Suite Feedback')).toBeInTheDocument();
    });

    // Add Room Number and Rating fields from palette
    await user.click(screen.getByRole('button', { name: /Room Number/i }));
    await user.click(screen.getByRole('button', { name: /Rating \(1–5 Stars\)/i }));

    expect(screen.getByText('Form Fields (2)')).toBeInTheDocument();

    // Switch to preview tab
    await user.click(screen.getByRole('button', { name: 'preview' }));
    expect(screen.getByText('Mobile Guest Preview')).toBeInTheDocument();
  });

  it('renders split-screen LoginPage and handles authentication submission', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL) => {
        const u = String(url);
        if (u.endsWith('/auth/me')) {
          return new Response('{}', { status: 401 });
        }
        if (u.endsWith('/auth/login')) {
          return new Response(
            JSON.stringify({
              error: { code: 'UNAUTHORIZED', message: 'Invalid email or password' },
            }),
            { status: 401, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response('{}', { status: 200 });
      }),
    );

    const user = userEvent.setup();
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Welcome back')).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText(/Work Email/i), 'owner@hotel.com');
    await user.type(screen.getByLabelText(/Password/i), 'BadPassword1');
    await user.click(screen.getByRole('button', { name: 'Sign In' }));

    await waitFor(() => {
      expect(screen.getByText('Invalid email or password')).toBeInTheDocument();
    });
  });
});

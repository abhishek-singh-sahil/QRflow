import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import PublicFormPage from '../pages/PublicFormPage';

describe('PublicFormPage (Mobile Guest Experience & Validation)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('loads public form with location badge, validates required fields, and submits idempotently', async () => {
    const fetchMock = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.includes('/public/forms/pub123') && (!init || !init.method || init.method === 'GET')) {
        return new Response(
          JSON.stringify({
            form: {
              publicId: 'pub123',
              title: 'Dinner Feedback',
              description: 'Tell us how your meal was.',
              successMessage: 'Thank you for dining with us!',
              privacyNotice: 'We respect your privacy.',
              requireConsent: true,
              consentLabel: 'I consent to share feedback.',
              enableCaptcha: false,
              business: {
                name: 'The Heritage Bistro',
                logoUrl: null,
                brandColor: '#49352A',
                accentColor: '#E8DCC8',
              },
              locationLabel: 'Table 04',
              fields: [
                {
                  key: 'table_number',
                  type: 'TABLE_NUMBER',
                  label: 'Table Number',
                  required: false,
                  order: 0,
                  config: {},
                },
                {
                  key: 'food_rating',
                  type: 'RATING',
                  label: 'Food Quality',
                  required: true,
                  order: 1,
                  config: {},
                },
                {
                  key: 'suggestions',
                  type: 'LONG_TEXT',
                  label: 'Comments',
                  required: false,
                  order: 2,
                  config: {},
                },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (urlStr.includes('/public/forms/pub123/submit')) {
        return new Response(
          JSON.stringify({
            submissionId: 'sub-001',
            duplicate: false,
            successMessage: 'Thank you for dining with us!',
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      }

      return new Response('{}', { status: 404 });
    });

    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/f/pub123?qr=tok04']}>
        <Routes>
          <Route path="/f/:publicId" element={<PublicFormPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Dinner Feedback')).toBeInTheDocument();
    });

    expect(screen.getByText('Table 04')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Table 04')).toBeInTheDocument();

    // Attempt submit without consent or rating -> shows validation error
    await user.click(screen.getByRole('button', { name: 'Submit Feedback' }));
    expect(screen.getByText('Please confirm your consent before submitting.')).toBeInTheDocument();

    // Select consent & submit without required rating -> shows field error
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Submit Feedback' }));
    expect(screen.getByText('Food Quality is required')).toBeInTheDocument();

    // Click 5 stars & submit
    await user.click(screen.getByRole('button', { name: '5 stars' }));
    await user.click(screen.getByRole('button', { name: 'Submit Feedback' }));

    await waitFor(() => {
      expect(screen.getByText('Thank You')).toBeInTheDocument();
      expect(screen.getByText('Thank you for dining with us!')).toBeInTheDocument();
    });

    const submitCall = fetchMock.mock.calls.find(([u]) => String(u).includes('/submit'));
    expect(submitCall).toBeDefined();
    const headers = submitCall?.[1]?.headers as Record<string, string>;
    expect(headers['X-Idempotency-Key']).toBeTruthy();
  });
});

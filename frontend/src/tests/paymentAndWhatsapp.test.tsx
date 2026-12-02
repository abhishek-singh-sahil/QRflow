import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import PublicPaymentPage from '../pages/PublicPaymentPage';
import PublicWhatsAppPage from '../pages/PublicWhatsAppPage';

describe('Public QR Payment & WhatsApp Pages', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders PublicPaymentPage with fixed entry fee, validates inputs, and returns UPI intent on Pay Now', async () => {
    const fetchMock = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      const u = String(url);
      if (u.includes('/public/payments/entry-150') && (!init || !init.method || init.method === 'GET')) {
        return new Response(
          JSON.stringify({
            payment: {
              publicSlug: 'entry-150',
              businessName: 'Club Heritage',
              entryFeeAmount: 150,
              pageHeading: 'Entry Fee Payment',
              pageDescription: 'Pay directly via any UPI app.',
              brandColor: '#49352A',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (u.includes('/public/payments/entry-150/submit')) {
        return new Response(
          JSON.stringify({
            submissionId: 'sub-pay-1',
            referenceId: 'ENT-20261202-A1B2C3',
            entryAmount: 150,
            paymentStatus: 'Pending Manual Verification',
            upiIntentUrl: 'upi://pay?pa=club@okaxis&pn=Club+Heritage&am=150&cu=INR',
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('{}', { status: 404 });
    });

    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/pay/entry-150?t=tok1']}>
        <Routes>
          <Route path="/pay/:slug" element={<PublicPaymentPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Entry Fee Payment')).toBeInTheDocument();
    });
    expect(screen.getByText('150')).toBeInTheDocument();

    // Validation check
    await user.click(screen.getByRole('button', { name: /Pay Now/i }));
    expect(screen.getByText('Please enter your full name')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Customer Name/i), 'Riya Sen');
    await user.type(screen.getByLabelText(/Mobile Number/i), '9876543210');
    await user.click(screen.getByRole('button', { name: /Pay Now/i }));

    await waitFor(() => {
      expect(screen.getByText('Complete UPI Payment')).toBeInTheDocument();
      expect(screen.getByText('ENT-20261202-A1B2C3')).toBeInTheDocument();
      expect(screen.getByText(/Details saved — opening your UPI app now/i)).toBeInTheDocument();
    });

    const upiLink = screen.getByRole('link', { name: /Open UPI App to Pay ₹150/i });
    expect(upiLink).toHaveAttribute('href', expect.stringContaining('upi://pay?'));
  });

  it('renders PublicWhatsAppPage with prefilled message and wa.me action link', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            whatsapp: {
              publicSlug: 'wa-spice',
              businessName: 'Spice Garden',
              defaultMessage: 'Hello, I visited your business and would like to connect with you.',
              waMeUrl: 'https://wa.me/919876543210?text=Hello',
              brandColor: '#49352A',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    render(
      <MemoryRouter initialEntries={['/wa/wa-spice']}>
        <Routes>
          <Route path="/wa/:slug" element={<PublicWhatsAppPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Connect on WhatsApp')).toBeInTheDocument();
    });
    const link = screen.getByRole('link', { name: /Open WhatsApp & Send/i });
    expect(link).toHaveAttribute('href', 'https://wa.me/919876543210?text=Hello');
  });
});

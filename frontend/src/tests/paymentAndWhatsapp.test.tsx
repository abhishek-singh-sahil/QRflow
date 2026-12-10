import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import PublicWhatsAppPage from '../pages/PublicWhatsAppPage';
import PublicRoomAssistantPage from '../pages/PublicRoomAssistantPage';

describe('Public WhatsApp & Room Assistant Pages', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders PublicRoomAssistantPage and submits a room service request', async () => {
    const fetchMock = vi.fn(async (url: RequestInfo | URL) => {
      const u = String(url);
      if (u.endsWith('/verify')) {
        return new Response(JSON.stringify({ verified: true, verifyToken: 'signed.tok' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (u.endsWith('/query')) {
        return new Response(JSON.stringify({ item: { id: 'q1' } }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify({
          checkedIn: true,
          requiresPhoneVerification: true,
          business: { id: 'biz123456789012', name: 'Motel Divine', category: 'HOTEL' },
          location: { id: 'loc1', name: 'Room 203', code: 'room-203', locationType: 'ROOM' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/room/tok_unguessable_203']}>
        <Routes>
          <Route path="/room/:token" element={<PublicRoomAssistantPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Motel Divine')).toBeInTheDocument();
      expect(screen.getByText('ROOM 203')).toBeInTheDocument();
      expect(screen.getByLabelText(/Last 4 digits of phone number/i)).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText(/Last 4 digits of phone number/i), '3210');
    await user.click(screen.getByRole('button', { name: /Verify & Open/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Room Service/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Room Service/i }));

    await waitFor(() => {
      expect(screen.getByText(/Sent to reception \(Room Service\)/i)).toBeInTheDocument();
    });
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

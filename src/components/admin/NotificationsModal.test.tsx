import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import NotificationsModal from './NotificationsModal';

const NOTIFICATIONS = [
  { id: 7, type: 'new_quote_request', message: 'Demande de devis de Dominique Test', related_id: 1, is_read: false, created_at: '2026-12-01 10:00:00' },
  { id: 6, type: 'quote_accepted', message: 'Devis DEV-2026-00001 accepté', related_id: 4, is_read: true, created_at: '2026-12-01 09:00:00' },
  { id: 5, type: 'system', message: 'Maintenance', related_id: null, is_read: true, created_at: '2026-12-01 08:00:00' },
];

describe('NotificationsModal', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (_url: string, init?: RequestInit) =>
      new Response(JSON.stringify(init?.method === 'PUT' ? { success: true } : { notifications: NOTIFICATIONS, unread_count: 1 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('titles each notification with its section, and opens that section when clicked', async () => {
    const onClose = vi.fn();
    const navigate = vi.fn();
    window.addEventListener('navigate-dashboard', navigate);
    render(<NotificationsModal isOpen onClose={onClose} />);

    await screen.findByText('Demande de devis de Dominique Test');
    expect(screen.getByRole('heading', { name: 'Demandes de devis' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Gestion des commandes' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Notification' })).toBeInTheDocument();

    fireEvent.click(screen.getByText('Demande de devis de Dominique Test'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith('/api/admin/notifications', expect.objectContaining({ method: 'PUT', body: JSON.stringify({ notification_id: 7, mark_as_read: true }) }));
    expect((navigate.mock.calls[0][0] as CustomEvent).detail).toBe('leads');
    window.removeEventListener('navigate-dashboard', navigate);
  });

  it('stays open on a notification that belongs to no section', async () => {
    const onClose = vi.fn();
    render(<NotificationsModal isOpen onClose={onClose} />);
    fireEvent.click(await screen.findByText('Maintenance'));
    await new Promise((r) => setTimeout(r, 20));
    expect(onClose).not.toHaveBeenCalled();
  });
});

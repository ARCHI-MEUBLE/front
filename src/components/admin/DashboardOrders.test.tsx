import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }));

import { DashboardOrders } from './DashboardOrders';

const order = (n: number, status = 'pending') => ({
  id: String(n),
  order_number: `ORD-2026-${String(n).padStart(6, '0')}`,
  customer_name: `Client ${n}`,
  customer_email: `client${n}@example.com`,
  status,
  total: 1000 + n,
  shipping_address: '',
  payment_method: 'card',
  payment_status: 'pending',
  created_at: '2026-12-01 10:00:00',
});

// Le back renvoie 100 commandes au plus par appel, et des compteurs portant sur toutes les commandes
const STATS = { pending: 7, confirmed: 1, in_production: 3, shipped: 2, delivered: 0, cancelled: 0 };
const ALL = Array.from({ length: 150 }, (_, i) => order(i + 1));

describe('DashboardOrders', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (input: string) => {
      const url = new URL(input, 'http://localhost');
      let body: unknown = {};
      if (url.pathname === '/api/admin/orders') {
        const status = url.searchParams.get('status');
        const limit = Number(url.searchParams.get('limit'));
        const offset = Number(url.searchParams.get('offset'));
        const rows = status ? [order(900, status)] : ALL;
        body = { orders: rows.slice(offset, offset + limit), total: rows.length, stats: STATS };
      }
      return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  const card = (label: string) => screen.getAllByText(label).map((el) => el.closest('[data-slot=card]')).find(Boolean) as HTMLElement;

  it('loads every page of orders, not only the first 100', async () => {
    render(<DashboardOrders />);
    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(151));
    const orderCalls = fetchMock.mock.calls.map(([u]) => u as string).filter((u) => u.startsWith('/api/admin/orders'));
    expect(orderCalls).toEqual(['/api/admin/orders?limit=100&offset=0', '/api/admin/orders?limit=100&offset=100']);
    expect(screen.getByText('#ORD-2026-000150')).toBeInTheDocument();
  });

  it('counts all orders in the top cards, whatever the status filter', async () => {
    render(<DashboardOrders />);
    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(151));
    expect(within(card('Aucun paiement reçu')).getByText('7')).toBeInTheDocument();
    expect(within(card('En cours de fabrication')).getByText('3')).toBeInTheDocument();

    fireEvent.mouseDown(screen.getByRole('tab', { name: /Confirmée/ }), { button: 0 });
    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(2));
    expect(fetchMock).toHaveBeenCalledWith('/api/admin/orders?limit=100&offset=0&status=confirmed', expect.anything());
    expect(within(card('Aucun paiement reçu')).getByText('7')).toBeInTheDocument();
    expect(within(card('Chez le transporteur')).getByText('2')).toBeInTheDocument();
  });
});

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }));

import { DashboardConfigs } from './DashboardConfigs';

const config = (id: number, status: string) => ({
  id,
  name: `Meuble ${id}`,
  customer_email: `client${id}@example.com`,
  customer_first_name: 'Camille',
  customer_last_name: `Test${id}`,
  model_name: 'Buffet',
  model_id: 1,
  price: 1200,
  created_at: '2026-12-01 10:00:00',
  status,
  prompt: 'M1(1800,450,900)',
});

const CONFIGS = [config(1, 'en_commande'), config(2, 'en_attente_validation'), ...Array.from({ length: 205 }, (_, i) => config(10 + i, 'validee'))];

describe('DashboardConfigs', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (input: string, init?: RequestInit) => {
      const url = new URL(input, 'http://localhost');
      let body: unknown = {};
      if (url.pathname === '/api/admin/configurations' && url.searchParams.has('id')) {
        body = { configuration: CONFIGS.find((c) => c.id === Number(url.searchParams.get('id'))) };
      } else if (url.pathname === '/api/admin/configurations') {
        const limit = Number(url.searchParams.get('limit'));
        const offset = Number(url.searchParams.get('offset'));
        body = { configurations: CONFIGS.slice(offset, offset + limit), total: CONFIGS.length };
      } else if (url.pathname === '/api/admin/create-order-from-config' && init?.method === 'POST') {
        body = { success: false, error: 'Aucun client associé à cette configuration' };
      }
      return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  const rowOf = (id: number) => screen.getByText(`#${id}`).closest('tr') as HTMLElement;
  // Fenêtre (panneau « Détails » ou confirmation) qui contient ce texte. Une recherche par rôle dans toute la page
  // (207 lignes) prend plusieurs secondes sous jsdom et faisait dépasser le délai des tests : on cherche dans la
  // fenêtre seule.
  const dialogWith = async (text: string | RegExp) =>
    (await screen.findByText(text)).closest('[role="dialog"]') as HTMLElement;

  it('loads every configuration page by page', async () => {
    render(<DashboardConfigs />);
    await screen.findByText('207 résultats');
    const calls = fetchMock.mock.calls.map(([u]) => u as string);
    expect(calls).toEqual(['/api/admin/configurations?limit=200&offset=0', '/api/admin/configurations?limit=200&offset=200']);
  });

  it('never offers to change the status of an ordered configuration nor to order it again', async () => {
    render(<DashboardConfigs />);
    await screen.findByText('207 résultats');
    expect(within(rowOf(1)).queryByRole('button', { name: /Créer/ })).toBeNull();
    expect(within(rowOf(2)).getByRole('button', { name: /Créer/ })).toBeInTheDocument();

    fireEvent.click(within(rowOf(1)).getByRole('button', { name: /Détails/ }));
    const panel = await dialogWith(/Une commande existe pour ce meuble/);
    expect(panel).toBeInTheDocument();
    expect(within(panel).queryByRole('button', { name: 'Validée' })).toBeNull();
    expect(within(panel).queryByRole('button', { name: 'En commande' })).toBeNull();
  });

  it('offers only the manual statuses, with what each one means', async () => {
    render(<DashboardConfigs />);
    await screen.findByText('207 résultats');
    fireEvent.click(within(rowOf(2)).getByRole('button', { name: /Détails/ }));
    const panel = await dialogWith(/il ne peut pas encore la commander depuis son panier/);
    expect(within(panel).getByRole('button', { name: 'En attente' })).toBeDisabled();
    expect(within(panel).getByRole('button', { name: 'Validée' })).toBeEnabled();
    expect(within(panel).getByRole('button', { name: 'Annulée' })).toBeEnabled();
    expect(within(panel).queryByRole('button', { name: 'En commande' })).toBeNull();
  });

  it('asks for confirmation in a dialog before creating the order, and shows the server error there', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm');
    render(<DashboardConfigs />);
    await screen.findByText('207 résultats');
    fireEvent.click(within(rowOf(2)).getByRole('button', { name: /Créer/ }));

    const dialog = await dialogWith('Créer la commande ?');
    expect(dialog).not.toBeNull();
    expect(within(dialog).getByText(/Meuble 2, pour Camille Test2/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Créer la commande' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Aucun client associé à cette configuration');
    expect(fetchMock).toHaveBeenCalledWith('/api/admin/create-order-from-config', expect.objectContaining({ body: JSON.stringify({ configuration_id: 2 }) }));
    expect(confirmSpy).not.toHaveBeenCalled();
  });
});

import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Page /order-confirmation/[orderId] affichée pour de vrai, avec la commande renvoyée par le backend simulé : le
// bandeau, le bouton de paiement et le statut doivent suivre l'état réel de la commande.

vi.mock('next/router', () => ({ useRouter: () => ({ query: { orderId: '7' }, push: vi.fn(), isReady: true }) }));
vi.mock('next/dynamic', () => ({ default: () => () => null }));
vi.mock('@/components/Header', () => ({ Header: () => null }));
vi.mock('@/context/CustomerContext', () => ({
  useCustomer: () => ({ customer: { email: 'camille@example.com' }, isLoading: false, requireIdentity: vi.fn() }),
}));
vi.mock('@/lib/handleModelsApi', () => ({ handleModelsApi: { listPublic: () => Promise.resolve([]) } }));

import OrderConfirmationPage from '../../pages/order-confirmation/[orderId]';

const BASE = {
  id: 7,
  order_number: 'ORD-2026-000007',
  total: 942.4,
  status: 'pending',
  shipping_address: '1 rue des Tests, 59000 Lille',
  payment_method: 'stripe',
  payment_status: 'pending',
  payment_strategy: 'full',
  created_at: '2026-12-01T10:00:00Z',
  items: [],
  samples: [],
  catalogue_items: [],
  facade_items: [],
};
const FURNITURE = [{ id: 1, configuration_id: 3, quantity: 1, unit_price: 942.4, total_price: 942.4, name: 'Buffet', config_data: '{}' }];
const SHOP = [{ id: 1, catalogue_item_id: 2, name: 'Poignée', quantity: 4, unit_price: 235.6, total_price: 942.4 }];

let sentConfirmation = false;
const showOrder = (order: Record<string, unknown>) => {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      if (url.includes('send-confirmation')) sentConfirmation = true;
      const body = url.includes('orders/list.php') ? { order } : { success: true };
      return Promise.resolve(new Response(JSON.stringify(body)));
    })
  );
  render(<OrderConfirmationPage />);
};
const text = (value: string) => new RegExp(value.replace(/ /g, '[\\s\\u00a0\\u202f]'));

beforeEach(() => {
  sentConfirmation = false;
});
afterEach(() => vi.unstubAllGlobals());

describe('page de commande', () => {
  it("meuble sur mesure pas encore validé : « Commande reçue », pas de paiement possible", async () => {
    showOrder({ ...BASE, items: FURNITURE });
    expect(await screen.findByRole('heading', { name: 'Commande reçue' })).toBeInTheDocument();
    expect(screen.getByText('En attente de validation')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Payer/ })).not.toBeInTheDocument();
    expect(screen.getByText('Validée par l’atelier')).toBeInTheDocument();
    expect(screen.queryByText('Commande confirmée !')).not.toBeInTheDocument();
    expect(sentConfirmation).toBe(true);
  });

  it('commande de la boutique non payée : bouton de paiement vers le checkout de cette commande', async () => {
    showOrder({ ...BASE, catalogue_items: SHOP });
    expect(await screen.findByRole('heading', { name: 'Commande enregistrée' })).toBeInTheDocument();
    const pay = screen.getByRole('link', { name: text('Payer ma commande : 942,40 €') });
    expect(pay).toHaveAttribute('href', '/checkout?order_id=7');
    expect(screen.getByText('En attente de paiement')).toBeInTheDocument();
    expect(screen.getByText('Total')).toBeInTheDocument();
    expect(screen.queryByText('Total payé')).not.toBeInTheDocument();
  });

  it("meuble validé, acompte reçu : « Acompte reçu » et bouton pour payer le solde", async () => {
    showOrder({
      ...BASE,
      items: FURNITURE,
      status: 'confirmed',
      payment_status: 'partially_paid',
      payment_strategy: 'deposit',
      deposit_amount: '621.00',
      remaining_amount: '1449.00',
      deposit_payment_status: 'paid',
      balance_payment_status: 'pending',
      total: 2070,
    });
    expect(await screen.findByRole('heading', { name: 'Acompte reçu' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: text('Payer le solde : 1 449 €') })).toHaveAttribute('href', '/checkout?order_id=7');
    expect(screen.getByText('Acompte payé', { selector: 'span.inline-flex' })).toBeInTheDocument();
  });

  it('commande payée et expédiée : suivi à jour, plus rien à payer', async () => {
    showOrder({ ...BASE, catalogue_items: SHOP, status: 'shipped', payment_status: 'paid' });
    expect(await screen.findByRole('heading', { name: 'Commande expédiée' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Payer/ })).not.toBeInTheDocument();
    expect(screen.getByText('Total payé')).toBeInTheDocument();
    expect(screen.getByText('en route')).toBeInTheDocument();
  });

  it('commande annulée : bandeau « Commande annulée », sans suivi ni paiement', async () => {
    showOrder({ ...BASE, catalogue_items: SHOP, status: 'cancelled' });
    expect(await screen.findByRole('heading', { name: 'Commande annulée' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Payer/ })).not.toBeInTheDocument();
    expect(screen.queryByText('Suivi de votre commande')).not.toBeInTheDocument();
  });
});

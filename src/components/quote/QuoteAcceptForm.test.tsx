import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PublicQuote } from '@/lib/quoteApi';

const { api, push } = vi.hoisted(() => ({ api: { accept: vi.fn() }, push: vi.fn() }));

vi.mock('@/lib/quoteApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/quoteApi')>()),
  quotePublicApi: api,
}));
vi.mock('next/router', () => ({ useRouter: () => ({ push }) }));

import { QuoteAcceptForm } from './QuoteAcceptForm';

const TOKEN = 'a'.repeat(48);
const DATA = {
  quote: {
    number: 'DEV-2026-00002',
    totals: { ht: 1650, vat: 330, ttc: 1980 },
    schedule: [
      { label: "Acompte de 30 % à l'acceptation du devis", amount: 594, type: 'deposit' },
      { label: 'Solde avant la livraison', amount: 1386, type: 'balance' },
    ],
  },
  customer: { first_name: 'Camille', last_name: 'Exemple', email: 'camille@example.com', phone: '' },
} as unknown as PublicQuote;

describe('QuoteAcceptForm', () => {
  beforeEach(() => vi.clearAllMocks());

  it('needs the address, the signature and the terms, then sends the customer to the payment', async () => {
    api.accept.mockResolvedValue({ payment_token: 'pay123', already_accepted: false });
    render(<QuoteAcceptForm token={TOKEN} data={DATA} onAccepted={vi.fn()} />);
    const submit = screen.getByRole('button', { name: /^Accepter et payer l'acompte de 594\s€$/ });

    fireEvent.click(submit);
    expect(screen.getByRole('alert')).toHaveTextContent('adresse');
    fireEvent.change(screen.getByLabelText('Adresse de facturation'), { target: { value: '12 rue de Lille, 59000 Lille' } });
    fireEvent.change(screen.getByLabelText('Signature : tapez votre nom complet'), { target: { value: 'Camille Exemple' } });
    fireEvent.click(submit);
    expect(screen.getByRole('alert')).toHaveTextContent('Cochez la case');
    expect(api.accept).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('checkbox', { name: /Bon pour accord/ }));
    fireEvent.click(submit);

    await waitFor(() => expect(push).toHaveBeenCalledWith('/paiement/pay123'));
    expect(api.accept).toHaveBeenCalledWith(TOKEN, {
      first_name: 'Camille',
      last_name: 'Exemple',
      phone: undefined,
      billing_address: '12 rue de Lille, 59000 Lille',
      shipping_address: undefined,
      signature: 'Camille Exemple',
      accept_terms: true,
    });
  });

  it('starts from the addresses given with the request', () => {
    const customer = { ...DATA.customer, address: '12 rue de Lille, 59000 Lille', installation_address: 'Berck' };
    render(<QuoteAcceptForm token={TOKEN} data={{ ...DATA, customer }} onAccepted={vi.fn()} />);

    expect(screen.getByLabelText('Adresse de facturation')).toHaveValue('12 rue de Lille, 59000 Lille');
    expect(screen.getByRole('checkbox', { name: 'Livrer à une autre adresse' })).toBeChecked();
    expect(screen.getByLabelText('Adresse de livraison')).toHaveValue('Berck');
  });
});

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RequestDetail } from '@/lib/quoteApi';

const { api, toast } = vi.hoisted(() => ({
  api: { issue: vi.fn(), preview: vi.fn() },
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('@/lib/quoteApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/quoteApi')>()),
  quoteAdminApi: api,
}));
vi.mock('react-hot-toast', () => ({ default: toast }));

import { QuoteEditorDialog } from './QuoteEditorDialog';

const DETAIL = {
  request: { id: 7, first_name: 'Camille', last_name: 'Exemple', email: 'camille@example.com', status: 'new' },
  furniture: { name: 'Buffet', designation: 'Buffet — meuble sur mesure, 1800 × 450 × 900 mm (L × P × H)' },
  quotes: [],
  defaults: { furniture_name: 'Buffet', price: 1990.4, shipping_amount: 80, deposit_percentage: 30, valid_days: 30 },
} as unknown as RequestDetail;

describe('QuoteEditorDialog', () => {
  beforeEach(() => vi.clearAllMocks());

  it('starts from the configurator estimate and shows what the customer will pay', () => {
    render(<QuoteEditorDialog open detail={DETAIL} onOpenChange={vi.fn()} onIssued={vi.fn()} />);

    expect(screen.getByLabelText('Prix du meuble TTC (€)')).toHaveValue('1990');
    expect(screen.getByText('2 070 €')).toBeInTheDocument();
    expect(screen.getByText("Acompte de 30 % à l'acceptation du devis")).toBeInTheDocument();
    expect(screen.getByText('621 €')).toBeInTheDocument();
    expect(screen.getByText('1 449 €')).toBeInTheDocument();
  });

  it('needs a lead time, then sends the quote and reports the e-mail', async () => {
    api.issue.mockResolvedValue({ quote: { number: 'DEV-2026-00001' }, email_sent: true, email_to: 'camille@example.com' });
    const onIssued = vi.fn();
    const onOpenChange = vi.fn();
    render(<QuoteEditorDialog open detail={DETAIL} onOpenChange={onOpenChange} onIssued={onIssued} />);

    fireEvent.click(screen.getByRole('button', { name: /Envoyer le devis/ }));
    expect(screen.getByRole('alert')).toHaveTextContent('délai');
    expect(api.issue).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Délai de fabrication et de livraison'), { target: { value: '6 à 8 semaines' } });
    fireEvent.change(screen.getByLabelText('Acompte (%)'), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: /Envoyer le devis/ }));

    await waitFor(() => expect(onIssued).toHaveBeenCalled());
    expect(api.issue).toHaveBeenCalledWith({
      request_id: 7,
      furniture_name: 'Buffet',
      designation: undefined,
      share: undefined,
      price: 1990,
      shipping_amount: 80,
      deposit_percentage: 0,
      lead_time: '6 à 8 semaines',
      valid_days: 30,
      message: undefined,
    });
    expect(toast.success).toHaveBeenCalledWith('Devis DEV-2026-00001 envoyé à camille@example.com');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

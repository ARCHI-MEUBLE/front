import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { api } = vi.hoisted(() => ({
  api: { previewShare: vi.fn(), createFromShare: vi.fn(), emailsTo: vi.fn() },
}));

vi.mock('@/lib/orderAdminApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/orderAdminApi')>()),
  orderAdminApi: api,
}));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }));

import { OrderEmailsCard } from './OrderEmailsCard';
import { OrderFromRequestDialog } from './OrderFromRequestDialog';

const LINK = 'http://localhost:3000/configurator/1?partage=mzR9hmEe';
const PREVIEW = {
  code: 'mzR9hmEe',
  name: 'Meuble TV Scandinave',
  designation: 'Meuble TV Scandinave — meuble sur mesure, 1800 × 450 × 900 mm (L × P × H), Aggloméré',
  installation: true,
  price: 2050,
  shipping: 72.9,
};

describe('OrderFromRequestDialog', () => {
  beforeEach(() => vi.clearAllMocks());

  it('checks the furniture link, then creates the order with the customer and the adjusted price', async () => {
    api.previewShare.mockResolvedValue(PREVIEW);
    api.createFromShare.mockResolvedValue({ order_id: 12, order_number: 'ORD-2026-000012' });
    const onCreated = vi.fn();
    render(<OrderFromRequestDialog onCreated={onCreated} />);

    fireEvent.click(screen.getByRole('button', { name: /Commande depuis une demande/ }));
    expect(screen.getByRole('button', { name: 'Créer la commande' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Lien du meuble'), { target: { value: LINK } });
    fireEvent.click(screen.getByRole('button', { name: 'Vérifier' }));

    expect(await screen.findByText(PREVIEW.designation)).toBeInTheDocument();
    expect(screen.getByLabelText('Prix du meuble TTC (€)')).toHaveValue('2050');
    expect(screen.getByLabelText('Nom du meuble')).toHaveValue('Meuble TV Scandinave');
    fireEvent.change(screen.getByLabelText('Prénom du client'), { target: { value: 'Camille' } });
    fireEvent.change(screen.getByLabelText('Nom du client'), { target: { value: 'Exemple' } });
    fireEvent.change(screen.getByLabelText('E-mail (lien de paiement et facture)'), { target: { value: 'client@example.com' } });
    fireEvent.change(screen.getByLabelText('Adresse de facturation'), { target: { value: "12 rue de l'Exemple, 59000 Lille" } });
    fireEvent.change(screen.getByLabelText('Prix du meuble TTC (€)'), { target: { value: '1990,50' } });
    expect(screen.getByText(/2\s063,40/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Créer la commande' }));

    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(12));
    expect(api.createFromShare).toHaveBeenCalledWith(
      expect.objectContaining({ share: LINK, first_name: 'Camille', email: 'client@example.com', billing_address: "12 rue de l'Exemple, 59000 Lille", price: 1990.5 })
    );
  });

  it('shows why a link or an order is refused', async () => {
    api.previewShare.mockRejectedValue(new Error('Lien de meuble introuvable'));
    render(<OrderFromRequestDialog onCreated={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /Commande depuis une demande/ }));
    fireEvent.change(screen.getByLabelText('Lien du meuble'), { target: { value: 'nimporte quoi' } });
    fireEvent.click(screen.getByRole('button', { name: 'Vérifier' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Lien de meuble introuvable');
  });
});

describe('OrderEmailsCard', () => {
  it('lists what the customer received, with the attachment and the reason of a failure', async () => {
    api.emailsTo.mockResolvedValue([
      { id: 2, recipient: 'client@example.com', subject: 'Confirmation de votre commande #ORD-1', status: 'sent', error: null, attachments: 1, created_at: '2026-11-30 13:00:00' },
      { id: 1, recipient: 'client@example.com', subject: 'Lien de paiement pour votre commande #ORD-1', status: 'failed', error: "Resend a refusé l'envoi (HTTP 403)", attachments: 0, created_at: '2026-11-30 12:00:00' },
    ]);
    render(<OrderEmailsCard email="client@example.com" />);

    expect(await screen.findByText('Confirmation de votre commande #ORD-1')).toBeInTheDocument();
    expect(screen.getByText('Envoyé')).toBeInTheDocument();
    expect(screen.getByText(/1 pièce jointe/)).toBeInTheDocument();
    expect(screen.getByText('Échec')).toBeInTheDocument();
    expect(screen.getByText("Resend a refusé l'envoi (HTTP 403)")).toBeInTheDocument();
    expect(api.emailsTo).toHaveBeenCalledWith('client@example.com');
  });
});

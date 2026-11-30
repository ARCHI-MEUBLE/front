import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { InvoiceRow, InvoiceSettings } from '@/lib/invoiceAdminApi';

const { api } = vi.hoisted(() => ({
  api: {
    settings: vi.fn(),
    saveSettings: vi.fn(),
    forOrder: vi.fn(),
    issueMissing: vi.fn(),
    list: vi.fn(),
    downloadUrl: (id: number) => `/backend/api/admin/invoices/download.php?id=${id}`,
  },
}));

vi.mock('@/lib/invoiceAdminApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/invoiceAdminApi')>()),
  invoiceAdminApi: api,
}));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }));

import { InvoiceSettingsForm } from './InvoiceSettingsForm';
import { OrderInvoicesCard } from './OrderInvoicesCard';

const SETTINGS: InvoiceSettings = {
  seller_name: 'ArchiMeuble', legal_status: '', legal_form: '', share_capital: '', address: '30 Rue Henri Regnault, 59000 Lille, France',
  siren: '', registration: '', vat_number: '', phone: '', email: '', vat_regime: 'standard', vat_rate: 20,
  franchise_mention: 'TVA non applicable, art. 293 B du CGI', vat_on_debits: false, payment_terms: '', late_penalties: '',
  legal_guarantee: '', insurance: '', other_mentions: '', invoice_prefix: 'FAC', credit_note_prefix: 'AV',
};

const UNLOCKED = { invoice_prefix: false, credit_note_prefix: false };

const INVOICE: InvoiceRow = {
  id: 7, number: 'FAC-2026-00001', kind: 'deposit', order_id: 1, related_invoice_id: null, customer_name: 'Camille Exemple',
  total_ht: '795.75', total_vat: '159.15', total_ttc: '954.90', issued_at: '2026-11-30 10:00:00',
};

describe('InvoiceSettingsForm', () => {
  beforeEach(() => vi.clearAllMocks());

  it('lists the missing mentions, asks a company for its legal form and saves the settings', async () => {
    api.settings.mockResolvedValue({ settings: SETTINGS, missing: ['Numéro SIREN (9 chiffres) ou SIRET (14 chiffres) valide'], locked_prefixes: UNLOCKED });
    api.saveSettings.mockImplementation(async (settings: InvoiceSettings) => ({ settings, missing: [], locked_prefixes: UNLOCKED }));
    const onSaved = vi.fn();
    render(<InvoiceSettingsForm onSaved={onSaved} />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Numéro SIREN');
    expect(screen.queryByLabelText('Forme juridique')).toBeNull();
    fireEvent.change(screen.getByLabelText('Statut juridique'), { target: { value: 'societe' } });
    fireEvent.change(screen.getByLabelText('Forme juridique'), { target: { value: 'SAS' } });
    fireEvent.change(screen.getByLabelText('SIREN ou SIRET'), { target: { value: '732 829 320' } });
    fireEvent.click(screen.getByRole('button', { name: 'Utiliser FR44732829320, calculé à partir du SIREN' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith([]));
    expect(api.saveSettings).toHaveBeenCalledWith(
      expect.objectContaining({ legal_status: 'societe', legal_form: 'SAS', siren: '732 829 320', vat_number: 'FR44732829320' })
    );
    expect(screen.getByText('Toutes les mentions obligatoires sont renseignées.')).toBeInTheDocument();
  });

  it('refuses a SIREN with a typo or a VAT number of another company', async () => {
    api.settings.mockResolvedValue({ settings: SETTINGS, missing: [], locked_prefixes: UNLOCKED });
    render(<InvoiceSettingsForm />);

    const siren = await screen.findByLabelText('SIREN ou SIRET');
    fireEvent.change(siren, { target: { value: '732 829 321' } });
    expect(siren).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText(/SIREN ou SIRET invalide/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();

    fireEvent.change(siren, { target: { value: '732829320' } });
    fireEvent.change(screen.getByLabelText('N° de TVA intracommunautaire'), { target: { value: 'FR40303265045' } });
    expect(screen.getByText('Le n° de TVA ne correspond pas au SIREN saisi (attendu : FR44732829320).')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
  });

  it('locks a prefix already used this year', async () => {
    api.settings.mockResolvedValue({ settings: SETTINGS, missing: [], locked_prefixes: { invoice_prefix: true, credit_note_prefix: false } });
    render(<InvoiceSettingsForm />);

    expect(await screen.findByLabelText('Préfixe des factures')).toBeDisabled();
    expect(screen.getByLabelText('Préfixe des avoirs (remboursements)')).toBeEnabled();
    expect(screen.getByText(/Verrouillé jusqu’au 31 décembre/)).toBeInTheDocument();
  });

  it('shows the franchise mention instead of the VAT number under the franchise regime', async () => {
    api.settings.mockResolvedValue({ settings: SETTINGS, missing: [], locked_prefixes: UNLOCKED });
    render(<InvoiceSettingsForm />);

    expect(await screen.findByLabelText('N° de TVA intracommunautaire')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Régime de TVA'), { target: { value: 'franchise' } });
    expect(screen.queryByLabelText('N° de TVA intracommunautaire')).toBeNull();
    expect(screen.getByLabelText('Mention de franchise')).toHaveValue('TVA non applicable, art. 293 B du CGI');
  });
});

describe('OrderInvoicesCard', () => {
  beforeEach(() => vi.clearAllMocks());

  it('links each invoice of the order to its PDF', async () => {
    api.forOrder.mockResolvedValue([INVOICE]);
    render(<OrderInvoicesCard orderId={1} hasPayment />);

    const link = await screen.findByRole('link', { name: /PDF/ });
    expect(link).toHaveAttribute('href', '/backend/api/admin/invoices/download.php?id=7');
    expect(screen.getByText("Facture d'acompte")).toBeInTheDocument();
    expect(screen.getByText(/954,90/)).toBeInTheDocument();
  });

  it('issues the invoice of a paid order that has none', async () => {
    api.forOrder.mockResolvedValue([]);
    api.issueMissing.mockResolvedValue([{ ...INVOICE, kind: 'invoice' }]);
    render(<OrderInvoicesCard orderId={1} hasPayment />);

    fireEvent.click(await screen.findByRole('button', { name: 'Émettre la facture' }));
    expect(await screen.findByText('FAC-2026-00001')).toBeInTheDocument();
    expect(api.issueMissing).toHaveBeenCalledWith(1);
  });

  it('offers nothing to issue before any payment', async () => {
    api.forOrder.mockResolvedValue([]);
    render(<OrderInvoicesCard orderId={1} hasPayment={false} />);

    expect(await screen.findByText('Aucune facture : elle sera émise automatiquement au paiement.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });
});

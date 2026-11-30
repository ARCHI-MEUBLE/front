// Facturation dans l'admin : mentions légales des factures (réglages) et registre des factures émises, par le proxy du
// site (/backend/api/... → /api/proxy/...) comme pricingAdminApi : même origine, cookies de session admin transmis.
// Les factures sont émises par le backend à chaque paiement (facture, acompte, solde) et à chaque remboursement (avoir),
// numérotées sans trou et figées : elles ne se modifient ni ne se suppriment.

export type LegalStatus = '' | 'societe' | 'entrepreneur_individuel';
export type VatRegime = 'standard' | 'franchise';
export type InvoiceKind = 'invoice' | 'deposit' | 'balance' | 'credit_note';

export interface InvoiceSettings {
  seller_name: string;
  legal_status: LegalStatus;
  legal_form: string;
  share_capital: string;
  address: string;
  siren: string;
  registration: string;
  vat_number: string;
  phone: string;
  email: string;
  vat_regime: VatRegime;
  vat_rate: number;
  franchise_mention: string;
  vat_on_debits: boolean;
  payment_terms: string;
  late_penalties: string;
  legal_guarantee: string;
  insurance: string;
  other_mentions: string;
  invoice_prefix: string;
  credit_note_prefix: string;
}

export interface InvoiceRow {
  id: number;
  number: string;
  kind: InvoiceKind;
  order_id: number;
  related_invoice_id: number | null;
  customer_name: string;
  // DECIMAL PostgreSQL : texte
  total_ht: string;
  total_vat: string;
  total_ttc: string;
  issued_at: string;
}

export const INVOICE_KIND_LABELS: Record<InvoiceKind, string> = {
  invoice: 'Facture',
  deposit: "Facture d'acompte",
  balance: 'Facture de solde',
  credit_note: 'Avoir',
};

// Préfixe verrouillé : des documents ont déjà été émis avec lui cette année, le changer casserait la série
export interface LockedPrefixes {
  invoice_prefix: boolean;
  credit_note_prefix: boolean;
}

export interface InvoiceSettingsResponse {
  settings: InvoiceSettings;
  missing: string[];
  locked_prefixes: LockedPrefixes;
}

export class InvoiceAdminApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    // Champ refusé par le backend → raison (numéro invalide, préfixe verrouillé)
    readonly fieldErrors: Partial<Record<keyof InvoiceSettings, string>> = {}
  ) {
    super(message);
    this.name = 'InvoiceAdminApiError';
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/backend/api/${path}`, {
      ...init,
      credentials: 'include',
      headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    });
  } catch {
    throw new InvoiceAdminApiError('Connexion au serveur impossible. Réessayez.', 0);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.success === false) {
    const message = typeof data.error === 'string' ? data.error : `Erreur ${response.status}`;
    const fieldErrors = data.errors && typeof data.errors === 'object' && !Array.isArray(data.errors) ? data.errors : {};
    throw new InvoiceAdminApiError(response.status === 401 ? 'Session admin expirée : reconnectez-vous.' : message, response.status, fieldErrors);
  }
  return data as T;
}

export const invoiceAdminApi = {
  async settings(): Promise<InvoiceSettingsResponse> {
    return call('admin/invoice-settings.php');
  },
  async saveSettings(settings: InvoiceSettings): Promise<InvoiceSettingsResponse> {
    return call('admin/invoice-settings.php', { method: 'PUT', body: JSON.stringify(settings) });
  },
  async list(year: number | null, limit = 100, offset = 0): Promise<{ invoices: InvoiceRow[]; total: number; missing_settings: string[] }> {
    const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
    if (year !== null) params.set('year', String(year));
    return call(`admin/invoices.php?${params}`);
  },
  async forOrder(orderId: number | string): Promise<InvoiceRow[]> {
    const data = await call<{ invoices: InvoiceRow[] }>(`admin/invoices.php?order_id=${encodeURIComponent(String(orderId))}`);
    return data.invoices;
  },
  // Émet les factures des paiements déjà reçus qui n'en ont pas encore (commande payée avant la facturation, échec)
  async issueMissing(orderId: number | string): Promise<InvoiceRow[]> {
    const data = await call<{ invoices: InvoiceRow[] }>('admin/invoices.php', { method: 'POST', body: JSON.stringify({ order_id: Number(orderId) }) });
    return data.invoices;
  },
  downloadUrl(invoiceId: number): string {
    return `/backend/api/admin/invoices/download.php?id=${invoiceId}`;
  },
};

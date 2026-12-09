// Parcours « demande → devis → acceptation → paiement ». Le client demande un devis depuis le configurateur (ou le
// formulaire /demande-devis) ; la demande est enregistrée et se gère dans l'admin (section Demandes & devis). Le chef y
// répond par un devis : un document numéroté (DEV-AAAA-NNNNN), figé, envoyé en PDF avec un lien /devis/<jeton>. Sur
// cette page, sans compte, le client l'accepte (la commande et le lien de paiement sont créés) ou le refuse, ou demande
// une modification ; la même page sert ensuite au suivi de la commande. Appels par le proxy du site (/backend/api/...).

export type RequestStatus = 'new' | 'quoted' | 'changes_requested' | 'accepted' | 'declined' | 'refused' | 'closed';
export type QuoteState = 'sent' | 'expired' | 'accepted' | 'declined' | 'superseded' | 'withdrawn';
export type RequestEventKind =
  | 'note'
  | 'message'
  | 'quote_sent'
  | 'quote_viewed'
  | 'quote_accepted'
  | 'quote_declined'
  | 'change_requested'
  | 'refused'
  | 'closed'
  | 'reopened';
export type RequestAction = 'note' | 'message' | 'refuse' | 'close' | 'reopen';
type Tone = 'action' | 'waiting' | 'done' | 'off';

export const REQUEST_STATUS: Record<RequestStatus, { label: string; tone: Tone }> = {
  new: { label: 'Nouvelle', tone: 'action' },
  quoted: { label: 'Devis envoyé', tone: 'waiting' },
  changes_requested: { label: 'Modification demandée', tone: 'action' },
  accepted: { label: 'Devis accepté', tone: 'done' },
  declined: { label: 'Refusée par le client', tone: 'off' },
  refused: { label: 'Refusée par vous', tone: 'off' },
  closed: { label: 'Sans suite', tone: 'off' },
};

export const QUOTE_STATE: Record<QuoteState, { label: string; tone: Tone }> = {
  sent: { label: 'En attente de réponse', tone: 'waiting' },
  expired: { label: 'Expiré', tone: 'off' },
  accepted: { label: 'Accepté', tone: 'done' },
  declined: { label: 'Refusé', tone: 'off' },
  superseded: { label: 'Remplacé', tone: 'off' },
  withdrawn: { label: 'Retiré', tone: 'off' },
};

export const EVENT_LABELS: Record<RequestEventKind, string> = {
  note: 'Note interne',
  message: 'Message envoyé au client',
  quote_sent: 'Devis envoyé',
  quote_viewed: 'Devis ouvert par le client',
  quote_accepted: 'Devis accepté et signé',
  quote_declined: 'Devis refusé par le client',
  change_requested: 'Modification demandée par le client',
  refused: 'Demande refusée',
  closed: 'Classée sans suite',
  reopened: 'Demande rouverte',
};

export const TONE_CLASSES: Record<Tone, string> = {
  action: 'bg-am-wine text-white',
  waiting: 'bg-am-mist text-black',
  done: 'bg-am-navy text-white',
  off: 'bg-black/10 text-black/70',
};

export interface RequestRow {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  status: RequestStatus;
  source: 'form' | 'configurator';
  share_code: string | null;
  // DECIMAL PostgreSQL : texte
  estimated_price: string | null;
  order_id: number | null;
  created_at: string;
  updated_at: string | null;
  file_count: number;
  quote_number: string | null;
  quote_state: QuoteState | null;
  quote_total: string | null;
  order_number: string | null;
  payment_status: string | null;
}

export interface RequestEvent {
  id: number;
  kind: RequestEventKind;
  actor: string;
  body: string;
  created_at: string;
  quote_number: string | null;
}

export interface QuoteRow {
  id: number;
  number: string;
  version: number;
  token: string;
  state: QuoteState;
  furniture_name: string;
  designation: string;
  price: string;
  shipping_amount: string;
  total_ttc: string;
  deposit_percentage: string;
  lead_time: string;
  valid_until: string;
  message: string | null;
  created_by: string;
  sent_at: string;
  viewed_at: string | null;
  decided_at: string | null;
  decision_name: string | null;
  decline_reason: string | null;
  order_id: number | null;
  public_path: string;
}

export interface RequestFurniture {
  code: string;
  configurator_id: string;
  path: string;
  name: string;
  designation: string;
  installation: boolean;
  shipping: number;
  prompt: string;
  config_data: unknown;
}

export interface RequestDetail {
  // Adresses : vides pour les demandes d'avant leur ajout ; customer_address reprend le lieu de pose si c'est le même
  request: RequestRow & { description: string; installation_address?: string; customer_address?: string };
  files: { name: string; type: string; size: number; url: string }[];
  furniture: RequestFurniture | null;
  events: RequestEvent[];
  quotes: QuoteRow[];
  order: {
    id: number;
    order_number: string;
    status: string;
    payment_status: string;
    payment_strategy: string;
    deposit_payment_status: string | null;
    balance_payment_status: string | null;
    total_amount: string;
  } | null;
  defaults: { furniture_name: string; price: number | null; shipping_amount: number; deposit_percentage: number; valid_days: number };
}

export interface QuoteDraftInput {
  request_id: number;
  furniture_name: string;
  designation?: string;
  share?: string;
  price: number;
  shipping_amount: number;
  deposit_percentage: number;
  lead_time: string;
  valid_days: number;
  message?: string;
}

export interface ScheduleStep {
  label: string;
  amount: number;
  type: 'full' | 'deposit' | 'balance';
}

const round2 = (value: number) => Math.round(value * 100) / 100;

// Même calcul que le backend (QuoteDocumentBuilder::schedule) : l'aperçu de l'admin annonce ce que le client paiera
export function quoteSchedule(total: number, depositPercentage: number): ScheduleStep[] {
  if (!(depositPercentage > 0)) return [{ label: "Paiement intégral à l'acceptation du devis", amount: round2(total), type: 'full' }];
  const deposit = round2((total * depositPercentage) / 100);
  const percent = `${String(depositPercentage).replace('.', ',')} %`;
  return [
    { label: `Acompte de ${percent} à l'acceptation du devis`, amount: deposit, type: 'deposit' },
    { label: 'Solde avant la livraison', amount: round2(total - deposit), type: 'balance' },
  ];
}

export function formatDate(value: string | null | undefined, withTime = false): string {
  if (!value) return '';
  const date = new Date(value.length === 10 ? `${value}T12:00:00` : value.replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return value;
  return withTime ? date.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : date.toLocaleDateString('fr-FR');
}

export class QuoteApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'QuoteApiError';
  }
}

async function send(path: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(`/backend/api/${path}`, {
      ...init,
      credentials: 'include',
      headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    });
  } catch {
    throw new QuoteApiError('Connexion au serveur impossible. Réessayez.', 0);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await send(path, init);
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.success === false) {
    const message = typeof data.error === 'string' ? data.error : `Erreur ${response.status}`;
    throw new QuoteApiError(response.status === 401 ? 'Session admin expirée : reconnectez-vous.' : message, response.status);
  }
  return data as T;
}

const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) });

export const quoteAdminApi = {
  async list(status: RequestStatus | null): Promise<{ requests: RequestRow[]; counts: Record<RequestStatus, number> }> {
    return call(`admin/quote-requests.php${status ? `?status=${status}` : ''}`);
  },
  async detail(id: number): Promise<RequestDetail> {
    return call(`admin/quote-requests.php?id=${id}`);
  },
  async action(id: number, action: RequestAction, text = ''): Promise<RequestDetail & { email_sent: boolean | null; email_to: string | null }> {
    return call('admin/quote-requests/action.php', post({ id, action, text }));
  },
  async remove(id: number): Promise<void> {
    await call('admin/quote-requests/delete.php', post({ id }));
  },
  async issue(input: QuoteDraftInput): Promise<{ quote: QuoteRow; email_sent: boolean; email_to: string }> {
    return call('admin/quotes.php', post(input));
  },
  async resend(id: number): Promise<{ email_sent: boolean; email_to: string }> {
    return call('admin/quotes/resend.php', post({ id }));
  },
  // Le PDF tel que le client le recevra, sans numéro ni envoi
  async preview(input: QuoteDraftInput): Promise<Blob> {
    const response = await send('admin/quotes/preview.php', post(input));
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new QuoteApiError(typeof data.error === 'string' ? data.error : `Erreur ${response.status}`, response.status);
    }
    return response.blob();
  },
  downloadUrl(quoteId: number): string {
    return `/backend/api/admin/quotes/download.php?id=${quoteId}`;
  },
};

export interface PublicQuote {
  quote: {
    number: string;
    version: number;
    state: QuoteState;
    issued_on: string;
    valid_until: string;
    nature: string;
    furniture_name: string;
    designation: string;
    lines: { designation: string; quantity: number; unit_ttc: number; total_ttc: number; total_ht: number }[];
    vat_rate: number;
    totals: { ht: number; vat: number; ttc: number };
    schedule: ScheduleStep[];
    lead_time: string;
    message: string | null;
    conditions: string[];
    mentions: string[];
    deposit_percentage: number;
    decided_at: string | null;
    decision_name: string | null;
    furniture_path: string | null;
  };
  latest_token: string | null;
  seller: { name: string; email: string; phone: string; address: string };
  // Adresses données avec la demande de devis (voir lib/quoteAddresses.ts) : point de départ du formulaire d'acceptation
  customer: { first_name: string; last_name: string; email: string; phone: string; address?: string; installation_address?: string };
  order: {
    order_number: string;
    status: string;
    payment_status: string;
    payment_strategy: string;
    deposit_payment_status: string | null;
    balance_payment_status: string | null;
    total_amount: string;
    deposit_amount: string | null;
    remaining_amount: string | null;
    created_at: string;
    shipped_at: string | null;
    delivered_at: string | null;
    payment_link: { token: string; payment_type: 'full' | 'deposit' | 'balance'; amount: number } | null;
    invoices: { id: number; number: string; kind: string; total_ttc: number; issued_at: string }[];
  } | null;
}

export interface QuoteAcceptanceInput {
  first_name: string;
  last_name: string;
  phone?: string;
  billing_address: string;
  shipping_address?: string;
  signature: string;
  accept_terms: boolean;
}

export const quotePublicApi = {
  async view(token: string): Promise<PublicQuote> {
    return call(`quote/index.php?token=${encodeURIComponent(token)}`);
  },
  async accept(token: string, input: QuoteAcceptanceInput): Promise<{ payment_token: string | null; order_number?: string; already_accepted: boolean }> {
    return call('quote/accept.php', post({ token, ...input }));
  },
  async decline(token: string, reason: string): Promise<void> {
    await call('quote/decline.php', post({ token, reason }));
  },
  async requestChange(token: string, message: string): Promise<void> {
    await call('quote/change.php', post({ token, message }));
  },
  pdfUrl(token: string): string {
    return `/backend/api/quote/pdf.php?token=${encodeURIComponent(token)}`;
  },
  invoiceUrl(token: string, invoiceId: number): string {
    return `/backend/api/quote/invoice.php?token=${encodeURIComponent(token)}&id=${invoiceId}`;
  },
};

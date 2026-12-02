// Commandes créées par l'admin à partir d'une demande de projet (lien du meuble reçu par e-mail) et journal des
// e-mails envoyés, par le proxy du site (/backend/api/... → /api/proxy/...) : même origine, cookies de session admin.

export interface SharedFurniturePreview {
  code: string;
  // Nom du modèle de départ, proposé comme nom du meuble
  name: string;
  // Désignation telle qu'elle figurera sur la facture
  designation: string;
  installation: boolean;
  // Prix estimé par la grille (null si le meuble ne peut pas être chiffré) et livraison calculée
  price: number | null;
  shipping: number;
}

export interface OrderFromShareInput {
  share: string;
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
  billing_address: string;
  shipping_address?: string;
  furniture_name?: string;
  price?: number;
  price_note?: string;
  delivery_included?: boolean;
  notes?: string;
}

export interface CreatedOrder {
  order_id: number;
  order_number: string;
  customer_id: number;
  configuration_id: number;
  price: number;
  shipping_amount: number;
  total_amount: number;
}

export type EmailStatus = 'sent' | 'failed' | 'simulated';

export interface EmailLogEntry {
  id: number;
  recipient: string;
  subject: string;
  status: EmailStatus;
  error: string | null;
  attachments: number;
  created_at: string;
}

export class OrderAdminApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'OrderAdminApiError';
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
    throw new OrderAdminApiError('Connexion au serveur impossible. Réessayez.', 0);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.success === false) {
    const message = typeof data.error === 'string' ? data.error : `Erreur ${response.status}`;
    throw new OrderAdminApiError(response.status === 401 ? 'Session admin expirée : reconnectez-vous.' : message, response.status);
  }
  return data as T;
}

export const orderAdminApi = {
  async previewShare(share: string): Promise<SharedFurniturePreview> {
    const data = await call<{ furniture: SharedFurniturePreview }>(`admin/orders/from-share.php?share=${encodeURIComponent(share)}`);
    return data.furniture;
  },
  async createFromShare(input: OrderFromShareInput): Promise<CreatedOrder> {
    const data = await call<{ order: CreatedOrder }>('admin/orders/from-share.php', { method: 'POST', body: JSON.stringify(input) });
    return data.order;
  },
  async emailsTo(recipient: string): Promise<EmailLogEntry[]> {
    const data = await call<{ emails: EmailLogEntry[] }>(`admin/email-log.php?recipient=${encodeURIComponent(recipient)}&limit=30`);
    return data.emails;
  },
  // Demande à Stripe les paiements de la commande et enregistre ceux qui manquent (webhook non reçu, client parti
  // avant le retour sur le site). Renvoie le compte rendu, une ligne par paiement examiné.
  async syncPayment(orderId: number | string): Promise<string[]> {
    const data = await call<{ logs?: unknown }>('admin/sync-payment-status.php', {
      method: 'POST',
      body: JSON.stringify({ order_id: Number(orderId) }),
    });
    return Array.isArray(data.logs) ? data.logs.filter((log): log is string => typeof log === 'string') : [];
  },
};

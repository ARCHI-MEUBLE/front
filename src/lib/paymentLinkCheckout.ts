import type { IncomingMessage } from 'node:http';
import { backendHeaders } from '@/lib/backendProxy';
import { BACKEND_URL } from '@/lib/backendServer';
import { isStripeCheckoutUrl } from '@/lib/stripeCheckout';

// Lien de paiement (/paiement/<jeton>) : le serveur Next demande au backend une session Stripe Checkout et renvoie
// le client directement vers Stripe. Aucune page du site n'est affichée entre les deux : un script injecté dans le
// site n'aurait rien à détourner. Réservé à getServerSideProps (importe node:net).

export type PaymentLinkCheckout =
  | { status: 'redirect'; url: string }
  // Lien expiré, déjà utilisé, révoqué, inconnu… : message du backend, destiné au client
  | { status: 'invalid'; message: string }
  // Backend ou Stripe injoignable, Stripe mal configuré : message générique, le client peut réessayer
  | { status: 'unavailable' };

// Création du client Stripe puis de la session : quelques secondes au pire
const TIMEOUT_MS = 20000;

export async function startPaymentLinkCheckout(
  token: string,
  req: Pick<IncomingMessage, 'headers' | 'socket'>,
  fetchImpl: typeof fetch = fetch
): Promise<PaymentLinkCheckout> {
  if (!token) return { status: 'invalid', message: 'Lien de paiement invalide ou introuvable' };
  try {
    const response = await fetchImpl(`${BACKEND_URL}/backend/api/payment-link/checkout-session.php`, {
      method: 'POST',
      headers: backendHeaders(req, { 'Content-Type': 'application/json', Accept: 'application/json' }),
      body: JSON.stringify({ token }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const data = (await response.json().catch(() => null)) as { success?: boolean; error?: unknown; data?: { url?: unknown } } | null;
    const url = data?.data?.url;
    if (response.ok && data?.success === true && isStripeCheckoutUrl(url)) return { status: 'redirect', url };
    if (response.status >= 400 && response.status < 500 && typeof data?.error === 'string' && data.error) {
      return { status: 'invalid', message: data.error };
    }
    return { status: 'unavailable' };
  } catch {
    return { status: 'unavailable' };
  }
}

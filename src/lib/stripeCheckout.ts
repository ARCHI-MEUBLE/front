// Le paiement se fait sur la page hébergée par Stripe : le site n'affiche jamais de champ de carte bancaire.
// Avant d'y envoyer le client, on vérifie que l'adresse reçue du backend est bien celle de Stripe Checkout : une
// réponse altérée ne doit pas pouvoir l'envoyer ailleurs. (Domaine personnalisé configuré dans Stripe : l'ajouter ici.)
const STRIPE_CHECKOUT_HOSTS = new Set(['checkout.stripe.com']);

export function isStripeCheckoutUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && STRIPE_CHECKOUT_HOSTS.has(url.hostname) && url.username === '' && url.password === '';
  } catch {
    return false;
  }
}

export const PAYMENT_UNAVAILABLE_MESSAGE =
  'Le paiement est momentanément indisponible. Réessayez dans quelques minutes ou contactez-nous.';

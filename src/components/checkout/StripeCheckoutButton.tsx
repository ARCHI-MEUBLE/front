import { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { formatPrice } from '@/lib/format';
import { isStripeCheckoutUrl, PAYMENT_UNAVAILABLE_MESSAGE } from '@/lib/stripeCheckout';

interface StripeCheckoutButtonProps {
  orderId: number;
  // Paiement intégral, acompte ou solde : le serveur en déduit le montant dû de la commande
  paymentType: 'full' | 'deposit' | 'balance';
  amount: number | null;
  // Retour de Stripe sans avoir payé (cancel_url)
  cancelled?: boolean;
}

// Envoie le client sur la page de paiement hébergée par Stripe (checkout.stripe.com) : la carte bancaire n'est jamais
// saisie sur le site. Le backend crée la session au montant de la commande ; le retour se fait sur /paiement/confirmation.
export default function StripeCheckoutButton({ orderId, paymentType, amount, cancelled = false }: StripeCheckoutButtonProps) {
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [error, setError] = useState('');

  // Retour arrière depuis Stripe : le navigateur peut réafficher la page telle quelle (cache arrière/avant)
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setIsRedirecting(false);
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);

  const startCheckout = async () => {
    setIsRedirecting(true);
    setError('');
    try {
      const response = await fetch('/backend/api/stripe/checkout-session.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ order_id: orderId, payment_type: paymentType }),
      });
      const data = (await response.json().catch(() => null)) as { url?: unknown; error?: unknown } | null;
      if (response.ok && isStripeCheckoutUrl(data?.url)) {
        window.location.assign(data.url);
        return;
      }
      // Erreurs 4xx : message destiné au client (commande déjà payée…) ; 5xx : détail technique, message générique
      const message = response.status < 500 && typeof data?.error === 'string' && data.error ? data.error : PAYMENT_UNAVAILABLE_MESSAGE;
      setError(message);
    } catch {
      setError(PAYMENT_UNAVAILABLE_MESSAGE);
    }
    setIsRedirecting(false);
  };

  return (
    <div className="space-y-6">
      {cancelled && (
        <div className="border border-black/10 bg-am-mist/30 p-4 text-sm text-black/80">
          Paiement annulé : vous n&apos;avez pas été débité. Vous pouvez reprendre le paiement ci-dessous.
        </div>
      )}

      <div className="flex items-start gap-3">
        <Lock className="mt-0.5 h-5 w-5 shrink-0 text-am-navy" />
        <p className="text-sm text-black/70">
          Vous allez être redirigé vers la page de paiement sécurisée de Stripe (checkout.stripe.com). Vos coordonnées
          bancaires y sont saisies directement : elles ne passent jamais par notre site.
        </p>
      </div>

      {error && <div className="border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>}

      <button
        type="button"
        onClick={startCheckout}
        disabled={isRedirecting}
        className="flex h-14 w-full items-center justify-center gap-2 bg-am-navy text-sm font-medium tracking-wide text-white transition-colors hover:bg-am-navy/90 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Lock className="h-4 w-4" />
        {isRedirecting
          ? 'Redirection vers Stripe…'
          : amount !== null
            ? `Payer ${formatPrice(amount)} avec Stripe`
            : 'Payer avec Stripe'}
      </button>
    </div>
  );
}

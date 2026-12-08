import { formatPrice } from '@/lib/format';
import { toAmount } from '@/lib/orderTotals';

// Suivi d'une commande, commun à la page d'un devis accepté (/devis/<jeton>) et à celle d'une commande du panier
// (/order-confirmation/<id>) : étapes de paiement, de fabrication et de livraison, et paiement restant dû.

export interface ProgressStep {
  label: string;
  done: boolean;
  detail: string;
}

export interface ProgressOrder {
  status: string;
  payment_status: string;
  payment_strategy?: string | null;
  deposit_payment_status?: string | null;
  balance_payment_status?: string | null;
  deposit_amount?: number | string | null;
  remaining_amount?: number | string | null;
  // Total de la commande (articles + livraison), « total » ou « total_amount » selon l'API
  total: number | string | null | undefined;
}

const MADE = ['in_production', 'shipped', 'delivered'];

const amountDetail = (value: unknown) => (toAmount(value) > 0 ? formatPrice(toAmount(value)) : 'Gratuit');

export function orderSteps(
  order: ProgressOrder,
  options: { first: ProgressStep[]; makingLabel: string; deliveryDetail?: string }
): ProgressStep[] {
  const deposit = order.payment_strategy === 'deposit';
  const steps: ProgressStep[] = [
    ...options.first,
    deposit
      ? { label: 'Acompte payé', done: order.deposit_payment_status === 'paid', detail: amountDetail(order.deposit_amount) }
      : { label: 'Commande payée', done: order.payment_status === 'paid', detail: amountDetail(order.total) },
    { label: options.makingLabel, done: MADE.includes(order.status), detail: order.status === 'in_production' ? 'en cours' : '' },
  ];
  if (deposit) steps.push({ label: 'Solde payé', done: order.balance_payment_status === 'paid', detail: amountDetail(order.remaining_amount) });
  steps.push({ label: 'Livraison', done: order.status === 'delivered', detail: order.status === 'shipped' ? 'en route' : options.deliveryDetail ?? '' });
  return steps;
}

export interface DuePayment {
  type: 'full' | 'deposit' | 'balance';
  amount: number;
}

// Paiement que le client peut faire maintenant, dans l'ordre que suit le serveur (PaymentTargetResolver) : acompte puis
// solde pour une commande avec acompte, sinon la commande entière. null : rien à payer (payée, annulée, gratuite).
export function duePayment(order: ProgressOrder): DuePayment | null {
  if (['paid', 'refunded'].includes(order.payment_status) || order.status === 'cancelled') return null;
  const due = (type: DuePayment['type'], value: unknown): DuePayment | null =>
    toAmount(value) > 0 ? { type, amount: toAmount(value) } : null;
  if (order.payment_strategy === 'deposit') {
    if (order.deposit_payment_status !== 'paid') return due('deposit', order.deposit_amount);
    if (order.balance_payment_status !== 'paid') return due('balance', order.remaining_amount);
    return null;
  }
  return due('full', order.total);
}

export const DUE_PAYMENT_LABELS: Record<DuePayment['type'], string> = {
  full: 'Payer ma commande',
  deposit: "Payer l'acompte",
  balance: 'Payer le solde',
};

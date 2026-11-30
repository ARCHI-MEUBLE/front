import Link from 'next/link';
import { Check, Download } from 'lucide-react';
import { HOME_MONO_SM, HOME_PILL_WINE } from '@/components/home/homeLayout';
import { formatPrice } from '@/lib/format';
import { formatDate, quotePublicApi, type PublicQuote } from '@/lib/quoteApi';

const INVOICE_LABELS: Record<string, string> = {
  invoice: 'Facture',
  deposit: "Facture d'acompte",
  balance: 'Facture de solde',
  credit_note: 'Avoir',
};

type Order = NonNullable<PublicQuote['order']>;

function steps(order: Order, acceptedAt: string | null) {
  const deposit = order.payment_strategy === 'deposit';
  const made = ['in_production', 'shipped', 'delivered'].includes(order.status);
  const list = [
    { label: 'Devis signé', done: true, detail: formatDate(acceptedAt, true) },
    deposit
      ? { label: 'Acompte payé', done: order.deposit_payment_status === 'paid', detail: formatPrice(order.deposit_amount) }
      : { label: 'Commande payée', done: order.payment_status === 'paid', detail: formatPrice(order.total_amount) },
    { label: 'Fabrication', done: made, detail: order.status === 'in_production' ? 'en cours' : '' },
  ];
  if (deposit) list.push({ label: 'Solde payé', done: order.balance_payment_status === 'paid', detail: formatPrice(order.remaining_amount) });
  list.push({ label: 'Livraison', done: order.status === 'delivered', detail: order.status === 'shipped' ? 'en route' : formatDate(order.delivered_at) });
  return list;
}

// Après l'acceptation, la page du devis devient le suivi de la commande : étapes, paiement à faire, factures
export function QuoteTracking({ token, data }: { token: string; data: PublicQuote }) {
  const order = data.order;
  if (!order) {
    return <p className="m-0 rounded-2xl bg-am-mist p-5">Devis accepté le {formatDate(data.quote.decided_at, true)}. Votre commande est en préparation.</p>;
  }
  const link = order.payment_link;
  const payLabel = link?.payment_type === 'deposit' ? "Payer l'acompte" : link?.payment_type === 'balance' ? 'Payer le solde' : 'Payer la commande';

  return (
    <div className="flex flex-col gap-5 rounded-2xl border border-black/10 bg-white p-[clamp(20px,3vw,32px)]">
      <div>
        <p className={HOME_MONO_SM}>Commande {order.order_number}</p>
        <h2 className="m-0 mt-1 text-[22px] font-medium">Suivi de votre meuble</h2>
      </div>
      <ol className="flex flex-col gap-3">
        {steps(order, data.quote.decided_at).map((step) => (
          <li key={step.label} className="flex items-center gap-3">
            <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${step.done ? 'border-am-navy bg-am-navy text-white' : 'border-black/20 text-transparent'}`}>
              <Check className="h-4 w-4" />
            </span>
            <span className={step.done ? 'font-medium' : 'text-black/65'}>{step.label}</span>
            {step.detail && <span className="text-sm text-black/60">{step.detail}</span>}
          </li>
        ))}
      </ol>
      {link && (
        <Link href={`/paiement/${link.token}`} className={`${HOME_PILL_WINE} w-fit`}>
          {payLabel} : {formatPrice(link.amount)}
        </Link>
      )}
      {order.invoices.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className={HOME_MONO_SM}>Vos factures</p>
          {order.invoices.map((invoice) => (
            <a
              key={invoice.id}
              href={quotePublicApi.invoiceUrl(token, invoice.id)}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between gap-3 rounded-xl bg-am-paper px-4 py-3 text-sm hover:bg-am-mist/40"
            >
              <span>
                {INVOICE_LABELS[invoice.kind] ?? 'Facture'} {invoice.number} · {formatDate(invoice.issued_at)}
              </span>
              <span className="flex items-center gap-2 font-medium">
                {formatPrice(invoice.total_ttc)} <Download className="h-4 w-4" />
              </span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

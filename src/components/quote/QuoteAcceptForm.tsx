import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/router';
import { HOME_PILL_WINE } from '@/components/home/homeLayout';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { formatPrice } from '@/lib/format';
import { quotePublicApi, type PublicQuote } from '@/lib/quoteApi';

// Acceptation en ligne : adresses (elles figureront sur la facture), signature par le nom tapé et case des conditions,
// dont l'absence de droit de rétractation d'un meuble sur mesure. La commande est créée et le client part payer.
export function QuoteAcceptForm({ token, data, onAccepted }: { token: string; data: PublicQuote; onAccepted: () => void }) {
  const router = useRouter();
  const { customer, quote } = data;
  // Point de départ : les adresses données avec la demande de devis (souvent une ville seule, à compléter). Un lieu de
  // pose différent de l'adresse du client devient l'adresse de livraison.
  const home = customer.address?.trim() ?? '';
  const installation = customer.installation_address?.trim() ?? '';
  const deliversElsewhere = installation !== '' && home !== '' && installation !== home;
  const [form, setForm] = useState({
    first_name: customer.first_name,
    last_name: customer.last_name,
    phone: customer.phone,
    billing_address: home || installation,
    shipping_address: deliversElsewhere ? installation : '',
    signature: '',
  });
  const [otherAddress, setOtherAddress] = useState(deliversElsewhere);
  const [terms, setTerms] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const firstPayment = quote.schedule[0];

  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => {
    setForm((current) => ({ ...current, [key]: event.target.value }));
    setError(null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.first_name.trim() || !form.last_name.trim()) return setError('Indiquez votre prénom et votre nom.');
    if (form.billing_address.trim().length < 8) return setError('Indiquez votre adresse complète (rue, code postal, ville).');
    if (otherAddress && form.shipping_address.trim().length < 8) return setError("Indiquez l'adresse de livraison complète.");
    if (form.signature.trim().length < 3) return setError('Tapez votre nom complet pour signer le devis.');
    if (!terms) return setError('Cochez la case pour accepter le devis et ses conditions.');
    setSending(true);
    setError(null);
    try {
      const result = await quotePublicApi.accept(token, {
        ...form,
        phone: form.phone.trim() || undefined,
        shipping_address: otherAddress ? form.shipping_address.trim() : undefined,
        accept_terms: true,
      });
      if (result.payment_token) await router.push(`/paiement/${result.payment_token}`);
      else onAccepted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Le devis n'a pas pu être accepté. Réessayez.");
      setSending(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4 rounded-2xl border border-black/10 bg-white p-[clamp(20px,3vw,32px)]">
      <div>
        <h2 className="m-0 text-[22px] font-medium">Accepter le devis</h2>
        <p className="mt-1 text-sm text-black/65">Vos adresses figureront sur la facture. Vous réglez ensuite en ligne, par carte bancaire.</p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="accept-first-name">Prénom</Label>
          <Input id="accept-first-name" value={form.first_name} onChange={set('first_name')} autoComplete="given-name" maxLength={100} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="accept-last-name">Nom</Label>
          <Input id="accept-last-name" value={form.last_name} onChange={set('last_name')} autoComplete="family-name" maxLength={100} />
        </div>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="accept-phone">Téléphone (pour convenir de la livraison)</Label>
        <Input id="accept-phone" type="tel" value={form.phone} onChange={set('phone')} autoComplete="tel" maxLength={30} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="accept-billing">Adresse de facturation</Label>
        <Textarea id="accept-billing" rows={2} value={form.billing_address} onChange={set('billing_address')} autoComplete="street-address" maxLength={300} placeholder="Rue, code postal, ville" />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={otherAddress} onChange={(event) => setOtherAddress(event.target.checked)} className="h-4 w-4 accent-am-navy" />
        Livrer à une autre adresse
      </label>
      {otherAddress && (
        <div className="grid gap-2">
          <Label htmlFor="accept-shipping">Adresse de livraison</Label>
          <Textarea id="accept-shipping" rows={2} value={form.shipping_address} onChange={set('shipping_address')} maxLength={300} placeholder="Rue, code postal, ville, étage, accès" />
        </div>
      )}
      <div className="grid gap-2">
        <Label htmlFor="accept-signature">Signature : tapez votre nom complet</Label>
        <Input id="accept-signature" value={form.signature} onChange={set('signature')} maxLength={150} placeholder={`${form.first_name} ${form.last_name}`.trim() || 'Prénom Nom'} />
      </div>
      <label className="flex items-start gap-3 rounded-xl bg-am-paper p-3 text-sm leading-snug">
        <input type="checkbox" checked={terms} onChange={(event) => { setTerms(event.target.checked); setError(null); }} className="mt-0.5 h-4 w-4 shrink-0 accent-am-navy" />
        <span>
          Bon pour accord : j&apos;accepte le devis n° {quote.number} de {formatPrice(quote.totals.ttc)} et ses conditions. Je
          reconnais que ce meuble, fabriqué selon mes choix, ne bénéficie pas du droit de rétractation (article L221-28 3°
          du code de la consommation).
        </span>
      </label>
      {error && (
        <p role="alert" className="m-0 text-sm text-am-wine">
          {error}
        </p>
      )}
      <button type="submit" disabled={sending} className={`${HOME_PILL_WINE} disabled:cursor-not-allowed disabled:opacity-60`}>
        {sending ? 'Enregistrement…' : `Accepter et payer ${firstPayment?.type === 'deposit' ? "l'acompte de " : ''}${formatPrice(firstPayment?.amount ?? quote.totals.ttc)}`}
      </button>
      <p className="m-0 text-xs text-black/60">Votre nom, la date et l&apos;heure de votre accord sont enregistrés : ils valent signature du devis.</p>
    </form>
  );
}

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { sendProjectRequest } from '@/lib/configurator/share';
import {
  EMPTY_QUOTE_ADDRESSES,
  QUOTE_ADDRESS_MAX_LENGTH,
  quoteAddressError,
  quoteAddressFields,
  type QuoteAddresses,
} from '@/lib/quoteAddresses';

interface ProjectRequestDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // Enregistre le meuble affiché et renvoie son code de partage et le lien qui le rouvre
  getShare: () => Promise<{ code: string; link: string }>;
  // Prix du meuble affiché (estimation du backend) ; null tant qu'il n'est pas calculé ou si le calcul a échoué
  price: number | null;
  // Message du backend quand le meuble ne peut pas être chiffré
  unavailableReason?: string | null;
}

const EMPTY_FORM = { firstName: '', lastName: '', phone: '', email: '', message: '' };
const CONTACT_EMAIL = 'pro.archimeuble@gmail.com';

// « Demander un devis » sans compte : le client laisse son nom et son e-mail, la demande est enregistrée dans l'admin
// avec le lien du meuble. Le menuisier y répond par un devis envoyé par e-mail, que le client accepte et règle en ligne.
export default function ProjectRequestDialog({ open, onOpenChange, getShare, price, unavailableReason = null }: ProjectRequestDialogProps) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [addresses, setAddresses] = useState<QuoteAddresses>(EMPTY_QUOTE_ADDRESSES);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentLink, setSentLink] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState('');

  // Le message d'erreur disparaît dès que le client corrige le formulaire
  const update = (field: keyof typeof EMPTY_FORM) => (event: { target: { value: string } }) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
    setError(null);
  };
  const updateAddresses = (change: Partial<QuoteAddresses>) => {
    setAddresses((current) => ({ ...current, ...change }));
    setError(null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.firstName.trim() || !form.lastName.trim()) {
      setError('Indiquez votre prénom et votre nom : ils figureront sur le devis.');
      return;
    }
    if (!form.email.trim()) {
      setError('Indiquez votre e-mail : le devis vous y est envoyé.');
      return;
    }
    const addressError = quoteAddressError(addresses);
    if (addressError) {
      setError(addressError);
      return;
    }
    // La demande porte le prix que le client voit : jamais un ancien prix ni un prix faux
    if (price === null) {
      setError(
        unavailableReason
          ? `Le prix de ce meuble ne peut pas être calculé : ${unavailableReason}`
          : 'Le prix est en cours de calcul, réessayez dans un instant.',
      );
      return;
    }
    setSending(true);
    setError(null);
    try {
      const share = await getShare();
      const { installation_address, customer_address } = quoteAddressFields(addresses);
      await sendProjectRequest({ ...form, installationAddress: installation_address, customerAddress: customer_address, shareCode: share.code, price });
      setSentLink(share.link);
      setSentTo(form.email.trim());
      setForm(EMPTY_FORM);
      setAddresses(EMPTY_QUOTE_ADDRESSES);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Votre demande n'a pas pu être envoyée.");
    } finally {
      setSending(false);
    }
  };

  const changeOpen = (isOpen: boolean) => {
    if (sending) return;
    if (!isOpen) {
      setSentLink(null);
      setError(null);
    }
    onOpenChange(isOpen);
  };

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="max-h-[90vh] overflow-y-auto bg-white sm:max-w-[460px]">
        {sentLink ? (
          <>
            <DialogHeader>
              <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-am-mist/40">
                <Check className="h-6 w-6 text-am-navy" />
              </div>
              <DialogTitle>Demande de devis envoyée</DialogTitle>
              <DialogDescription>
                Un menuisier étudie votre meuble et vous envoie son devis à <strong className="text-black">{sentTo}</strong>.
                Depuis cet e-mail, vous pourrez l&apos;accepter et le régler en ligne, le refuser, ou nous demander une
                modification.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-2">
              <p className="text-xs text-black/65">Gardez ce lien pour retrouver votre meuble :</p>
              <input
                readOnly
                value={sentLink}
                aria-label="Lien vers votre meuble"
                onFocus={(event) => event.currentTarget.select()}
                className="w-full border border-black/10 bg-am-paper px-2 py-2 font-mono text-[11px] text-black/70"
                style={{ borderRadius: '2px' }}
              />
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link
                href="/"
                className="flex flex-1 items-center justify-center border-2 border-black/10 bg-white px-6 py-3 text-sm font-medium text-black transition-colors hover:border-am-navy"
                style={{ borderRadius: '2px' }}
              >
                Retour à l&apos;accueil
              </Link>
              <button
                type="button"
                onClick={() => changeOpen(false)}
                className="flex-1 bg-am-navy px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-am-navy/90"
                style={{ borderRadius: '2px' }}
              >
                Continuer à configurer
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
            <DialogHeader>
              <DialogTitle>Demander un devis</DialogTitle>
              <DialogDescription>
                Un menuisier vérifie votre meuble et vous envoie son devis par e-mail. Vous l&apos;acceptez ensuite en
                ligne, sans créer de compte.
              </DialogDescription>
            </DialogHeader>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="request-first-name">Prénom</Label>
                <Input id="request-first-name" value={form.firstName} onChange={update('firstName')} autoComplete="given-name" maxLength={100} required />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="request-last-name">Nom</Label>
                <Input id="request-last-name" value={form.lastName} onChange={update('lastName')} autoComplete="family-name" maxLength={100} required />
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="request-email">E-mail</Label>
              <Input id="request-email" type="email" value={form.email} onChange={update('email')} autoComplete="email" maxLength={200} required />
              <p className="text-[11px] text-black/65">Le devis vous est envoyé à cette adresse.</p>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="request-phone">Téléphone (facultatif)</Label>
              <Input id="request-phone" type="tel" value={form.phone} onChange={update('phone')} autoComplete="tel" maxLength={30} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="request-installation">Où sera posé le meuble ?</Label>
              <Input
                id="request-installation"
                value={addresses.installation}
                onChange={(event) => updateAddresses({ installation: event.target.value })}
                placeholder="Adresse, ou au moins la ville"
                maxLength={QUOTE_ADDRESS_MAX_LENGTH}
                required
              />
              <label className="flex items-center gap-2 text-[13px] text-black/80">
                <input
                  type="checkbox"
                  checked={addresses.livesElsewhere}
                  onChange={(event) => updateAddresses({ livesElsewhere: event.target.checked })}
                  className="h-4 w-4 accent-am-navy"
                />
                J&apos;habite à une autre adresse
              </label>
            </div>
            {addresses.livesElsewhere && (
              <div className="grid gap-2">
                <Label htmlFor="request-home">Votre adresse</Label>
                <Input
                  id="request-home"
                  value={addresses.home}
                  onChange={(event) => updateAddresses({ home: event.target.value })}
                  autoComplete="street-address"
                  placeholder="Rue, code postal, ville"
                  maxLength={QUOTE_ADDRESS_MAX_LENGTH}
                  required
                />
              </div>
            )}
            <div className="grid gap-2">
              <Label htmlFor="request-message">Vos questions (facultatif)</Label>
              <Textarea
                id="request-message"
                value={form.message}
                onChange={update('message')}
                placeholder="La pièce, une contrainte, un délai…"
                maxLength={5000}
                rows={3}
              />
            </div>
            {error && (
              <p role="alert" className="text-sm text-am-wine">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={sending}
              className="flex h-12 items-center justify-center gap-2 bg-am-wine px-6 text-sm font-medium text-white transition-colors hover:bg-am-wine/90 disabled:cursor-not-allowed disabled:opacity-50"
              style={{ borderRadius: '2px' }}
            >
              {sending ? 'Envoi…' : 'Envoyer ma demande de devis'}
            </button>
            <p className="text-[11px] leading-relaxed text-black/65">
              Ces informations servent uniquement à préparer votre devis et à suivre votre projet. Elles sont conservées
              3 ans après notre dernier échange, ou avec votre commande si vous acceptez le devis. Pour les faire
              supprimer :{' '}
              <a href={`mailto:${CONTACT_EMAIL}`} className="underline hover:text-black">
                {CONTACT_EMAIL}
              </a>
              .{' '}
              <Link href="/confidentialite" className="underline hover:text-black">
                Politique de confidentialité
              </Link>
            </p>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

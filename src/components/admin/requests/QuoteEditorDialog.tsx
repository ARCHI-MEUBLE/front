import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { IconEye, IconLoader2, IconSend } from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { formatPrice } from '@/lib/format';
import { quoteAdminApi, quoteSchedule, type QuoteDraftInput, type RequestDetail } from '@/lib/quoteApi';

interface QuoteEditorDialogProps {
  open: boolean;
  detail: RequestDetail;
  onOpenChange: (open: boolean) => void;
  onIssued: () => void;
}

type Form = {
  furniture_name: string;
  designation: string;
  share: string;
  price: string;
  shipping_amount: string;
  deposit_percentage: string;
  lead_time: string;
  valid_days: string;
  message: string;
};

const VALIDITY = ['15', '30', '45', '60'];

// Repart du dernier devis envoyé (nouvelle version après une demande de modification), sinon des valeurs proposées
// par le backend : estimation du configurateur, livraison calculée, acompte par défaut de la grille de prix.
function initialForm(detail: RequestDetail): Form {
  const last = detail.quotes[0];
  const { defaults } = detail;
  return {
    furniture_name: last?.furniture_name ?? defaults.furniture_name,
    designation: '',
    share: '',
    price: last ? String(Number(last.price)) : defaults.price !== null ? String(Math.round(defaults.price)) : '',
    shipping_amount: last ? String(Number(last.shipping_amount)) : String(defaults.shipping_amount),
    deposit_percentage: last ? String(Number(last.deposit_percentage)) : String(defaults.deposit_percentage),
    lead_time: last?.lead_time ?? '',
    valid_days: String(defaults.valid_days),
    message: '',
  };
}

const toNumber = (value: string) => Number(value.replace(',', '.'));

export function QuoteEditorDialog({ open, detail, onOpenChange, onIssued }: QuoteEditorDialogProps) {
  const [form, setForm] = useState<Form>(() => initialForm(detail));
  const [busy, setBusy] = useState<'preview' | 'send' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { request, furniture } = detail;

  useEffect(() => {
    if (open) {
      setForm(initialForm(detail));
      setError(null);
    }
  }, [open, detail]);

  const set = (key: keyof Form) => (event: { target: { value: string } }) => {
    setForm((current) => ({ ...current, [key]: event.target.value }));
    setError(null);
  };

  const price = toNumber(form.price);
  const shipping = toNumber(form.shipping_amount || '0');
  const deposit = toNumber(form.deposit_percentage || '0');
  const total = Number.isFinite(price) && Number.isFinite(shipping) ? price + shipping : NaN;
  const schedule = useMemo(() => (Number.isFinite(total) && total > 0 ? quoteSchedule(total, deposit) : []), [total, deposit]);

  const input = (): QuoteDraftInput | null => {
    if (!form.furniture_name.trim()) return fail('Donnez un nom au meuble.');
    if (!(price > 0)) return fail('Indiquez le prix du meuble.');
    if (!(shipping >= 0)) return fail('La livraison ne peut pas être négative (0 = comprise).');
    if (!(deposit >= 0 && deposit <= 90)) return fail("L'acompte doit être entre 0 et 90 %.");
    if (!form.lead_time.trim()) return fail('Indiquez le délai de fabrication et de livraison.');
    return {
      request_id: request.id,
      furniture_name: form.furniture_name.trim(),
      designation: form.designation.trim() || undefined,
      share: form.share.trim() || undefined,
      price,
      shipping_amount: shipping,
      deposit_percentage: deposit,
      lead_time: form.lead_time.trim(),
      valid_days: Number(form.valid_days),
      message: form.message.trim() || undefined,
    };
  };

  function fail(message: string): null {
    setError(message);
    return null;
  }

  const preview = async () => {
    const draft = input();
    if (!draft) return;
    setBusy('preview');
    try {
      const blob = await quoteAdminApi.preview(draft);
      window.open(URL.createObjectURL(blob), '_blank');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Aperçu impossible');
    } finally {
      setBusy(null);
    }
  };

  const send = async () => {
    const draft = input();
    if (!draft) return;
    setBusy('send');
    try {
      const result = await quoteAdminApi.issue(draft);
      if (result.email_sent) toast.success(`Devis ${result.quote.number} envoyé à ${result.email_to}`);
      else toast.error(`Devis ${result.quote.number} créé, mais l'e-mail n'est pas parti : renvoyez-le depuis la demande.`);
      onOpenChange(false);
      onIssued();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Envoi impossible');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(value) => busy === null && onOpenChange(value)}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-[640px]">
        <DialogHeader>
          <DialogTitle>{detail.quotes.length > 0 ? 'Nouvelle version du devis' : 'Préparer le devis'}</DialogTitle>
          <DialogDescription>
            Envoyé en PDF à {request.email}, avec un lien pour l&apos;accepter et le payer en ligne.
            {detail.quotes.length > 0 && ' La version précédente sera marquée « remplacée ».'}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="quote-name">Nom du meuble</Label>
            <Input id="quote-name" value={form.furniture_name} onChange={set('furniture_name')} maxLength={150} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="quote-designation">Désignation sur le devis (facultatif)</Label>
            <Textarea
              id="quote-designation"
              rows={2}
              value={form.designation}
              onChange={set('designation')}
              maxLength={600}
              placeholder={furniture ? 'Automatique : nom, dimensions, matière, teinte' : `${form.furniture_name || 'Meuble'} — meuble sur mesure`}
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="grid gap-2">
              <Label htmlFor="quote-price">Prix du meuble TTC (€)</Label>
              <Input id="quote-price" inputMode="decimal" value={form.price} onChange={set('price')} />
              {detail.defaults.price !== null && (
                <p className="text-xs text-muted-foreground">Estimation du configurateur : {formatPrice(detail.defaults.price)}</p>
              )}
            </div>
            <div className="grid gap-2">
              <Label htmlFor="quote-shipping">Livraison TTC (€)</Label>
              <Input id="quote-shipping" inputMode="decimal" value={form.shipping_amount} onChange={set('shipping_amount')} />
              <p className="text-xs text-muted-foreground">0 = livraison comprise</p>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="quote-deposit">Acompte (%)</Label>
              <Input id="quote-deposit" inputMode="decimal" value={form.deposit_percentage} onChange={set('deposit_percentage')} />
              <p className="text-xs text-muted-foreground">0 = paiement intégral</p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_auto]">
            <div className="grid gap-2">
              <Label htmlFor="quote-lead-time">Délai de fabrication et de livraison</Label>
              <Input id="quote-lead-time" value={form.lead_time} onChange={set('lead_time')} maxLength={120} placeholder="ex. 6 à 8 semaines" />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="quote-validity">Valable</Label>
              <select
                id="quote-validity"
                value={form.valid_days}
                onChange={set('valid_days')}
                className="h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs"
              >
                {VALIDITY.map((days) => (
                  <option key={days} value={days}>
                    {days} jours
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="quote-message">Mot pour le client (facultatif)</Label>
            <Textarea id="quote-message" rows={3} value={form.message} onChange={set('message')} maxLength={3000} placeholder="Repris dans l'e-mail et sur le devis" />
          </div>
          <details className="rounded-md border px-3 py-2 text-sm">
            <summary className="cursor-pointer text-muted-foreground">Le meuble a été modifié depuis la demande ?</summary>
            <div className="mt-3 grid gap-2">
              <Label htmlFor="quote-share">Lien du meuble modifié</Label>
              <Input id="quote-share" value={form.share} onChange={set('share')} placeholder="…/configurator/1?partage=XXXXXXXX" />
              <p className="text-xs text-muted-foreground">
                Ouvrez le meuble, modifiez-le dans le configurateur, cliquez sur « Partager » et collez le lien ici : la
                commande reprendra ce meuble-là.
              </p>
            </div>
          </details>

          <div className="rounded-md bg-muted/60 p-3 text-sm" aria-live="polite">
            <div className="flex justify-between font-semibold">
              <span>Total TTC</span>
              <span>{Number.isFinite(total) && total > 0 ? formatPrice(total) : '—'}</span>
            </div>
            {schedule.map((step) => (
              <div key={step.type} className="mt-1 flex justify-between text-muted-foreground">
                <span>{step.label}</span>
                <span>{formatPrice(step.amount)}</span>
              </div>
            ))}
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={preview} disabled={busy !== null}>
            {busy === 'preview' ? <IconLoader2 className="animate-spin" /> : <IconEye />}
            Aperçu PDF
          </Button>
          <Button onClick={send} disabled={busy !== null}>
            {busy === 'send' ? <IconLoader2 className="animate-spin" /> : <IconSend />}
            Envoyer le devis
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

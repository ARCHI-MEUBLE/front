import { useState } from 'react';
import toast from 'react-hot-toast';
import { IconLoader2, IconPlus } from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatPrice } from '@/lib/format';
import { orderAdminApi, type SharedFurniturePreview } from '@/lib/orderAdminApi';

const EMPTY = {
  first_name: '',
  last_name: '',
  email: '',
  phone: '',
  billing_address: '',
  shipping_address: '',
  furniture_name: '',
  price: '',
  price_note: '',
  delivery_included: false,
};

// Commande créée par l'admin à partir d'une demande de projet : le client a envoyé son meuble par e-mail (lien
// « …?partage=XXXXXXXX »), sans compte. L'admin colle le lien, saisit le client et ses adresses (elles figureront sur
// la facture), ajuste le prix si besoin ; il n'a plus qu'à envoyer le lien de paiement depuis la commande créée.
export function OrderFromRequestDialog({ onCreated }: { onCreated: (orderId: number) => void }) {
  const [open, setOpen] = useState(false);
  const [share, setShare] = useState('');
  const [preview, setPreview] = useState<SharedFurniturePreview | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setShare('');
    setPreview(null);
    setForm(EMPTY);
    setError(null);
  };
  const set = (key: keyof typeof EMPTY, value: string | boolean) => setForm({ ...form, [key]: value });

  const loadPreview = async () => {
    setLoading(true);
    setError(null);
    try {
      const furniture = await orderAdminApi.previewShare(share.trim());
      setPreview(furniture);
      setForm((current) => ({
        ...current,
        furniture_name: current.furniture_name || furniture.name,
        price: current.price || (furniture.price !== null ? String(furniture.price) : ''),
      }));
    } catch (err) {
      setPreview(null);
      setError(err instanceof Error ? err.message : 'Lien introuvable');
    } finally {
      setLoading(false);
    }
  };

  const create = async () => {
    setLoading(true);
    setError(null);
    try {
      const price = Number(form.price.replace(',', '.'));
      const order = await orderAdminApi.createFromShare({
        share: share.trim(),
        ...form,
        price: Number.isFinite(price) && price > 0 ? price : undefined,
      });
      toast.success(`Commande ${order.order_number} créée : envoyez maintenant le lien de paiement`);
      setOpen(false);
      reset();
      onCreated(order.order_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Création impossible');
    } finally {
      setLoading(false);
    }
  };

  const price = Number(form.price.replace(',', '.'));
  const shipping = form.delivery_included ? 0 : preview?.shipping ?? 0;
  const field = (key: Exclude<keyof typeof EMPTY, 'delivery_included'>, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <div className="space-y-1.5">
      <Label htmlFor={`from-request-${key}`}>{label}</Label>
      <Input id={`from-request-${key}`} value={form[key]} onChange={(e) => set(key, e.target.value)} {...props} />
    </div>
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      <Button size="sm" onClick={() => setOpen(true)}>
        <IconPlus className="mr-1 h-4 w-4" /> Commande depuis une demande
      </Button>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Créer une commande depuis une demande</DialogTitle>
          <DialogDescription>
            Collez le lien du meuble reçu dans l&apos;e-mail « Nouvelle demande de projet », puis renseignez le client.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="from-request-share">Lien du meuble</Label>
            <div className="flex gap-2">
              <Input
                id="from-request-share"
                value={share}
                placeholder="https://…/configurator/1?partage=XXXXXXXX"
                onChange={(e) => {
                  setShare(e.target.value);
                  setPreview(null);
                }}
              />
              <Button type="button" variant="outline" onClick={loadPreview} disabled={loading || share.trim() === ''}>
                Vérifier
              </Button>
            </div>
          </div>

          {preview && (
            <div className="rounded-md border bg-muted/40 p-3 text-sm">
              <p className="font-medium">{preview.designation}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Prix estimé {preview.price !== null ? formatPrice(preview.price) : 'indisponible'} · livraison {formatPrice(preview.shipping)}
              </p>
            </div>
          )}

          {preview && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                {field('first_name', 'Prénom du client')}
                {field('last_name', 'Nom du client')}
                {field('email', 'E-mail (lien de paiement et facture)', { type: 'email' })}
                {field('phone', 'Téléphone')}
              </div>
              {field('billing_address', 'Adresse de facturation', { placeholder: 'N° et rue, code postal, ville, pays' })}
              {field('shipping_address', 'Adresse de livraison (si différente)')}
              <div className="grid gap-3 sm:grid-cols-2">
                {field('furniture_name', 'Nom du meuble')}
                {field('price', 'Prix du meuble TTC (€)', { inputMode: 'decimal' })}
              </div>
              {field('price_note', 'Raison du prix ajusté (interne)', { placeholder: 'Ex. remise accordée au téléphone' })}
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.delivery_included} onChange={(e) => set('delivery_included', e.target.checked)} />
                Livraison comprise dans le prix
              </label>
              <p className="text-sm">
                Total TTC : <strong>{Number.isFinite(price) && price > 0 ? formatPrice(price + shipping) : '—'}</strong>
                <span className="text-muted-foreground"> (livraison {formatPrice(shipping)})</span>
              </p>
            </>
          )}

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button onClick={create} disabled={loading || !preview}>
            {loading && <IconLoader2 className="mr-2 h-4 w-4 animate-spin" />}
            Créer la commande
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

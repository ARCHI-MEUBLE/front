import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { IconAlertTriangle, IconCircleCheck, IconLoader2, IconLock } from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { sirenError, sirenOf, vatNumberError, vatNumberFor } from '@/lib/companyIds';
import { InvoiceAdminApiError, invoiceAdminApi, type InvoiceSettings, type LockedPrefixes } from '@/lib/invoiceAdminApi';

type TextKey = {
  [K in keyof InvoiceSettings]: InvoiceSettings[K] extends string ? K : never;
}[keyof InvoiceSettings];

type FieldErrors = Partial<Record<keyof InvoiceSettings, string>>;

const SELECT_CLASS = 'h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs';

function Field({ id, label, help, error, children }: { id: string; label: string; help?: string; error?: string | null; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error && (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {error}
        </p>
      )}
      {help && <p className="text-xs text-muted-foreground">{help}</p>}
    </div>
  );
}

// Mentions légales des factures. Ce que le site ne peut pas savoir (SIREN, statut, régime de TVA, assurance…) se règle
// ici ; une facture déjà émise ne change jamais, les réglages valent pour les suivantes. SIREN et n° de TVA sont
// contrôlés à la saisie (clés de contrôle), et un préfixe de numérotation déjà utilisé cette année ne change plus.
export function InvoiceSettingsForm({ onSaved }: { onSaved?: (missing: string[]) => void }) {
  const [settings, setSettings] = useState<InvoiceSettings | null>(null);
  const [missing, setMissing] = useState<string[]>([]);
  const [locked, setLocked] = useState<LockedPrefixes>({ invoice_prefix: false, credit_note_prefix: false });
  const [serverErrors, setServerErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    invoiceAdminApi
      .settings()
      .then((data) => {
        setSettings(data.settings);
        setMissing(data.missing);
        setLocked(data.locked_prefixes);
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  if (error && !settings) return <p className="text-sm text-destructive">{error}</p>;
  if (!settings) return <IconLoader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="Chargement" />;

  const company = settings.legal_status === 'societe';
  const vat = settings.vat_regime === 'standard';
  const errors: FieldErrors = {
    ...serverErrors,
    siren: sirenError(settings.siren) ?? undefined,
    vat_number: (vat ? vatNumberError(settings.vat_number, settings.siren) : null) ?? undefined,
  };
  const hasErrors = Object.values(errors).some(Boolean);
  const siren = sirenOf(settings.siren);
  const suggestedVat = vat && siren !== null && settings.vat_number.replace(/\s+/g, '').toUpperCase() !== vatNumberFor(siren) ? vatNumberFor(siren) : null;

  const set = <K extends keyof InvoiceSettings>(key: K, value: InvoiceSettings[K]) => {
    setSettings({ ...settings, [key]: value });
    if (serverErrors[key]) setServerErrors({ ...serverErrors, [key]: undefined });
  };
  const text = (key: TextKey, label: string, help?: string, placeholder?: string, disabled = false) => (
    <Field id={`invoice-${key}`} label={label} help={help} error={errors[key]}>
      <Input
        id={`invoice-${key}`}
        value={settings[key]}
        placeholder={placeholder}
        disabled={disabled}
        aria-invalid={errors[key] ? true : undefined}
        aria-describedby={errors[key] ? `invoice-${key}-error` : undefined}
        onChange={(e) => set(key, e.target.value)}
      />
    </Field>
  );
  const area = (key: TextKey, label: string, help?: string, placeholder?: string) => (
    <Field id={`invoice-${key}`} label={label} help={help}>
      <Textarea id={`invoice-${key}`} rows={3} value={settings[key]} placeholder={placeholder} onChange={(e) => set(key, e.target.value)} />
    </Field>
  );
  const lockHelp = (isLocked: boolean, help: string) =>
    isLocked ? 'Verrouillé jusqu’au 31 décembre : des documents ont déjà été émis avec ce préfixe cette année.' : help;

  const save = async () => {
    setSaving(true);
    try {
      const data = await invoiceAdminApi.saveSettings(settings);
      setSettings(data.settings);
      setMissing(data.missing);
      setLocked(data.locked_prefixes);
      setServerErrors({});
      onSaved?.(data.missing);
      toast.success('Mentions des factures enregistrées');
    } catch (err) {
      if (err instanceof InvoiceAdminApiError) setServerErrors(err.fieldErrors);
      toast.error(err instanceof Error ? err.message : 'Enregistrement impossible');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {missing.length > 0 ? (
        <div role="alert" className="flex gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <IconAlertTriangle className="mt-0.5 h-5 w-5 flex-shrink-0" />
          <div>
            <p className="font-medium">Factures non conformes tant que ces mentions manquent :</p>
            <ul className="mt-1 list-disc pl-5">
              {missing.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
          <IconCircleCheck className="h-5 w-5" /> Toutes les mentions obligatoires sont renseignées.
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Entreprise</CardTitle>
          <CardDescription>Identité du vendeur, imprimée en tête et en pied de chaque facture.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          {text('seller_name', 'Dénomination sociale (ou nom et prénom pour un EI)')}
          <Field id="invoice-legal_status" label="Statut juridique">
            <select id="invoice-legal_status" className={SELECT_CLASS} value={settings.legal_status} onChange={(e) => set('legal_status', e.target.value as InvoiceSettings['legal_status'])}>
              <option value="">À choisir</option>
              <option value="societe">Société (SAS, SARL, EURL…)</option>
              <option value="entrepreneur_individuel">Entrepreneur individuel (EI, micro-entreprise)</option>
            </select>
          </Field>
          {company && text('legal_form', 'Forme juridique', undefined, 'SAS, SARL, EURL…')}
          {company && text('share_capital', 'Capital social', undefined, '1 000 €')}
          {text('address', 'Adresse du siège (ou de domiciliation)')}
          {text('siren', 'SIREN ou SIRET', '9 chiffres (SIREN) ou 14 chiffres (SIRET), contrôlés à la saisie.')}
          {text('registration', 'Immatriculation', 'Ex. « RCS Lille Métropole », « Répertoire des métiers n° … » ou « RNE ».')}
          {text('phone', 'Téléphone')}
          {text('email', 'E-mail')}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">TVA</CardTitle>
          <CardDescription>Les prix du site sont TTC : le HT et la TVA sont calculés à partir du taux ci-dessous.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <Field id="invoice-vat_regime" label="Régime de TVA">
            <select id="invoice-vat_regime" className={SELECT_CLASS} value={settings.vat_regime} onChange={(e) => set('vat_regime', e.target.value as InvoiceSettings['vat_regime'])}>
              <option value="standard">Assujetti à la TVA</option>
              <option value="franchise">Franchise en base (pas de TVA facturée)</option>
            </select>
          </Field>
          {vat ? (
            <>
              <Field id="invoice-vat_rate" label="Taux de TVA (%)">
                <Input id="invoice-vat_rate" type="number" min={0} max={100} step={0.1} value={settings.vat_rate} onChange={(e) => set('vat_rate', Number(e.target.value))} />
              </Field>
              <div className="space-y-1.5">
                {text('vat_number', 'N° de TVA intracommunautaire', undefined, 'FR00123456789')}
                {suggestedVat && (
                  <button type="button" onClick={() => set('vat_number', suggestedVat)} className="text-xs font-medium text-primary underline hover:no-underline">
                    Utiliser {suggestedVat}, calculé à partir du SIREN
                  </button>
                )}
              </div>
              <label className="flex items-start gap-2 text-sm md:col-span-2">
                <input type="checkbox" className="mt-1" checked={settings.vat_on_debits} onChange={(e) => set('vat_on_debits', e.target.checked)} />
                <span>
                  Option pour le paiement de la TVA d&apos;après les débits
                  <span className="block text-xs text-muted-foreground">À cocher seulement si cette option a été choisie auprès des impôts.</span>
                </span>
              </label>
            </>
          ) : (
            <div className="md:col-span-2">
              {area(
                'franchise_mention',
                'Mention de franchise',
                "Depuis le 1er septembre 2026, la référence devient l'art. L. 223-3 du CIBS ; l'ancienne (art. 293 B du CGI) reste tolérée jusqu'à fin 2027. À confirmer avec votre comptable."
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Mentions légales</CardTitle>
          <CardDescription>Imprimées en bas de chaque facture. Laissez vide ce qui ne vous concerne pas.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {area('payment_terms', 'Conditions de paiement et escompte')}
          {area('late_penalties', 'Pénalités de retard', "L'indemnité forfaitaire de 40 € ne s'applique qu'aux clients professionnels.")}
          {area('legal_guarantee', 'Garanties légales (clients particuliers)')}
          {area('insurance', 'Assurance professionnelle', 'Obligatoire pour une activité artisanale : assureur, n° de contrat et couverture géographique.', 'Assureur, contrat n° …, couverture France métropolitaine')}
          {area('other_mentions', 'Autres mentions', undefined, "Ex. « Membre d'une association agréée, le règlement par chèque et carte bancaire est accepté »")}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            Numérotation
            {(locked.invoice_prefix || locked.credit_note_prefix) && <IconLock className="h-4 w-4 text-muted-foreground" aria-hidden="true" />}
          </CardTitle>
          <CardDescription>
            Format PRÉFIXE-ANNÉE-NUMÉRO (ex. FAC-2026-00001), sans trou, repart à 1 chaque année. Un préfixe ne change plus une fois un document
            émis dans l&apos;année : la série doit rester continue.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          {text('invoice_prefix', 'Préfixe des factures', lockHelp(locked.invoice_prefix, 'Lettres et chiffres, 8 au plus.'), undefined, locked.invoice_prefix)}
          {text('credit_note_prefix', 'Préfixe des avoirs (remboursements)', lockHelp(locked.credit_note_prefix, 'Différent de celui des factures.'), undefined, locked.credit_note_prefix)}
        </CardContent>
      </Card>

      <div className="flex items-center justify-end gap-3">
        <p className="text-xs text-muted-foreground">
          {hasErrors ? 'Corrigez les champs en rouge pour enregistrer.' : 'Les factures déjà émises ne changent pas.'}
        </p>
        <Button onClick={save} disabled={saving || hasErrors}>
          {saving && <IconLoader2 className="mr-2 h-4 w-4 animate-spin" />}
          Enregistrer
        </Button>
      </div>
    </div>
  );
}

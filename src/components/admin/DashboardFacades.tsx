"use client"

import { useState, useEffect, useId } from 'react';
import toast from 'react-hot-toast';
import {
  IconRefresh,
  IconCurrencyEuro,
  IconRuler,
  IconCheck,
  IconPalette,
  IconAlertTriangle,
} from '@tabler/icons-react';
import { formatEuro } from '@/components/admin/pricing/gridUnits';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { AdminTabsList, AdminTabsTrigger } from '@/components/admin/AdminTabs';
import { goToSection } from '@/components/admin/pricing/goToSection';
import { facadeColorGroups } from '@/components/facades/facadeColors';
import { displayColorName } from '@/lib/displayNames';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';

// Couleur proposée sur le configurateur de façades : une couleur active d'Échantillons, au prix au m² des meubles
interface FacadeColor {
  id: number;
  sample_color_id: number;
  name: string;
  material: string;
  color_hex: string;
  texture_url: string | null;
  // Prix au m² facturé : base × majoration façade de la grille (comme une porte de meuble), ou prix de secours
  price_per_m2: number;
  base_price_per_m2: number;
  // D'où vient le prix : celui de la couleur, celui de sa matière (Prix › Matières) ou le prix de secours des façades
  price_source: 'color' | 'material' | 'default';
}

const PRICE_SOURCE_LABEL: Record<FacadeColor['price_source'], string> = {
  color: 'Prix de la couleur',
  material: 'Prix de la matière',
  default: 'Prix de secours des façades',
};

interface FacadeSetting {
  id: number;
  setting_key: string;
  setting_value: string;
  description: string;
  updated_at: string;
}

// Un réglage de facade_settings tel que l'admin le saisit. « percent » : stocké en ratio (0.05), saisi en % (5).
interface FacadeField {
  key: string;
  title: string;
  kind: 'mm' | 'eur' | 'eur_m2' | 'percent';
  min: number;
  max: number;
  step: number;
  description?: string;
  showCm?: boolean;
}

const SUFFIX: Record<FacadeField['kind'], string> = { mm: 'mm', eur: '€', eur_m2: '€/m²', percent: '%' };

const DIMENSION_FIELDS: FacadeField[] = [
  { key: 'max_width', title: 'Largeur maximale', kind: 'mm', min: 100, max: 5000, step: 1, showCm: true },
  { key: 'max_height', title: 'Hauteur maximale', kind: 'mm', min: 100, max: 5000, step: 1, showCm: true },
  { key: 'fixed_depth', title: 'Épaisseur fixe', kind: 'mm', min: 5, max: 100, step: 1 },
  {
    key: 'hinge_edge_margin',
    title: 'Marge des charnières',
    kind: 'mm',
    min: 10,
    max: 1000,
    step: 1,
    showCm: true,
    description: 'Distance minimale entre les premiers/derniers trous de charnières et les bords haut/bas de la façade.',
  },
  {
    key: 'hinge_hole_diameter',
    title: 'Diamètre des trous',
    kind: 'mm',
    min: 5,
    max: 60,
    step: 1,
    description: 'Diamètre des trous de charnières : 26 mm ou 35 mm en standard.',
  },
];

const PRICING_FIELDS: FacadeField[] = [
  {
    key: 'hinge_base_price',
    title: 'Prix d’une charnière',
    kind: 'eur',
    min: 0,
    max: 100000,
    step: 0.01,
    description: 'Prix TTC de chaque charnière posée (0 = charnières offertes).',
  },
  {
    key: 'hinge_coefficient',
    title: 'Supplément par charnière',
    kind: 'percent',
    min: 0,
    max: 100,
    step: 0.1,
    description: 'Majoration de la façade (surface + charnières), par charnière. Exemple : 5 % × 3 charnières = +15 %.',
  },
  {
    key: 'material_price_per_m2',
    title: 'Prix au m² de secours',
    kind: 'eur_m2',
    min: 0,
    max: 100000,
    step: 0.01,
    description:
      'Les façades sont comptées comme les portes des meubles : prix au m² de la couleur, sinon de sa matière (Prix & livraison › Matières), × majoration façade (Portes & tiroirs). Ce prix ne sert qu’aux couleurs sans aucun prix.',
  },
];

// Valeur stockée -> texte du champ (0.05 en % -> « 5 »)
function toInput(field: FacadeField, stored: string | undefined): string {
  if (stored === undefined || stored.trim() === '') return '';
  const n = Number(stored);
  if (!Number.isFinite(n)) return stored;
  return field.kind === 'percent' ? String(Math.round(n * 100 * 10_000) / 10_000) : String(n);
}

// Texte du champ -> valeur à stocker, ou message d'erreur
function fromInput(field: FacadeField, raw: string): { ok: true; value: string } | { ok: false; error: string } {
  const text = raw.trim().replace(',', '.');
  if (text === '') return { ok: false, error: 'Indiquez une valeur.' };
  const n = Number(text);
  if (!Number.isFinite(n)) return { ok: false, error: 'Nombre attendu.' };
  if (field.kind === 'mm' && !Number.isInteger(n)) return { ok: false, error: 'Nombre entier de millimètres attendu.' };
  if (n < field.min || n > field.max) {
    return { ok: false, error: `Entre ${field.min.toLocaleString('fr-FR')} et ${field.max.toLocaleString('fr-FR')} ${SUFFIX[field.kind]}.` };
  }
  return { ok: true, value: field.kind === 'percent' ? String(Math.round((n / 100) * 1_000_000) / 1_000_000) : String(n) };
}

function describeStored(field: FacadeField, stored: string): string {
  const n = Number(stored);
  if (!Number.isFinite(n)) return stored;
  if (field.kind === 'eur') return formatEuro(n);
  if (field.kind === 'eur_m2') return `${formatEuro(n)}/m²`;
  if (field.kind === 'percent') return `${(n * 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} %`;
  return `${n.toLocaleString('fr-FR')} mm`;
}

// Message d'erreur du backend (facade-settings répond { success: false, message })
async function putSetting(key: string, value: string): Promise<void> {
  let response: Response;
  try {
    response = await fetch('/backend/api/facade-settings.php', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ setting_key: key, setting_value: value }),
    });
  } catch {
    throw new Error('Le serveur ne répond pas, réessayez.');
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.success) {
    throw new Error(data?.message || data?.error || `Enregistrement refusé (${response.status})`);
  }
}

export function DashboardFacades() {
  const [colors, setColors] = useState<FacadeColor[]>([]);
  const [settings, setSettings] = useState<FacadeSetting[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState('colors');

  useEffect(() => {
    fetchData();
  }, []);

  // silent : rechargement après un enregistrement, sans démonter les onglets (on reste sur l'onglet ouvert)
  const fetchData = async (silent = false) => {
    if (!silent) setLoading(true);
    setLoadError(null);
    const problems: string[] = [];
    try {
      const [colorsRes, settingsRes] = await Promise.all([
        fetch('/backend/api/facade-colors.php'),
        fetch('/backend/api/facade-settings.php'),
      ]);

      // Vérifier si les réponses sont OK avant de parser le JSON
      if (colorsRes.ok) {
        const text = await colorsRes.text();
        try {
          const colorsData = JSON.parse(text);
          if (colorsData.success) {
            setColors(colorsData.data || []);
          }
        } catch {
          console.error('Erreur parsing colors:', text.substring(0, 100));
          problems.push('couleurs illisibles');
        }
      } else {
        problems.push(`couleurs (${colorsRes.status})`);
      }

      if (settingsRes.ok) {
        const text = await settingsRes.text();
        try {
          const settingsData = JSON.parse(text);
          if (settingsData.success) {
            setSettings(settingsData.data || []);
          }
        } catch {
          console.error('Erreur parsing settings:', text.substring(0, 100));
          problems.push('réglages illisibles');
        }
      } else {
        problems.push(`réglages (${settingsRes.status})`);
      }
    } catch (error) {
      console.error('Erreur:', error);
      problems.push('le serveur ne répond pas');
    } finally {
      setLoadError(problems.length ? `Chargement incomplet : ${problems.join(', ')}.` : null);
      setLoading(false);
    }
  };

  const defaultSetting = settings.find((s) => s.setting_key === 'material_price_per_m2');
  const defaultPricePerM2 = defaultSetting && Number.isFinite(Number(defaultSetting.setting_value)) ? Number(defaultSetting.setting_value) : null;

  return (
    <div className="px-4 lg:px-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-xl font-semibold tracking-tight">Gestion des Façades</h3>
          <p className="text-sm text-muted-foreground">
            Couleurs, dimensions et tarification des façades. Prix TTC.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
          <Button onClick={() => fetchData()} variant="outline" className="flex-1 sm:flex-none">
            <IconRefresh className="w-4 h-4 mr-2" />
            Actualiser
          </Button>
        </div>
      </div>

      {loadError && !loading && (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" role="alert">
          {loadError}
        </p>
      )}

      {/* Tabs */}
      <Card>
        <CardContent className="pt-6">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <IconRefresh className="w-6 h-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <Tabs value={tab} onValueChange={setTab} className="w-full">
              <AdminTabsList className="mb-6 grid grid-cols-1 sm:grid-cols-3">
                <AdminTabsTrigger value="colors" size="section" icon={<IconPalette />} hint="Celles d'Échantillons, au prix des meubles">
                  Couleurs ({colors.length})
                </AdminTabsTrigger>
                <AdminTabsTrigger value="settings" size="section" icon={<IconRuler />} hint="Dimensions et charnières">
                  Paramètres
                </AdminTabsTrigger>
                <AdminTabsTrigger value="pricing" size="section" icon={<IconCurrencyEuro />} hint="Prix au m² et des charnières">
                  Tarification
                </AdminTabsTrigger>
              </AdminTabsList>

              {/* Couleurs : lecture seule, elles se gèrent dans Échantillons et leurs prix dans Prix & livraison */}
              <TabsContent value="colors" className="space-y-6">
                <FacadeColorsPanel colors={colors} defaultPricePerM2={defaultPricePerM2} />
              </TabsContent>

              {/* Settings Tab */}
              <TabsContent value="settings" className="space-y-6">
                <SettingsForm
                  fields={DIMENSION_FIELDS}
                  settings={settings}
                  onUpdate={() => fetchData(true)}
                  icon="ruler"
                  submitLabel="Enregistrer les paramètres"
                  gridClassName="md:grid-cols-2"
                />
              </TabsContent>

              {/* Pricing Tab */}
              <TabsContent value="pricing" className="space-y-6">
                <SettingsForm
                  fields={PRICING_FIELDS}
                  settings={settings}
                  onUpdate={() => fetchData(true)}
                  icon="euro"
                  submitLabel="Enregistrer la tarification"
                  gridClassName="md:grid-cols-2 lg:grid-cols-3"
                  footer={(values) => <PricingExample values={values} />}
                />
              </TabsContent>
            </Tabs>
          )}
        </CardContent>
      </Card>

    </div>
  );
}

// Couleurs du configurateur de façades, en lecture seule : elles viennent d'Échantillons et leur prix au m² des
// meubles. Les modifier ici créerait un second catalogue à tenir à jour.
function FacadeColorsPanel({ colors, defaultPricePerM2 }: { colors: FacadeColor[]; defaultPricePerM2: number | null }) {
  const groups = facadeColorGroups(colors);
  const withoutPrice = colors.filter((color) => color.price_source === 'default').length;
  return (
    <>
      <div className="space-y-3 rounded-lg border border-primary/20 bg-primary/5 p-4 text-sm">
        <p>
          Les façades proposent les couleurs actives d&apos;<span className="font-medium">Matériaux &amp; couleurs</span> et sont
          comptées comme les portes des meubles : prix au m² de la couleur s&apos;il est renseigné, sinon celui de sa matière,
          multiplié par la majoration façade (Prix & livraison › Portes & tiroirs). Ajoutez une couleur ou changez un prix
          dans ces sections : le configurateur de façades, le panier et les commandes suivent.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => goToSection('samples')}>
            <IconPalette className="mr-2 h-4 w-4" />
            Couleurs et prix par couleur
          </Button>
          <Button variant="outline" size="sm" onClick={() => goToSection('pricing')}>
            <IconCurrencyEuro className="mr-2 h-4 w-4" />
            Prix & livraison › Matières
          </Button>
        </div>
      </div>

      {withoutPrice > 0 && (
        <p className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" role="status">
          <IconAlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
          <span>
            {withoutPrice} couleur{withoutPrice > 1 ? 's' : ''} sans prix ni prix de matière : façade comptée au prix de secours
            {defaultPricePerM2 !== null ? ` (${formatEuro(defaultPricePerM2)}/m²)` : ''}. Donnez un prix à leur matière dans
            Prix & livraison › Matières.
          </span>
        </p>
      )}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Couleur</TableHead>
            <TableHead>Nom</TableHead>
            <TableHead>Matière</TableHead>
            <TableHead className="text-right">Prix/m²</TableHead>
            <TableHead>Origine du prix</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {colors.length === 0 ? (
            <TableRow>
              <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                Aucune couleur active dans Matériaux &amp; couleurs : le configurateur de façades n&apos;en propose aucune.
              </TableCell>
            </TableRow>
          ) : (
            groups.flatMap((group) =>
              group.colors.map((color) => (
                <TableRow key={color.sample_color_id}>
                  <TableCell>
                    <div
                      className="h-10 w-10 overflow-hidden rounded-lg border shadow-sm"
                      style={{
                        backgroundColor: color.color_hex || '#E5E7EB',
                        backgroundImage: color.texture_url ? `url(${color.texture_url})` : undefined,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                      }}
                    />
                  </TableCell>
                  <TableCell className="font-medium">{displayColorName(color.name)}</TableCell>
                  <TableCell>{group.label}</TableCell>
                  <TableCell className="text-right">
                    <span className="font-medium">{formatEuro(Number(color.price_per_m2))}/m²</span>
                    {color.price_source !== 'default' && Number(color.base_price_per_m2) !== Number(color.price_per_m2) && (
                      <span className="block text-xs text-muted-foreground">
                        {formatEuro(Number(color.base_price_per_m2))} × {formatFactor(Number(color.price_per_m2) / Number(color.base_price_per_m2))}
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant={color.price_source === 'default' ? 'secondary' : 'outline'}>{PRICE_SOURCE_LABEL[color.price_source]}</Badge>
                  </TableCell>
                </TableRow>
              )),
            )
          )}
        </TableBody>
      </Table>
    </>
  );
}

// Majoration affichée à la française : 1.3 -> « 1,3 »
function formatFactor(value: number): string {
  return value.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
}

// Formulaire d'un groupe de réglages : composant de module (et non défini dans le rendu), pour que les champs
// gardent le focus pendant la saisie
function SettingsForm({
  fields,
  settings,
  onUpdate,
  icon,
  submitLabel,
  gridClassName,
  footer,
}: {
  fields: FacadeField[];
  settings: FacadeSetting[];
  onUpdate: () => void;
  icon: 'ruler' | 'euro';
  submitLabel: string;
  gridClassName: string;
  // Rendu sous les cartes à partir des valeurs saisies (exemple chiffré)
  footer?: (values: Record<string, number | null>) => React.ReactNode;
}) {
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  const stored = (key: string) => settings.find((s) => s.setting_key === key)?.setting_value;

  // Valeurs rechargées (après un enregistrement) : le formulaire les reprend
  useEffect(() => {
    const data: Record<string, string> = {};
    for (const field of fields) {
      data[field.key] = toInput(field, settings.find((s) => s.setting_key === field.key)?.setting_value);
    }
    setFormData(data);
    setErrors({});
  }, [settings, fields]);

  const present = fields.filter((field) => stored(field.key) !== undefined);
  const missing = fields.filter((field) => stored(field.key) === undefined);

  // Valeurs saisies valides, au format stocké (pour l'exemple chiffré)
  const values: Record<string, number | null> = {};
  for (const field of fields) {
    const result = fromInput(field, formData[field.key] ?? '');
    values[field.key] = result.ok ? Number(result.value) : null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    const changes: { field: FacadeField; value: string }[] = [];
    for (const field of present) {
      const raw = formData[field.key] ?? '';
      if (raw.trim() === toInput(field, stored(field.key)).trim()) continue;
      const result = fromInput(field, raw);
      if (result.ok) changes.push({ field, value: result.value });
      else nextErrors[field.key] = result.error;
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      toast.error('Corrigez les valeurs signalées avant d’enregistrer.');
      return;
    }
    if (changes.length === 0) {
      toast('Aucune modification à enregistrer.');
      return;
    }

    setLoading(true);
    const failed: Record<string, string> = {};
    for (const { field, value } of changes) {
      try {
        await putSetting(field.key, value);
      } catch (error) {
        failed[field.key] = error instanceof Error ? error.message : 'Enregistrement impossible';
      }
    }
    setLoading(false);
    const saved = changes.length - Object.keys(failed).length;
    if (saved > 0) {
      toast.success(saved > 1 ? `${saved} réglages enregistrés` : 'Réglage enregistré');
      onUpdate();
    }
    if (Object.keys(failed).length > 0) {
      setErrors(failed);
      toast.error('Certains réglages n’ont pas été enregistrés.');
    }
  };

  return (
    <div className="space-y-6">
      {missing.length > 0 && (
        <div className="flex gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" role="alert">
          <IconAlertTriangle className="mt-0.5 size-4 shrink-0" />
          <p>
            {missing.length > 1 ? 'Ces réglages n’existent' : 'Ce réglage n’existe'} pas encore en base :{' '}
            {missing.map((f) => f.title).join(', ')}. Le calcul utilise une valeur de secours et{' '}
            {missing.length > 1 ? 'ils ne peuvent' : 'il ne peut'} pas être enregistré{missing.length > 1 ? 's' : ''} tant
            que la mise à jour de la base de données n&apos;a pas été appliquée.
          </p>
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className={`grid gap-4 ${gridClassName}`}>
          {fields.map((field) => (
            <SettingCard
              key={field.key}
              field={field}
              icon={icon}
              value={formData[field.key] ?? ''}
              stored={stored(field.key)}
              error={errors[field.key]}
              onChange={(value) => {
                setFormData((prev) => ({ ...prev, [field.key]: value }));
                setErrors((prev) => {
                  const next = { ...prev };
                  delete next[field.key];
                  return next;
                });
              }}
            />
          ))}
        </div>

        {footer?.(values)}

        <div className="flex justify-end">
          <Button type="submit" disabled={loading || present.length === 0}>
            <IconCheck className="w-4 h-4 mr-2" />
            {loading ? 'Enregistrement...' : submitLabel}
          </Button>
        </div>
      </form>
    </div>
  );
}

function SettingCard({
  field,
  icon,
  value,
  stored,
  error,
  onChange,
}: {
  field: FacadeField;
  icon: 'ruler' | 'euro';
  value: string;
  stored: string | undefined;
  error?: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const Icon = icon === 'ruler' ? IconRuler : IconCurrencyEuro;
  const missing = stored === undefined;
  const mm = Number(value);

  return (
    <Card className={missing ? 'border-amber-300' : undefined}>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <Icon className="w-4 h-4" />
          {field.title}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-end gap-4">
          <div className="flex-1 space-y-2">
            <Label htmlFor={id}>Valeur ({SUFFIX[field.kind]})</Label>
            <div className="relative">
              <Input
                id={id}
                type="number"
                inputMode="decimal"
                min={field.min}
                max={field.max}
                step={field.step}
                value={value}
                disabled={missing}
                onChange={(e) => onChange(e.target.value)}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${id}-error` : undefined}
                className="pr-12"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                {SUFFIX[field.kind]}
              </span>
            </div>
          </div>
          {field.showCm && value.trim() !== '' && Number.isFinite(mm) && (
            <div className="text-sm text-muted-foreground pb-2">= {(mm / 10).toLocaleString('fr-FR')} cm</div>
          )}
        </div>
        {error && (
          <p id={`${id}-error`} className="text-xs text-destructive" role="alert">
            {error}
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          {missing ? (
            <span className="text-amber-700">Réglage absent de la base : non enregistrable pour le moment.</span>
          ) : (
            <>Valeur actuelle : {describeStored(field, stored)}</>
          )}
        </p>
        {field.description && (
          <div className="p-3 bg-muted/50 rounded-lg">
            <p className="text-xs text-muted-foreground">{field.description}</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// Exemple chiffré avec les valeurs saisies : même formule que FacadePriceCalculator
function PricingExample({ values }: { values: Record<string, number | null> }) {
  const hinge = values.hinge_base_price;
  const coefficient = values.hinge_coefficient;
  const perM2 = values.material_price_per_m2;
  if (hinge === null || coefficient === null || perM2 === null) return null;
  const surface = 0.6 * 2;
  const hinges = 3;
  const base = surface * perM2 + hinges * hinge;
  const total = base * (1 + coefficient * hinges);
  return (
    <div className="rounded-lg border border-primary/20 bg-primary/5 p-4 text-sm">
      <p className="font-medium">Exemple avec ces valeurs</p>
      <p className="text-muted-foreground">
        Façade de 60 × 200 cm (1,2 m²) avec {hinges} charnières, au prix au m² de secours : (1,2 m² ×{' '}
        {formatEuro(perM2)} + {hinges} × {formatEuro(hinge)}) × (1 + {hinges} ×{' '}
        {(coefficient * 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} %) ={' '}
        <span className="font-semibold text-foreground">{formatEuro(Math.round(total * 100) / 100)}</span>
      </p>
    </div>
  );
}

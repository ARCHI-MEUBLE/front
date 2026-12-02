import { useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Minus, Plus, ShoppingBag } from 'lucide-react';
import { useCustomer } from '@/context/CustomerContext';
import { notifyCartChanged } from '@/lib/cartCount';
import { formatDecimal, formatPrice } from '@/lib/format';
import { displayColorName, displayMaterialName } from '@/lib/displayNames';
import { parsePlanLength } from '@/lib/configurator/planDimensions';
import StepNav from '@/components/configurator/steps/StepNav';
import StepIntro from '@/components/configurator/steps/StepIntro';
import StepSection from '@/components/configurator/steps/StepSection';
import ColorCheckBadge from '@/components/configurator/ColorCheckBadge';
import type { ConfigStep, StepDefinition } from '@/components/configurator/steps/steps';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { FacadeConfig, FacadeMaterial, HingeConfig, HingeType, OpeningDirection } from '@/types/facade';
import {
  FACADE_MIN_SIZE_MM,
  NO_HINGE,
  facadeMaxSize,
  facadePriceBreakdown,
  facadePricePerM2,
  facadeSizeIssue,
  type FacadePriceBreakdown,
  type FacadeSettings,
} from '@/components/facades/facadePricing';
import { HINGE_COUNTS, HINGE_TYPES, hingeTypeLabel, recommendedHingeCount } from '@/components/facades/facadeHinges';
import { facadeColorGroups, facadeMaterialKey, isSameFacadeColor } from '@/components/facades/facadeColors';

// Panneau du configurateur de façades : mêmes étapes, titres, curseurs et barre de prix que le configurateur de meubles
interface FacadeControlsProps {
  // Configuration complète, trous de charnières compris
  config: FacadeConfig;
  materials: FacadeMaterial[];
  // Réglages publics de l'admin (prix des charnières, majoration, dimensions maximales…)
  settings: FacadeSettings;
  onUpdateConfig: (config: Partial<FacadeConfig>) => void;
}

const FACADE_STEPS: StepDefinition[] = [
  {
    id: 1,
    label: 'Dimensions',
    title: 'Taille de la façade',
    hint: 'Largeur et hauteur en millimètres. Vous pouvez aussi taper « 45 cm » ou « 1,2 m ».',
    view: '3d',
  },
  { id: 2, label: 'Couleur', title: 'Couleur', hint: 'Choisissez la couleur ou le décor de la façade.', view: '3d' },
  {
    id: 3,
    label: 'Charnières',
    title: 'Charnières',
    hint: 'Nous perçons les trous et fournissons les charnières, ou vous prenez la façade seule.',
    view: '3d',
  },
  {
    id: 4,
    label: 'Récapitulatif',
    title: 'Récapitulatif',
    hint: 'Vérifiez votre façade, choisissez la quantité, puis ajoutez-la au panier.',
    view: '3d',
  },
];
const LAST_STEP = FACADE_STEPS.length;

const PRESETS = [
  { width: 400, height: 600 },
  { width: 500, height: 800 },
  { width: 600, height: 1000 },
  { width: 600, height: 2000 },
];

const MAX_QUANTITY = 50;

// Prix de la façade retenu par le serveur à l'ajout au panier (c'est lui qui est facturé)
async function fetchCartFacadePrice(id: string | number): Promise<number | null> {
  try {
    const response = await fetch('/backend/api/cart/facades.php', { credentials: 'include' });
    if (!response.ok) return null;
    const data = await response.json();
    const item = (data?.items ?? []).find((row: { id: unknown }) => String(row.id) === String(id));
    const price = Number(item?.unit_price);
    return item && Number.isFinite(price) ? price : null;
  } catch {
    return null;
  }
}

const mm = (value: number) => new Intl.NumberFormat('fr-FR').format(value);

export default function FacadeControls({ config, materials, settings, onUpdateConfig }: FacadeControlsProps) {
  const { isAuthenticated, requireIdentity } = useCustomer();
  const [step, setStep] = useState<ConfigStep>(1);
  const [visited, setVisited] = useState<Set<ConfigStep>>(() => new Set([1]));
  const [quantity, setQuantity] = useState(1);
  // Ajout confirmé, avec le prix unitaire retenu par le serveur (null : pas pu le relire)
  const [confirmation, setConfirmation] = useState<{ quantity: number; unitPrice: number | null } | null>(null);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  // Même formule que le serveur (FacadePriceCalculator) ; null si un réglage manque : prix calculé à l'ajout au panier
  const breakdown = facadePriceBreakdown(config, settings);
  const sizeIssue = facadeSizeIssue(config, settings);

  const goToStep = (next: ConfigStep) => {
    setStep(next);
    setVisited((previous) => new Set(previous).add(next));
    contentRef.current?.scrollTo({ top: 0 });
  };

  const addToCart = async () => {
    if (sizeIssue) {
      setAddError(sizeIssue);
      goToStep(1);
      return;
    }
    if (!isAuthenticated && !(await requireIdentity())) return;

    setAdding(true);
    setAddError(null);
    try {
      // Pas de prix envoyé : le serveur le calcule depuis la configuration et les réglages de l'admin
      const response = await fetch('/backend/api/cart/facades.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ config, quantity }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error || data?.message || "Erreur lors de l'ajout au panier");
      }
      const unitPrice = data?.id !== undefined ? await fetchCartFacadePrice(data.id) : null;
      setConfirmation({ quantity, unitPrice });
      notifyCartChanged();
    } catch (error) {
      console.error('Erreur:', error);
      setAddError(error instanceof Error ? error.message : "Erreur lors de l'ajout au panier");
    } finally {
      setAdding(false);
    }
  };

  const total = breakdown ? breakdown.unitPrice * quantity : null;

  return (
    <>
      <div className="flex flex-col border-t border-black/10 bg-am-paper lg:min-h-0 lg:w-[480px] lg:flex-none lg:border-l lg:border-t-0">
        <div className="flex-shrink-0 border-b border-black/10 px-4 pb-3 pt-4 sm:px-6">
          <StepNav steps={FACADE_STEPS} activeStep={step} visited={visited} onSelect={goToStep} />
        </div>

        <div ref={contentRef} className="px-4 pb-24 pt-5 sm:px-6 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pb-0">
          <div className="space-y-6 pb-6">
            <StepIntro step={FACADE_STEPS[step - 1]} total={LAST_STEP} />

            {step === 1 && <DimensionsStep config={config} settings={settings} sizeIssue={sizeIssue} onUpdateConfig={onUpdateConfig} />}
            {step === 2 && <ColorStep config={config} materials={materials} settings={settings} onUpdateConfig={onUpdateConfig} />}
            {step === 3 && <HingesStep config={config} settings={settings} onUpdateConfig={onUpdateConfig} />}
            {step === 4 && (
              <SummaryStep config={config} settings={settings} breakdown={breakdown} quantity={quantity} onQuantityChange={setQuantity} />
            )}
          </div>

          <div className="sticky bottom-[69px] z-10 -mx-4 flex items-center justify-between gap-3 border-t border-black/10 bg-am-paper px-4 py-3 sm:-mx-6 sm:px-6 lg:bottom-0">
            <button
              type="button"
              onClick={() => goToStep((step - 1) as ConfigStep)}
              disabled={step === 1}
              className="flex items-center gap-1.5 border border-black/10 px-4 py-2.5 text-xs font-medium text-black/65 transition-colors hover:border-am-navy hover:text-black disabled:cursor-not-allowed disabled:opacity-40"
              style={{ borderRadius: '2px' }}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Retour
            </button>
            {/* Dernière étape : le bouton de la barre de prix (ajouter au panier) est l'action finale */}
            {step < LAST_STEP && (
              <button
                type="button"
                onClick={() => goToStep((step + 1) as ConfigStep)}
                className="flex items-center gap-1.5 bg-am-navy px-5 py-2.5 text-xs font-medium text-white transition-colors hover:bg-am-navy/90"
                style={{ borderRadius: '2px' }}
              >
                Suivant : {FACADE_STEPS[step].label}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="hidden flex-shrink-0 border-t border-black/10 bg-am-paper px-6 py-4 lg:block">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <span className="eyebrow-lg text-black/65">Prix TTC</span>
              <div className="text-3xl font-medium tracking-[-0.03em] text-black">
                {total !== null ? formatPrice(total) : 'Calculé au panier'}
              </div>
              <p className="mt-0.5 text-xs text-black/65">
                {breakdown && quantity > 1 ? `${quantity} façades à ${formatPrice(breakdown.unitPrice)} · ` : ''}
                Livraison en plus, indiquée au panier
              </p>
              {addError && <p role="alert" className="mt-1 text-xs text-am-wine">{addError}</p>}
            </div>
            <AddToCartButton adding={adding} disabled={!!sizeIssue} onClick={addToCart} className="h-12 px-6" />
          </div>
        </div>
      </div>

      {/* Téléphone : prix et ajout au panier toujours visibles en bas de l'écran */}
      <div className="fixed bottom-0 left-0 right-0 z-50 border-t border-black/10 bg-am-paper px-4 py-3 lg:hidden">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="eyebrow text-black/65">Prix TTC</span>
            <div className="text-xl font-medium tracking-[-0.03em] text-black">
              {total !== null ? formatPrice(total) : 'Calculé au panier'}
            </div>
            {addError && <p role="alert" className="text-[11px] text-am-wine">{addError}</p>}
          </div>
          <AddToCartButton adding={adding} disabled={!!sizeIssue} onClick={addToCart} className="h-11 max-w-[240px] flex-1" />
        </div>
      </div>

      <Dialog open={confirmation !== null} onOpenChange={(open) => !open && setConfirmation(null)}>
        <DialogContent className="bg-am-paper sm:max-w-sm" style={{ borderRadius: '4px' }}>
          <DialogHeader>
            <DialogTitle>Ajouté au panier</DialogTitle>
            <DialogDescription>
              {confirmation && (
                <>
                  {confirmation.quantity} façade{confirmation.quantity > 1 ? 's' : ''} {mm(config.width)} × {mm(config.height)} mm
                  {confirmation.unitPrice !== null && <> · {formatPrice(confirmation.unitPrice * confirmation.quantity)}</>}
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setConfirmation(null);
                setQuantity(1);
                goToStep(1);
              }}
              className="flex-1 border border-black/10 px-4 py-2.5 text-xs font-medium text-black/65 transition-colors hover:border-am-navy hover:text-black"
              style={{ borderRadius: '2px' }}
            >
              Configurer une autre façade
            </button>
            <Link
              href="/cart"
              className="flex flex-1 items-center justify-center bg-am-navy px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-am-navy/90"
              style={{ borderRadius: '2px' }}
            >
              Voir le panier
            </Link>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function AddToCartButton({ adding, disabled, onClick, className }: { adding: boolean; disabled: boolean; onClick: () => void; className: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={adding || disabled}
      className={`flex flex-shrink-0 items-center justify-center gap-2 bg-am-wine text-sm font-medium text-white transition-colors hover:bg-am-wine/90 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
      style={{ borderRadius: '2px' }}
    >
      {adding ? (
        <span className="h-4 w-4 animate-spin border-2 border-white border-t-transparent" style={{ borderRadius: '50%' }} />
      ) : (
        <ShoppingBag className="h-4 w-4" />
      )}
      <span>{adding ? 'Ajout…' : 'Ajouter au panier'}</span>
    </button>
  );
}

// Carte d'option, comme le choix du montage des façades du configurateur de meubles
function OptionCard({
  active,
  onClick,
  visual,
  label,
  description,
}: {
  active: boolean;
  onClick: () => void;
  visual: React.ReactNode;
  label: React.ReactNode;
  description?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex flex-col items-center gap-2 border-2 p-3 transition-all ${
        active ? 'border-am-navy bg-am-navy text-white' : 'border-black/10 bg-white text-black hover:border-am-navy'
      }`}
      style={{ borderRadius: '4px' }}
    >
      <span className="opacity-90" aria-hidden="true">{visual}</span>
      <span className="text-center">
        <span className="block text-[13px] font-semibold leading-tight">{label}</span>
        {description && (
          <span className={`mt-0.5 block text-[11px] leading-tight ${active ? 'text-white/70' : 'text-black/65'}`}>{description}</span>
        )}
      </span>
    </button>
  );
}

// ——— Étape 1 : dimensions ———

function LengthField({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  const [text, setText] = useState(String(value));
  // Valeur tapée ramenée dans les limites : on dit pourquoi au lieu de la changer sans rien dire
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => setText(String(value)), [value]);

  const commit = () => {
    // Un nombre seul est en millimètres, comme sur le plan du configurateur de meubles
    const parsed = parsePlanLength(text);
    if (parsed === null) {
      setText(String(value));
      setNotice('Tapez une longueur, par exemple 600, 60 cm ou 0,6 m.');
      return;
    }
    const clamped = Math.max(min, Math.min(max, parsed));
    setNotice(clamped === parsed ? null : `${label} réglée sur ${mm(clamped)} mm : de ${mm(min)} à ${mm(max)} mm.`);
    setText(String(clamped));
    onChange(clamped);
  };

  const percentage = Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-[11px] font-medium text-black">{label}</label>
        <div className="flex items-center gap-1.5">
          <input
            id={id}
            type="text"
            inputMode="decimal"
            value={text}
            onChange={(event) => setText(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur();
              if (event.key === 'Escape') {
                setText(String(value));
                event.currentTarget.blur();
              }
            }}
            className="w-16 border-2 border-black/10 bg-white px-1.5 py-0.5 text-right font-mono text-[11px] text-black outline-none transition-colors hover:border-am-navy focus:border-am-navy"
            style={{ borderRadius: '2px' }}
          />
          <span className="text-[10px] text-black/65">mm</span>
        </div>
      </div>

      <div className="relative py-1">
        <input
          type="range"
          aria-label={`${label} (curseur)`}
          min={min}
          max={max}
          step={10}
          value={value}
          onChange={(event) => {
            setNotice(null);
            onChange(Number(event.target.value));
          }}
          className="facade-slider w-full"
        />
        <div
          className="pointer-events-none absolute left-0 top-1/2 h-1 -translate-y-1/2 bg-am-navy"
          style={{ width: `${percentage}%`, borderRadius: '2px' }}
        />
      </div>
      <p className={`text-[10px] ${notice ? 'text-am-wine' : 'text-black/65'}`} role={notice ? 'status' : undefined}>
        {notice ?? `De ${mm(min)} à ${mm(max)} mm.`}
      </p>

      <style jsx>{`
        .facade-slider {
          -webkit-appearance: none;
          appearance: none;
          height: 4px;
          background: rgba(0, 0, 0, 0.12);
          border-radius: 2px;
          cursor: pointer;
        }
        .facade-slider::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 20px;
          height: 20px;
          background: var(--am-navy);
          border: 2px solid #ffffff;
          border-radius: 3px;
          cursor: pointer;
          box-shadow: 0 2px 4px rgba(0, 0, 0, 0.15);
          transition: transform 150ms ease;
        }
        .facade-slider::-webkit-slider-thumb:hover {
          transform: scale(1.1);
        }
        .facade-slider::-moz-range-thumb {
          width: 20px;
          height: 20px;
          background: var(--am-navy);
          border: 2px solid #ffffff;
          border-radius: 3px;
          cursor: pointer;
          box-shadow: 0 2px 4px rgba(0, 0, 0, 0.15);
        }
        .facade-slider::-moz-range-track {
          height: 6px;
          background: transparent;
        }
      `}</style>
    </div>
  );
}

function DimensionsStep({
  config,
  settings,
  sizeIssue,
  onUpdateConfig,
}: {
  config: FacadeConfig;
  settings: FacadeSettings;
  sizeIssue: string | null;
  onUpdateConfig: (config: Partial<FacadeConfig>) => void;
}) {
  // Maximums réglés dans l'admin (ceux que le serveur applique)
  const max = facadeMaxSize(settings);
  const presets = PRESETS.filter((preset) => preset.width <= max.width && preset.height <= max.height);

  return (
    <div className="space-y-6">
      <StepSection title="Dimensions" aside={`${mm(config.width)} × ${mm(config.height)} mm`}>
        <div className="space-y-4">
          <LengthField label="Largeur" value={config.width} min={FACADE_MIN_SIZE_MM} max={max.width} onChange={(width) => onUpdateConfig({ width })} />
          <LengthField label="Hauteur" value={config.height} min={FACADE_MIN_SIZE_MM} max={max.height} onChange={(height) => onUpdateConfig({ height })} />
        </div>
        <p className="text-[11px] text-black/65">Épaisseur : {config.depth} mm, la même pour toutes les façades.</p>
        {sizeIssue && <p role="alert" className="text-xs text-am-wine">{sizeIssue}</p>}
      </StepSection>

      {presets.length > 0 && (
        <StepSection title="Formats courants" aside="Pour partir d'une taille standard">
          <div className="grid grid-cols-2 gap-2">
            {presets.map((preset) => {
              const active = preset.width === config.width && preset.height === config.height;
              return (
                <button
                  key={`${preset.width}x${preset.height}`}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onUpdateConfig(preset)}
                  className={`border-2 px-3 py-2 font-mono text-[11px] transition-colors ${
                    active ? 'border-am-navy bg-am-navy text-white' : 'border-black/10 bg-white text-black hover:border-am-navy'
                  }`}
                  style={{ borderRadius: '2px' }}
                >
                  {mm(preset.width)} × {mm(preset.height)} mm
                </button>
              );
            })}
          </div>
        </StepSection>
      )}
    </div>
  );
}

// ——— Étape 2 : couleur ———

function swatchStyle(material: FacadeMaterial): React.CSSProperties {
  return {
    borderRadius: '2px',
    backgroundColor: material.color_hex || '#D8C7A1',
    backgroundImage: material.texture_url ? `url(${material.texture_url})` : undefined,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  };
}

function ColorStep({
  config,
  materials,
  settings,
  onUpdateConfig,
}: {
  config: FacadeConfig;
  materials: FacadeMaterial[];
  settings: FacadeSettings;
  onUpdateConfig: (config: Partial<FacadeConfig>) => void;
}) {
  const groups = useMemo(() => facadeColorGroups(materials), [materials]);
  const selectedKey = facadeMaterialKey(config.material);
  // Matière parcourue : celle de la couleur choisie au départ, puis celle que le client ouvre
  const [browsedKey, setBrowsedKey] = useState(selectedKey);
  const browsed = groups.find((group) => group.key === browsedKey) ?? groups.find((group) => group.key === selectedKey) ?? groups[0];

  return (
    <StepSection title="Couleur" aside={displayColorName(config.material.name)}>
      {!browsed ? (
        <p className="text-xs text-black/65">Aucune couleur n&apos;est disponible pour le moment. Réessayez un peu plus tard.</p>
      ) : (
        <div className="space-y-5">
          {groups.length > 1 && (
            <div className="space-y-3">
              <span className="eyebrow-lg text-black/65">Matière</span>
              <div className="flex flex-wrap gap-2">
                {groups.map((group) => {
                  const isBrowsed = group.key === browsed.key;
                  return (
                    <button
                      key={group.key}
                      type="button"
                      aria-pressed={isBrowsed}
                      onClick={() => setBrowsedKey(group.key)}
                      className={`border px-3 py-2 text-xs font-medium transition-colors sm:px-4 sm:text-sm ${
                        isBrowsed ? 'border-am-navy bg-am-navy text-white' : 'border-black/10 bg-white text-black hover:border-am-navy'
                      }`}
                      style={{ borderRadius: '2px' }}
                    >
                      {group.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <div className="space-y-3">
            {groups.length > 1 && <span className="eyebrow-lg text-black/65">Couleur · {browsed.label}</span>}
            <div className="grid grid-cols-3 gap-x-3 gap-y-4 sm:grid-cols-4">
              {browsed.colors.map((material) => {
                const active = isSameFacadeColor(material, config.material);
                const pricePerM2 = facadePricePerM2(material, settings);
                return (
                  <button
                    key={material.sample_color_id ?? material.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onUpdateConfig({ material })}
                    className="group flex flex-col items-center gap-1.5 text-center outline-none"
                  >
                    <span
                      className={`relative block aspect-square w-full border transition-all group-focus-visible:ring-2 group-focus-visible:ring-am-navy ${
                        active ? 'border-am-navy ring-2 ring-am-navy ring-offset-2 ring-offset-am-paper' : 'border-black/10 group-hover:border-am-navy'
                      }`}
                      style={swatchStyle(material)}
                    >
                      {active && <ColorCheckBadge />}
                    </span>
                    <span className={`text-[11px] leading-tight ${active ? 'font-semibold text-black' : 'font-medium text-black/65 group-hover:text-black'}`}>
                      {displayColorName(material.name)}
                    </span>
                    {pricePerM2 !== null && <span className="font-mono text-[10px] text-black/65">{formatPrice(pricePerM2)}/m²</span>}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-black/65">Les mêmes couleurs et les mêmes prix au m² que nos meubles sur mesure.</p>
          </div>
        </div>
      )}
    </StepSection>
  );
}

// ——— Étape 3 : charnières ———

const HOLE = (cx: number, cy: number) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="1.3" fill="currentColor" />;

// Vue de face : cadre du meuble (trait), façade (aplat) et trous de charnières (points)
function HingeTypeVisual({ type }: { type: HingeType }) {
  const door = (x: number, y: number, w: number, h: number) => (
    <>
      <rect x={x} y={y} width={w} height={h} fill="currentColor" opacity="0.3" />
      <rect x={x} y={y} width={w} height={h} stroke="currentColor" strokeWidth="1.5" />
    </>
  );
  return (
    <svg width="40" height="30" viewBox="0 0 32 24" fill="none">
      {type === NO_HINGE && door(10, 2, 12, 20)}
      {type === 'hole-with-applied-hinge' && (
        <>
          <rect x="2" y="4" width="28" height="16" stroke="currentColor" strokeWidth="1.5" />
          {door(0, 2, 13, 20)}
          {[HOLE(3, 7), HOLE(3, 17)]}
        </>
      )}
      {type === 'hole-with-twin-hinge' && (
        <>
          <rect x="2" y="4" width="28" height="16" stroke="currentColor" strokeWidth="1.5" />
          {door(4, 2, 11, 20)}
          {door(17, 2, 11, 20)}
          {[HOLE(13, 7), HOLE(13, 17), HOLE(19, 7), HOLE(19, 17)]}
        </>
      )}
      {type === 'hole-with-integrated-hinge' && (
        <>
          <rect x="2" y="4" width="28" height="16" stroke="currentColor" strokeWidth="1.5" />
          {door(4, 6, 12, 12)}
          {[HOLE(6, 9), HOLE(6, 15)]}
        </>
      )}
    </svg>
  );
}

// Façade vue de face, charnières du côté choisi et poignée de l'autre
function HingeSideVisual({ side }: { side: OpeningDirection }) {
  const hingeX = side === 'left' ? 11 : 21;
  const handleX = side === 'left' ? 20 : 11;
  return (
    <svg width="40" height="30" viewBox="0 0 32 24" fill="none">
      <rect x="9" y="2" width="14" height="20" fill="currentColor" opacity="0.3" />
      <rect x="9" y="2" width="14" height="20" stroke="currentColor" strokeWidth="1.5" />
      {[HOLE(hingeX, 6), HOLE(hingeX, 18)]}
      <rect x={handleX} y="9" width="1.5" height="6" fill="currentColor" />
    </svg>
  );
}

function HingesStep({
  config,
  settings,
  onUpdateConfig,
}: {
  config: FacadeConfig;
  settings: FacadeSettings;
  onUpdateConfig: (config: Partial<FacadeConfig>) => void;
}) {
  const hinges = config.hinges;
  const hasHinges = hinges.type !== NO_HINGE;
  const recommended = recommendedHingeCount(config.height);
  const setHinges = (changes: Partial<HingeConfig>) => onUpdateConfig({ hinges: { ...hinges, ...changes } });

  const chooseType = (type: HingeType) => {
    // En passant à des charnières, on part du nombre conseillé pour la hauteur de la porte
    if (!hasHinges && type !== NO_HINGE) setHinges({ type, count: recommended });
    else setHinges({ type });
  };

  // Les trois types de charnière ont le même prix, réglé dans l'admin
  const percent = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format((settings.hingeCoefficient ?? 0) * 100);
  const hingePrice = settings.hingeBasePrice === null ? null : `${formatPrice(settings.hingeBasePrice)} TTC la charnière`;

  return (
    <div className="space-y-6">
      <StepSection title="Perçage et charnières" aside={hingePrice ?? undefined}>
        <div className="grid grid-cols-2 gap-2.5">
          {HINGE_TYPES.map((option) => (
            <OptionCard
              key={option.id}
              active={hinges.type === option.id}
              onClick={() => chooseType(option.id)}
              visual={<HingeTypeVisual type={option.id} />}
              label={option.label}
              description={option.description}
            />
          ))}
        </div>
        {hasHinges && (
          <p className="text-[11px] leading-relaxed text-black/65">
            Les trous sont percés au dos de la façade et les charnières sont fournies.
            {settings.hingeCoefficient ? ` Chaque charnière ajoute aussi ${percent} % au prix de la façade.` : ''}
          </p>
        )}
      </StepSection>

      {hasHinges && (
        <>
          <StepSection title="Nombre de charnières" aside={`Conseillé : ${recommended} pour ${mm(config.height)} mm de haut`}>
            <div className="grid grid-cols-4 gap-2">
              {HINGE_COUNTS.map((count) => {
                const active = hinges.count === count;
                return (
                  <button
                    key={count}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setHinges({ count })}
                    className={`flex flex-col items-center border-2 px-2 py-2 transition-colors ${
                      active ? 'border-am-navy bg-am-navy text-white' : 'border-black/10 bg-white text-black hover:border-am-navy'
                    }`}
                    style={{ borderRadius: '2px' }}
                  >
                    <span className="text-[15px] font-semibold leading-tight">{count}</span>
                    <span className={`text-[10px] leading-tight ${active ? 'text-white/70' : 'text-black/65'}`}>
                      {count === recommended ? 'Conseillé' : 'charnières'}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-black/65">Plus la porte est haute ou lourde, plus il lui faut de charnières.</p>
          </StepSection>

          <StepSection title="Côté des charnières" aside="Façade vue de face">
            <div className="grid grid-cols-2 gap-2.5">
              <OptionCard
                active={hinges.direction === 'left'}
                onClick={() => setHinges({ direction: 'left' })}
                visual={<HingeSideVisual side="left" />}
                label="À gauche"
                description="Poignée à droite"
              />
              <OptionCard
                active={hinges.direction === 'right'}
                onClick={() => setHinges({ direction: 'right' })}
                visual={<HingeSideVisual side="right" />}
                label="À droite"
                description="Poignée à gauche"
              />
            </div>
            <p className="text-[11px] text-black/65">Tournez la façade en 3D pour voir les trous percés au dos.</p>
          </StepSection>
        </>
      )}
    </div>
  );
}

// ——— Étape 4 : récapitulatif ———

function Row({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-black/10 py-2 last:border-b-0">
      <dt className="text-xs text-black/65">{label}</dt>
      <dd className="text-right text-xs font-medium text-black">{children}</dd>
    </div>
  );
}

function SummaryStep({
  config,
  settings,
  breakdown,
  quantity,
  onQuantityChange,
}: {
  config: FacadeConfig;
  settings: FacadeSettings;
  breakdown: FacadePriceBreakdown | null;
  quantity: number;
  onQuantityChange: (quantity: number) => void;
}) {
  const surfaceM2 = (config.width / 1000) * (config.height / 1000);
  const hinges = config.hinges;
  const percent = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format((settings.hingeCoefficient ?? 0) * 100);

  return (
    <div className="space-y-6">
      <StepSection title="Votre façade">
        <dl>
          <Row label="Dimensions">
            <span className="font-mono">{mm(config.width)} × {mm(config.height)} × {config.depth} mm</span>
          </Row>
          <Row label="Surface">{formatDecimal(surfaceM2)} m²</Row>
          <Row label="Couleur">
            <span className="inline-flex items-center gap-2">
              <span className="inline-block h-4 w-4 border border-black/10" style={swatchStyle(config.material)} />
              {displayColorName(config.material.name)}
            </span>
          </Row>
          {config.material.material && <Row label="Matière">{displayMaterialName(config.material.material)}</Row>}
          <Row label="Charnières">
            {hinges.type === NO_HINGE
              ? 'Sans perçage'
              : `${hingeTypeLabel(hinges.type)} · ${hinges.count} à ${hinges.direction === 'left' ? 'gauche' : 'droite'}`}
          </Row>
        </dl>
      </StepSection>

      <StepSection title="Détail du prix" aside="Pour une façade, TTC">
        {breakdown ? (
          <dl>
            <Row label={`Surface (${formatDecimal(breakdown.surfaceM2)} m² × ${formatPrice(breakdown.pricePerM2)})`}>
              {formatPrice(breakdown.surface)}
            </Row>
            {breakdown.hingeCount > 0 && (
              <Row label={`Charnières (${breakdown.hingeCount} × ${formatPrice(breakdown.hinges / breakdown.hingeCount)})`}>
                {formatPrice(breakdown.hinges)}
              </Row>
            )}
            {breakdown.supplement > 0 && (
              <Row label={`Supplément charnières (${percent} % × ${breakdown.hingeCount})`}>{formatPrice(breakdown.supplement)}</Row>
            )}
            {breakdown.drillings > 0 && <Row label="Perçages">{formatPrice(breakdown.drillings)}</Row>}
            <Row label={<span className="font-semibold text-black">Une façade</span>}>
              <span className="font-semibold">{formatPrice(breakdown.unitPrice)}</span>
            </Row>
          </dl>
        ) : (
          <p className="text-xs text-black/65">Le prix sera calculé à l&apos;ajout au panier.</p>
        )}
      </StepSection>

      <StepSection title="Quantité" aside="Façades identiques">
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label="Une façade de moins"
            onClick={() => onQuantityChange(Math.max(1, quantity - 1))}
            disabled={quantity <= 1}
            className="flex h-9 w-9 items-center justify-center border-2 border-black/10 bg-white text-black transition-colors hover:border-am-navy disabled:cursor-not-allowed disabled:opacity-40"
            style={{ borderRadius: '2px' }}
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="w-8 text-center font-mono text-base text-black" aria-live="polite">{quantity}</span>
          <button
            type="button"
            aria-label="Une façade de plus"
            onClick={() => onQuantityChange(Math.min(MAX_QUANTITY, quantity + 1))}
            disabled={quantity >= MAX_QUANTITY}
            className="flex h-9 w-9 items-center justify-center border-2 border-black/10 bg-white text-black transition-colors hover:border-am-navy disabled:cursor-not-allowed disabled:opacity-40"
            style={{ borderRadius: '2px' }}
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      </StepSection>

      <p className="text-[11px] leading-relaxed text-black/65">
        Fabrication en 2 à 3 semaines. Prix indicatif : notre serveur le recalcule à l&apos;ajout au panier, et la livraison
        s&apos;y ajoute.
      </p>
    </div>
  );
}

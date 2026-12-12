import { useMemo, useState } from 'react';
import { Ban, Circle, RectangleHorizontal, RectangleVertical } from 'lucide-react';
import type { Zone, ZoneContent } from './ZoneEditor/types';
import ColorCheckBadge from './ColorCheckBadge';
import { HandleModelPreview } from '@/components/handles/HandleModelPreview';
import {
  canRemoveHandle,
  clearZoneHandles,
  defaultHandleModel,
  firstFlushModel,
  handleFacadeKind,
  handleModelsFor,
  hasSlidingDoor,
  FLUSH_PROFILE_NAME,
  isFlushHandle,
  HANDLE_ORIENTATION_LABELS,
  HANDLE_SHAPE_LABELS,
  LEGACY_HANDLE_LABELS,
  legacyOrientation,
  listHandleFacades,
  resolveZoneHandle,
  setKindHidden,
  setKindModel,
  setKindOrientation,
  setZoneHandle,
  shapeHasOrientation,
  withFurnitureHandles,
  type HandleDefaults,
  type HandleFacadeKind,
  type HandleModel,
  type HandleOrientation,
  type HandleShape,
  type ResolvedHandle,
} from '@/lib/configurator/handles';
import { getZoneFacade, isPushContent } from '@/lib/configurator/zoneStats';

interface HandleSelectorProps {
  rootZone: Zone;
  // Zone choisie seule dans la vue 3D ou le plan (null : aucune, ou plusieurs)
  selectedZone: Zone | null;
  models: HandleModel[];
  loading?: boolean;
  defaults: HandleDefaults;
  onDefaultsChange: (defaults: HandleDefaults) => void;
  // Toujours par l'historique de la page (annuler / rétablir)
  onRootZoneChange: (root: Zone) => void;
  // Étape Poignées : type d'ouverture affiché au-dessus du reste du menu, qui n'ouvre son sous-menu (les modèles de
  // l'admin, restreints par forme) que pour un type autre que « Système push lâche ». Absent : menu sans types.
  openingType?: HandleOpeningType | null;
  onOpeningTypeChange?: (type: HandleOpeningType) => void;
}

type HandleField = 'model' | 'orientation';

// Les 6 choix de l'étape Poignées : les 5 premiers ouvrent le sous-menu des modèles de leur forme (modèles de
// l'admin). Seul « none » retire la poignée, y compris en 3D, mais jamais sur une porte coulissante.
export type HandleOpeningType = 'none' | 'round' | 'vertical' | 'horizontal' | 'recessed_horizontal' | 'recessed_vertical';

const OPENING_TYPE_OPTIONS: Array<{ id: HandleOpeningType; icon: typeof Ban; label: string }> = [
  { id: 'none', icon: Ban, label: 'Système push lâche' },
  { id: 'round', icon: Circle, label: 'Poignée ronde' },
  { id: 'vertical', icon: RectangleVertical, label: 'Poignée verticale' },
  { id: 'horizontal', icon: RectangleHorizontal, label: 'Poignée horizontale' },
  { id: 'recessed_horizontal', icon: RectangleHorizontal, label: 'Poignée encastrée horizontale' },
  { id: 'recessed_vertical', icon: RectangleVertical, label: 'Poignée encastrée verticale' },
];

// Catalogue proposé par type : bouton et cuvette ronde encastrée (sans sens de pose) pour « ronde » ; cuvette
// oblongue (Cuvette...) pour les deux types encastrés, qui eux ont un sens de pose ; toutes les autres formes
// (barres, profilé, lanière) pour verticale et horizontale
const OPENING_TYPE_SHAPES: Record<Exclude<HandleOpeningType, 'none'>, HandleShape[]> = {
  round: ['knob', 'recessed'],
  vertical: ['bar', 'flat_bar', 'profile', 'leather'],
  horizontal: ['bar', 'flat_bar', 'profile', 'leather'],
  recessed_horizontal: ['cup'],
  recessed_vertical: ['cup'],
};

// Profilé encastré (HEXXA) : rangé avec les encastrées plutôt qu'avec les poignées « normales » de sa forme
function openingTypesFor(model: HandleModel): Exclude<HandleOpeningType, 'none'>[] {
  if (model.shape === 'profile' && FLUSH_PROFILE_NAME.test(model.name)) return ['recessed_horizontal', 'recessed_vertical'];
  return (Object.keys(OPENING_TYPE_SHAPES) as Exclude<HandleOpeningType, 'none'>[]).filter((type) =>
    OPENING_TYPE_SHAPES[type].includes(model.shape)
  );
}

// Le type d'ouverture « verticale »/« horizontale » implique déjà le sens de pose : plus besoin de le demander
// séparément. Un modèle déjà monté dans un sens précis le porte dans son propre nom (catalogue), qui prime sur
// ce sens par défaut.
const OPENING_TYPE_ORIENTATION: Partial<Record<HandleOpeningType, HandleOrientation>> = {
  vertical: 'vertical',
  horizontal: 'horizontal',
  recessed_vertical: 'vertical',
  recessed_horizontal: 'horizontal',
};

function orientationFromName(name: string): HandleOrientation | null {
  if (/vertical/i.test(name)) return 'vertical';
  if (/horizontal/i.test(name)) return 'horizontal';
  return null;
}

function autoOrientation(model: HandleModel | null, fallback: HandleOrientation): HandleOrientation {
  return (model && orientationFromName(model.name)) ?? fallback;
}

function OpeningTypeTile({
  icon: Icon,
  label,
  active,
  disabled = false,
  title,
  onClick,
}: {
  icon: typeof Ban;
  label: string;
  active: boolean;
  // Refusé : grisé et sans effet, la raison est dans `title`
  disabled?: boolean;
  title?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      disabled={disabled}
      title={title}
      className={`flex flex-col items-center justify-center gap-1.5 border-2 p-3 text-center transition-all ${
        active
          ? 'border-am-navy bg-am-navy text-white'
          : disabled
            ? 'cursor-not-allowed border-black/10 bg-white text-black opacity-40'
            : 'border-black/10 bg-white text-black hover:border-am-navy'
      }`}
      style={{ borderRadius: '4px' }}
    >
      <Icon className="h-5 w-5 flex-shrink-0" />
      <span className="text-[12px] font-semibold leading-tight">{label}</span>
    </button>
  );
}

const FACADE_LABELS: Partial<Record<ZoneContent, string>> = {
  door: 'Porte',
  door_right: 'Porte',
  door_double: 'Double porte',
  sliding_door: 'Porte coulissante',
  mirror_door: 'Porte vitrée',
  mirror_door_right: 'Porte vitrée',
  drawer: 'Tiroir',
};

// Même ordre des boutons pour les portes et les tiroirs, pour ne pas dérouter
const ORIENTATIONS: HandleOrientation[] = ['horizontal', 'vertical'];

function facadeContent(zone: Zone): ZoneContent | undefined {
  return getZoneFacade(zone) ?? zone.doorContent;
}

// « Barre ronde noire, verticale » ; un bouton n'a pas de sens de pose, et l'ancien type le porte dans son nom
function handleLabel(resolved: ResolvedHandle): string {
  if (resolved.legacyType) return LEGACY_HANDLE_LABELS[resolved.legacyType];
  const name = resolved.model?.name ?? 'Poignée standard';
  return shapeHasOrientation(resolved.model?.shape)
    ? `${name}, ${HANDLE_ORIENTATION_LABELS[resolved.orientation].toLowerCase()}`
    : name;
}

function modelTitle(model: HandleModel): string {
  const length = model.length_mm ? ` · ${model.length_mm} mm` : '';
  return `${model.name} · ${HANDLE_SHAPE_LABELS[model.shape] ?? model.shape}${length}`;
}

// Vignette d'un modèle : même sélection que les pastilles de couleur (bordure, anneau et coche)
function ModelTile({
  model,
  orientation,
  selected,
  onSelect,
}: {
  model: HandleModel;
  orientation: HandleOrientation;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={model.name}
      title={modelTitle(model)}
      className="group flex min-w-0 flex-col gap-1 text-left"
    >
      <div
        className={`relative aspect-[3/2] border-2 p-0.5 transition-all ${
          selected ? 'border-am-navy ring-4 ring-am-navy/15' : 'border-black/10 group-hover:border-am-navy'
        }`}
        style={{ borderRadius: '2px' }}
      >
        {/* Hors du flux : la hauteur d'une photo verticale (LOGGIC) ne doit pas étirer la vignette, qui reste en 3:2 */}
        <div className="absolute inset-0.5 overflow-hidden" aria-hidden="true">
          <HandleModelPreview model={model} orientation={orientation} wide />
        </div>
        {model.image_url && (
          // Photo du fabricant : pastille de la finition, pour distinguer les finitions d'une même poignée d'un coup d'œil
          <span
            className="absolute bottom-1 left-1 h-3 w-3 rounded-full border border-white shadow-sm ring-1 ring-black/15"
            style={{ backgroundColor: model.finish_hex }}
            aria-hidden="true"
          />
        )}
        {selected && <ColorCheckBadge />}
      </div>
      <span className={`line-clamp-2 text-[10px] leading-tight ${selected ? 'font-medium text-black' : 'text-black/65'}`}>
        {model.name}
      </span>
    </button>
  );
}

function ModelGrid({
  models,
  orientation,
  selectedId,
  onSelect,
}: {
  models: HandleModel[];
  orientation: HandleOrientation;
  selectedId: number | null;
  onSelect: (model: HandleModel) => void;
}) {
  return (
    // Vignettes compactes : plus de modèles par ligne, le nom complet reste dans l'infobulle
    <div className="grid grid-cols-4 gap-x-2 gap-y-3 sm:grid-cols-6">
      {models.map((model) => (
        <ModelTile
          key={model.id}
          model={model}
          orientation={orientation}
          selected={model.id === selectedId}
          onSelect={() => onSelect(model)}
        />
      ))}
    </div>
  );
}

// Bascule à deux boutons, comme Plan 2D / Vue 3D au-dessus du viewer
function OrientationToggle({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: HandleOrientation[];
  value: HandleOrientation;
  onChange: (orientation: HandleOrientation) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs text-black/65">{label}</span>
      <div
        role="group"
        aria-label={`Sens des poignées : ${label.toLowerCase()}`}
        className="flex overflow-hidden border border-black/10 bg-white"
        style={{ borderRadius: '2px' }}
      >
        {options.map((orientation, index) => {
          const active = value === orientation;
          const Icon = orientation === 'vertical' ? RectangleVertical : RectangleHorizontal;
          return (
            <button
              key={orientation}
              type="button"
              onClick={() => onChange(orientation)}
              aria-pressed={active}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium transition-colors ${
                index > 0 ? 'border-l border-black/10' : ''
              } ${active ? 'bg-am-navy text-white' : 'text-black/65 hover:bg-am-mist/30 hover:text-black'}`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {HANDLE_ORIENTATION_LABELS[orientation]}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="text-xs leading-relaxed text-black/65">{children}</p>;
}

// Une porte coulissante se tire par sa poignée encastrée : sans elle, rien pour pousser ni tirer le vantail
const SLIDING_KEEPS_HANDLE = 'Une porte coulissante ne s’ouvre pas d’une pression : elle garde sa poignée encastrée.';
const SLIDING_KEEP_THEIR_HANDLE = 'Les portes coulissantes gardent leur poignée encastrée : elles ne s’ouvrent pas d’une pression.';

// Portée du réglage : tout le meuble, seulement ses portes ou seulement ses tiroirs, ou la façade sélectionnée
export type HandleScope = 'furniture' | 'doors' | 'drawers' | 'zone';

function ScopeSelect({
  value,
  hasDoors,
  hasDrawers,
  onChange,
}: {
  value: HandleScope;
  hasDoors: boolean;
  hasDrawers: boolean;
  onChange: (scope: HandleScope) => void;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as HandleScope)}
      className="w-full border border-black/10 bg-white px-3 py-2 text-sm font-medium text-black outline-none focus:border-am-navy"
      style={{ borderRadius: '2px' }}
    >
      <option value="furniture">Pour tout le meuble</option>
      {hasDoors && <option value="doors">Pour toutes les portes</option>}
      {hasDrawers && <option value="drawers">Pour tous les tiroirs</option>}
      <option value="zone">Porte ou tiroir sélectionné</option>
    </select>
  );
}

export default function HandleSelector({
  rootZone,
  selectedZone,
  models,
  loading = false,
  defaults,
  onDefaultsChange,
  onRootZoneChange,
  openingType,
  onOpeningTypeChange,
}: HandleSelectorProps) {
  const showOpeningTypes = !!onOpeningTypeChange;
  // Catalogue restreint à la forme du type d'ouverture choisi (voir OPENING_TYPE_SHAPES) ; à l'étape Poignées
  // (showOpeningTypes faux) ou tant qu'aucun type n'est choisi, le catalogue complet reste proposé, comme avant
  const effectiveModels = useMemo(() => {
    if (!showOpeningTypes || !openingType || openingType === 'none') return models;
    return models.filter((model) => openingTypesFor(model).includes(openingType));
  }, [models, showOpeningTypes, openingType]);

  const facades = useMemo(() => listHandleFacades(rootZone), [rootZone]);
  const hasDoors = facades.some((facade) => facade.kind === 'door');
  const hasDrawers = facades.some((facade) => facade.kind === 'drawer');
  // Un repli (premier modèle du catalogue) quand rien n'est choisi, pour que quelque chose se dessine quand
  // même : sert à la forme/l'orientation réellement rendues en 3D, jamais à afficher une vignette « choisie »
  // dans la grille « Pour tout le meuble » (voir son rendu plus bas : cette grille ne coche jamais rien).
  const furnitureModel = defaultHandleModel(models, defaults);
  const customizedCount = facades.filter(
    ({ zone, kind }) => resolveZoneHandle(zone, kind, models, defaults).customized
  ).length;

  // Étape Poignées, type « verticale »/« horizontale » (encastrée ou non) : le sens de pose est déjà dans la
  // tuile choisie, le bouton vertical/horizontal du reste du menu disparaît. « round » et l'étape Poignées (pas
  // de type) gardent le bouton, comme avant.
  const autoOrientationFallback: HandleOrientation | null =
    showOpeningTypes && openingType ? OPENING_TYPE_ORIENTATION[openingType] ?? null : null;

  const selectedKind = selectedZone ? handleFacadeKind(selectedZone) : null;
  const selectedIsPush = !!selectedZone && !selectedKind && isPushContent(facadeContent(selectedZone));

  // Portée affichée (meuble entier, un seul type de façade, ou façade sélectionnée) : sur la façade d'office
  // quand il y a quelque chose à y montrer ; en choisir une autre y revient si elle porte une poignée, sinon
  // garde le choix fait à la main (y compris « portes »/« tiroirs », qui ne se devinent jamais tout seuls)
  const selectedId = selectedZone?.id ?? null;
  const [scopeChoice, setScopeChoice] = useState<{ zoneId: string | null; scope: HandleScope } | null>(null);
  const autoScope: HandleScope = selectedKind !== null || customizedCount > 0 ? 'zone' : 'furniture';
  const scope = scopeChoice && scopeChoice.zoneId === selectedId ? scopeChoice.scope : autoScope;

  // « Système push lâche » : refusé quand tout ce qu'il viserait est une porte coulissante, qui ne s'ouvre qu'avec sa
  // poignée encastrée. Les façades visées sont celles de la portée choisie (meuble, portes, tiroirs ou façade
  // sélectionnée) ; mêlées à d'autres façades, les portes coulissantes sont seulement laissées de côté.
  const scopeFacades =
    scope === 'doors'
      ? facades.filter((facade) => facade.kind === 'door')
      : scope === 'drawers'
        ? facades.filter((facade) => facade.kind === 'drawer')
        : scope === 'zone' && selectedZone && selectedKind
          ? facades.filter((facade) => facade.zone.id === selectedZone.id)
          : facades;
  const pushLatchBlocked = scopeFacades.length > 0 && scopeFacades.every(({ zone }) => !canRemoveHandle(zone));
  const hasSlidingFacades = facades.some(({ zone }) => !canRemoveHandle(zone));

  // Retire le choix propre des façades seulement s'il y en a un : pas d'étape d'historique pour rien
  const clearOwnChoices = (fields: HandleField[], only?: HandleFacadeKind) => {
    const concerned = facades.some(
      ({ zone, kind }) =>
        (!only || kind === only) &&
        (!!zone.handleType ||
          !!zone.handleHidden ||
          (fields.includes('model') && zone.handleModelId != null) ||
          (fields.includes('orientation') && !!zone.handleOrientation))
    );
    if (concerned) onRootZoneChange(clearZoneHandles(rootZone, fields, only));
  };

  const chooseFurnitureModel = (model: HandleModel) => {
    const orientationPatch = autoOrientationFallback
      ? { doorOrientation: autoOrientation(model, autoOrientationFallback), drawerOrientation: autoOrientation(model, autoOrientationFallback) }
      : {};
    onDefaultsChange({ ...withFurnitureHandles(defaults), modelId: model.id, ...orientationPatch });
    clearOwnChoices(['model']);
  };

  const chooseFurnitureOrientation = (kind: HandleFacadeKind, orientation: HandleOrientation) => {
    const withHandles = withFurnitureHandles(defaults);
    onDefaultsChange(
      kind === 'door' ? { ...withHandles, doorOrientation: orientation } : { ...withHandles, drawerOrientation: orientation }
    );
    clearOwnChoices(['orientation'], kind);
  };

  // Étape Poignées : les tuiles de type restent visibles, mais leur sous-menu (le reste de ce composant,
  // restreint au catalogue de la forme choisie, voir effectiveModels) n'ouvre que pour un type choisi autre
  // que « Système push lâche », qui lui ne montre jamais de poignée
  const openingTypeSelector = showOpeningTypes && (
    <div className="space-y-3">
      <div>
        <span className="eyebrow-lg text-black/65">Type d&apos;ouverture</span>
        <p className="mt-1 text-xs text-black/65">Choisissez le système de préhension des portes et des tiroirs.</p>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {OPENING_TYPE_OPTIONS.map(({ id, icon, label }) => {
          // Déjà choisi, il reste actif : son panneau explique pourquoi il ne retire rien ici
          const refused = id === 'none' && pushLatchBlocked && openingType !== 'none';
          return (
            <OpeningTypeTile
              key={id}
              icon={icon}
              label={label}
              active={openingType === id}
              disabled={refused}
              title={refused ? `${label} impossible : ${SLIDING_KEEPS_HANDLE}` : undefined}
              onClick={() => onOpeningTypeChange?.(id)}
            />
          );
        })}
      </div>
      {pushLatchBlocked && openingType !== 'none' && <Note>Système push lâche impossible ici : {SLIDING_KEEPS_HANDLE}</Note>}
    </div>
  );

  if (showOpeningTypes && !openingType) {
    return (
      <div className="space-y-5">
        {openingTypeSelector}
        <Note>Choisissez un type d&apos;ouverture pour régler sa poignée.</Note>
      </div>
    );
  }

  if (showOpeningTypes && openingType === 'none') {
    return (
      <div className="space-y-5">
        {openingTypeSelector}
        <div className="border border-black/10 bg-white p-4" style={{ borderRadius: '2px' }}>
          <ScopeSelect
            value={scope}
            hasDoors={hasDoors}
            hasDrawers={hasDrawers}
            onChange={(next) => setScopeChoice({ zoneId: selectedId, scope: next })}
          />
          <div className="mt-3">
            {scope === 'furniture' ? (
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <p className="flex-1 text-xs text-black/65">
                    {defaults.noHandles
                      ? 'Aucune poignée sur les portes et les tiroirs du meuble.'
                      : 'Les poignées restent posées tant que vous ne les retirez pas.'}
                  </p>
                  {defaults.noHandles && (
                    <button
                      type="button"
                      onClick={() => onDefaultsChange({ ...defaults, noHandles: false })}
                      className="flex-shrink-0 text-xs text-black/65 underline hover:text-black"
                    >
                      Réinitialiser
                    </button>
                  )}
                </div>
                {!defaults.noHandles && (
                  <button
                    type="button"
                    onClick={() => onDefaultsChange({ ...defaults, noHandles: true })}
                    className="w-full border-2 border-black/10 bg-white py-2.5 text-sm font-medium text-black transition-all hover:border-am-navy"
                    style={{ borderRadius: '4px' }}
                  >
                    Retirer toutes les poignées
                  </button>
                )}
                {hasSlidingFacades && <Note>{SLIDING_KEEP_THEIR_HANDLE}</Note>}
              </div>
            ) : scope === 'doors' || scope === 'drawers' ? (
              <KindHiddenPanel rootZone={rootZone} kind={scope === 'doors' ? 'door' : 'drawer'} onRootZoneChange={onRootZoneChange} />
            ) : selectedZone && selectedKind ? (
              canRemoveHandle(selectedZone) ? (
                <ZoneHiddenPanel rootZone={rootZone} zone={selectedZone} kind={selectedKind} onRootZoneChange={onRootZoneChange} />
              ) : (
                <Note>{SLIDING_KEEPS_HANDLE}</Note>
              )
            ) : selectedIsPush ? (
              <Note>Cette façade s&apos;ouvre par pression : pas de poignée.</Note>
            ) : (
              <Note>Cliquez sur une porte ou un tiroir dans la vue 3D ou le plan pour lui retirer sa poignée.</Note>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (effectiveModels.length === 0) {
    return (
      <div className="space-y-5">
        {openingTypeSelector}
        {loading ? (
          <div className="flex items-center justify-center py-6">
            <div className="h-5 w-5 animate-spin border-2 border-am-navy border-t-transparent" style={{ borderRadius: '50%' }} />
          </div>
        ) : (
          <Note>
            {showOpeningTypes && openingType && openingType !== 'none'
              ? "Aucun modèle de ce type n'est disponible pour le moment."
              : 'Les modèles de poignées ne sont pas disponibles pour le moment.'}
          </Note>
        )}
      </div>
    );
  }

  const furnitureShape = furnitureModel?.shape ?? null;
  // Les portes coulissantes ne prennent qu'une poignée encastrée : on le dit quand le modèle du meuble dépasse
  const slidingFallback = facades.some(({ zone }) => hasSlidingDoor(zone)) && !isFlushHandle(furnitureModel) ? firstFlushModel(models) : null;
  const slidingWithoutFlush = facades.some(({ zone }) => hasSlidingDoor(zone)) && !firstFlushModel(models);

  return (
    <div className="space-y-5">
      {openingTypeSelector}

      <div className="border border-black/10 bg-white p-4" style={{ borderRadius: '2px' }}>
        <ScopeSelect
          value={scope}
          hasDoors={hasDoors}
          hasDrawers={hasDrawers}
          onChange={(next) => setScopeChoice({ zoneId: selectedId, scope: next })}
        />

        {scope === 'furniture' ? (
          <div className="mt-3 space-y-3">
            {/* Jamais de modèle « sélectionné » ici : une porte ou un tiroir peut avoir son propre choix (voir
                « Porte ou tiroir sélectionné »), rien ne garantit que tout le meuble porte vraiment celui-ci */}
            <p className="text-xs text-black/65">Choisissez le modèle à appliquer à tout le meuble.</p>
            <ModelGrid
              models={effectiveModels}
              orientation={
                autoOrientationFallback
                  ? autoOrientation(furnitureModel, autoOrientationFallback)
                  : hasDoors
                    ? defaults.doorOrientation
                    : defaults.drawerOrientation
              }
              selectedId={null}
              onSelect={chooseFurnitureModel}
            />

            {autoOrientationFallback ? (
              <Note>Le sens de pose vient du type d&apos;ouverture choisi ci-dessus.</Note>
            ) : shapeHasOrientation(furnitureShape) ? (
              <div className="space-y-2">
                {hasDoors && (
                  <OrientationToggle
                    label="Portes"
                    options={ORIENTATIONS}
                    value={defaults.doorOrientation}
                    onChange={(orientation) => chooseFurnitureOrientation('door', orientation)}
                  />
                )}
                {hasDrawers && (
                  <OrientationToggle
                    label="Tiroirs"
                    options={ORIENTATIONS}
                    value={defaults.drawerOrientation}
                    onChange={(orientation) => chooseFurnitureOrientation('drawer', orientation)}
                  />
                )}
              </div>
            ) : (
              <Note>{furnitureShape === 'recessed' ? 'Une poignée encastrée se pose sans orientation.' : 'Un bouton se pose sans orientation.'}</Note>
            )}

            {slidingFallback && (
              <Note>
                Les portes coulissantes gardent une <span className="font-medium text-black">{slidingFallback.name}</span> : une
                poignée qui dépasse bloquerait le vantail voisin.
              </Note>
            )}
            {slidingWithoutFlush && (
              <Note>Aucune poignée encastrée n&apos;est proposée : les portes coulissantes se tirent par la tranche de leurs vantaux.</Note>
            )}

            {customizedCount > 0 && (
              <div
                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border border-black/10 bg-am-mist/15 px-3 py-2 text-xs"
                style={{ borderRadius: '2px' }}
              >
                <span className="text-black/65">
                  {customizedCount} façade{customizedCount > 1 ? 's' : ''} personnalisée{customizedCount > 1 ? 's' : ''}
                </span>
                <button
                  type="button"
                  onClick={() => clearOwnChoices(['model', 'orientation'])}
                  className="font-medium text-am-navy underline hover:no-underline"
                >
                  Tout aligner sur le meuble
                </button>
              </div>
            )}
          </div>
        ) : scope === 'doors' || scope === 'drawers' ? (
          <div className="mt-3">
            <KindScopePanel
              rootZone={rootZone}
              kind={scope === 'doors' ? 'door' : 'drawer'}
              models={effectiveModels}
              defaults={defaults}
              autoOrientationFallback={autoOrientationFallback}
              onRootZoneChange={onRootZoneChange}
            />
          </div>
        ) : (
          <div className="mt-3">
            {selectedZone && selectedKind ? (
              <ZoneHandlePanel
                rootZone={rootZone}
                zone={selectedZone}
                kind={selectedKind}
                models={models}
                choiceModels={effectiveModels}
                defaults={defaults}
                onRootZoneChange={onRootZoneChange}
                autoOrientationFallback={autoOrientationFallback}
              />
            ) : selectedIsPush ? (
              <Note>Cette façade s&apos;ouvre par pression : pas de poignée.</Note>
            ) : (
              <Note>Cliquez sur une porte ou un tiroir dans la vue 3D ou le plan pour lui donner une autre poignée.</Note>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// « Système push lâche », portée « Porte ou tiroir sélectionné » : retire (ou remet) la poignée d'une seule façade
function ZoneHiddenPanel({
  rootZone,
  zone,
  kind,
  onRootZoneChange,
}: {
  rootZone: Zone;
  zone: Zone;
  kind: HandleFacadeKind;
  onRootZoneChange: (root: Zone) => void;
}) {
  const label = FACADE_LABELS[facadeContent(zone) ?? 'empty'] ?? (kind === 'drawer' ? 'Tiroir' : 'Porte');
  const hidden = !!zone.handleHidden;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-black">Poignée · {label}</p>
          <p className="truncate text-xs text-black/65">{hidden ? 'Système push lâche (personnalisé)' : 'Comme le reste du meuble'}</p>
        </div>
        {hidden && (
          <button
            type="button"
            onClick={() => onRootZoneChange(setZoneHandle(rootZone, zone.id, null))}
            className="flex-shrink-0 text-xs text-black/65 underline hover:text-black"
          >
            Réinitialiser
          </button>
        )}
      </div>

      {!hidden && (
        <button
          type="button"
          onClick={() => onRootZoneChange(setZoneHandle(rootZone, zone.id, { modelId: null, orientation: null, hidden: true }))}
          className="w-full border-2 border-black/10 bg-white py-2.5 text-sm font-medium text-black transition-all hover:border-am-navy"
          style={{ borderRadius: '4px' }}
        >
          Retirer la poignée de cette façade
        </button>
      )}
    </div>
  );
}

// « Système push lâche », portée « Pour toutes les portes »/« Pour tous les tiroirs » : retire (ou remet) la
// poignée de chaque façade de ce type à la fois, un raccourci pour ne pas les retirer une par une. Les portes
// coulissantes sont laissées de côté (voir setZoneHandle) ; s'il n'y a qu'elles, le bouton ne fait rien.
function KindHiddenPanel({
  rootZone,
  kind,
  onRootZoneChange,
}: {
  rootZone: Zone;
  kind: HandleFacadeKind;
  onRootZoneChange: (root: Zone) => void;
}) {
  const labelLower = kind === 'door' ? 'les portes' : 'les tiroirs';
  const facades = listHandleFacades(rootZone).filter((facade) => facade.kind === kind);
  const removable = facades.filter(({ zone }) => canRemoveHandle(zone)).length;
  return (
    <div className="space-y-3">
      <p className="text-xs text-black/65">Retire la poignée de {labelLower}, même celles qui avaient leur propre choix.</p>
      <button
        type="button"
        onClick={() => onRootZoneChange(setKindHidden(rootZone, kind, true))}
        disabled={removable === 0}
        className="w-full border-2 border-black/10 bg-white py-2.5 text-sm font-medium text-black transition-all hover:border-am-navy disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-black/10"
        style={{ borderRadius: '4px' }}
      >
        Retirer la poignée de {labelLower}
      </button>
      {removable < facades.length && <Note>{SLIDING_KEEP_THEIR_HANDLE}</Note>}
      <button
        type="button"
        onClick={() => onRootZoneChange(clearZoneHandles(rootZone, ['model', 'orientation'], kind))}
        className="text-xs text-black/65 underline hover:text-black"
      >
        Réinitialiser {labelLower}
      </button>
    </div>
  );
}

// Portée « Pour toutes les portes »/« Pour tous les tiroirs » : pose le même modèle sur chaque façade de ce type
// à la fois (un raccourci pour ne pas les régler une par une), sans jamais en montrer une comme « sélectionnée »
// — même principe que la portée meuble entier, voir son rendu dans HandleSelector.
function KindScopePanel({
  rootZone,
  kind,
  models,
  defaults,
  autoOrientationFallback,
  onRootZoneChange,
}: {
  rootZone: Zone;
  kind: HandleFacadeKind;
  models: HandleModel[];
  defaults: HandleDefaults;
  autoOrientationFallback: HandleOrientation | null;
  onRootZoneChange: (root: Zone) => void;
}) {
  const labelLower = kind === 'door' ? 'les portes' : 'les tiroirs';
  const previewOrientation = kind === 'door' ? defaults.doorOrientation : defaults.drawerOrientation;

  const chooseModel = (model: HandleModel) => {
    const orientation = autoOrientationFallback ? autoOrientation(model, autoOrientationFallback) : previewOrientation;
    onRootZoneChange(setKindModel(rootZone, kind, model.id, orientation));
  };
  const chooseOrientation = (orientation: HandleOrientation) => onRootZoneChange(setKindOrientation(rootZone, kind, orientation));

  return (
    <div className="space-y-3">
      <p className="text-xs text-black/65">Choisissez le modèle à appliquer à {labelLower}.</p>
      <ModelGrid models={models} orientation={previewOrientation} selectedId={null} onSelect={chooseModel} />
      {autoOrientationFallback ? (
        <Note>Le sens de pose vient du type d&apos;ouverture choisi ci-dessus.</Note>
      ) : (
        <OrientationToggle
          label={kind === 'door' ? 'Portes' : 'Tiroirs'}
          options={ORIENTATIONS}
          value={previewOrientation}
          onChange={chooseOrientation}
        />
      )}
      <button
        type="button"
        onClick={() => onRootZoneChange(clearZoneHandles(rootZone, ['model', 'orientation'], kind))}
        className="text-xs text-black/65 underline hover:text-black"
      >
        Réinitialiser {labelLower}
      </button>
    </div>
  );
}

function ZoneHandlePanel({
  rootZone,
  zone,
  kind,
  models,
  choiceModels,
  defaults,
  onRootZoneChange,
  autoOrientationFallback = null,
}: {
  rootZone: Zone;
  zone: Zone;
  kind: HandleFacadeKind;
  // Catalogue complet : sert à résoudre ce qui est VRAIMENT posé sur cette façade (jamais à deviner un repli
  // parmi les tuiles proposées, qui marquerait à tort l'une d'elles comme sélectionnée)
  models: HandleModel[];
  // Catalogue proposé dans la grille, restreint par le type d'ouverture choisi (voir openingTypesFor)
  choiceModels: HandleModel[];
  defaults: HandleDefaults;
  onRootZoneChange: (root: Zone) => void;
  // Étape Poignées, type « verticale »/« horizontale » : même sens imposé que pour le meuble, pas de bouton ici
  autoOrientationFallback?: HandleOrientation | null;
}) {
  const resolved = resolveZoneHandle(zone, kind, models, defaults);
  const shape = resolved.model?.shape ?? (resolved.legacyType === 'knob' || resolved.legacyType === 'recessed' ? resolved.legacyType : null);
  const label = FACADE_LABELS[facadeContent(zone) ?? 'empty'] ?? (kind === 'drawer' ? 'Tiroir' : 'Porte');
  const sliding = hasSlidingDoor(zone);
  const choices = handleModelsFor(zone, choiceModels);
  // Hors catégorie : la poignée réellement posée n'est pas de ce type, aucune vignette ne doit paraître choisie
  const resolvedChoiceId = resolved.model && choices.some((model) => model.id === resolved.model!.id) ? resolved.model.id : null;

  // Le modèle et le sens se choisissent l'un sans l'autre : l'autre réglage reste celui de la façade (ou du meuble).
  // Avec un type d'ouverture orienté, le sens vient du modèle (ou du type) plutôt que du choix précédent de la zone.
  const chooseModel = (model: HandleModel) =>
    onRootZoneChange(
      setZoneHandle(rootZone, zone.id, {
        modelId: model.id,
        orientation: autoOrientationFallback
          ? autoOrientation(model, autoOrientationFallback)
          : (zone.handleOrientation ?? legacyOrientation(zone.handleType)),
      })
    );
  const chooseOrientation = (orientation: HandleOrientation) =>
    onRootZoneChange(setZoneHandle(rootZone, zone.id, { modelId: zone.handleModelId ?? null, orientation }));

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-black">Poignée · {label}</p>
          <p className="truncate text-xs text-black/65">
            {resolved.customized ? 'Personnalisée' : 'Comme le reste du meuble'} · {handleLabel(resolved)}
          </p>
        </div>
        {resolved.customized && (
          <button
            type="button"
            onClick={() => onRootZoneChange(setZoneHandle(rootZone, zone.id, null))}
            className="flex-shrink-0 text-xs text-black/65 underline hover:text-black"
          >
            Réinitialiser
          </button>
        )}
      </div>

      {sliding && (
        <Note>
          {choices.length > 0
            ? 'Porte coulissante : seules les poignées encastrées sont proposées, une poignée qui dépasse bloquerait le vantail voisin.'
            : "Aucune poignée encastrée n'est proposée : les vantaux se tirent par leur tranche."}
        </Note>
      )}

      {choices.length > 0 && (
        <ModelGrid models={choices} orientation={resolved.orientation} selectedId={resolvedChoiceId} onSelect={chooseModel} />
      )}

      {!autoOrientationFallback && (!sliding || resolved.model) && shapeHasOrientation(shape) && (
        <OrientationToggle
          label={kind === 'drawer' ? 'Ce tiroir' : 'Cette porte'}
          options={ORIENTATIONS}
          value={resolved.orientation}
          onChange={chooseOrientation}
        />
      )}
    </div>
  );
}

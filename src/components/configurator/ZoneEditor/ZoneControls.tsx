import { useState, useEffect } from 'react';
import { Rows3, Columns3, Archive, ArrowLeftRight, Shirt, Minus, MoveVertical, Trash2, Lightbulb, Plug, DoorClosed, BoxSelect, PanelBottomClose, SquareDashed } from 'lucide-react';
import { Zone, ZoneContent } from './types';
import { canKeepDividers, drawerPairs, getChildRatios } from '@/lib/configurator/zoneStats';
import { PANEL_THICKNESS_MM, facadeAvailability, hangingRailAvailability, partSize, splitAvailability } from '@/lib/configurator/constraints';
import { getDivisionCount, isShelfGrid, shelfColumnWidths, type DivisionDirection } from '@/lib/configurator/zoneDivision';
import { LED_COLORS, LED_COLOR_LABELS, LED_HOUSING_HEX, LED_SIZE_MM, parseLedColor, type LedColor } from '@/lib/configurator/zoneLight';
import { DRAWER_MODELS, drawerModelDisabledReason, resolveZoneDrawerModel, type DrawerModel } from '@/lib/configurator/drawerModels';
import { drawerBoxUsableDepthMm, drawerDepthOverheadMm } from '@/lib/configurator/drawerFacade';
import type { MountingStyle } from '@/lib/configurator/worktop';
import { DrawerModelPreview } from '@/components/drawers/DrawerModelPreview';
import ColorCheckBadge from '../ColorCheckBadge';
import { DoubleDoorIcon } from './DoubleDoorIcon';
import { dimensionFieldHandlers, setActiveDimension } from '@/lib/configurator/activeDimension';
import { useLimitRules } from '../LimitRulesContext';

// Familles de réglages d'une zone : chaque étape du configurateur en affiche une partie (les poignées ont leur
// propre sélecteur à l'étape Poignées, voir HandleSelector)
export type ZoneControlSection = 'division' | 'facades' | 'accessories';

export const ALL_ZONE_SECTIONS: ZoneControlSection[] = ['facades', 'accessories', 'division'];



// Étagère qui borde le compartiment sélectionné, repérée par la zone qui la surmonte (voir lib/configurator/movableShelves.ts)
export interface AdjacentShelf {
  zoneId: string;
  // Tablette mobile : ses plaques latérales sont percées de trous de perçage
  mobile: boolean;
  // Pourquoi elle ne peut pas en devenir une (un compartiment de chaque côté doit être vide ou sans fond) ; absent : elle peut
  blockedReason?: string;
}

interface ZoneControlsProps {
  selectedZone: Zone;
  selectedZoneIds: string[];
  parentZone: Zone | null;
  onSplitZone: (zoneId: string, direction: 'horizontal' | 'vertical', count: number) => void;
  onSetDivisionCount?: (zoneId: string, direction: DivisionDirection, count: number) => void;
  onSetContent: (zoneId: string, content: ZoneContent) => void;
  onSetDoorContent?: (zoneId: string, content: ZoneContent) => void;
  onResetZone: (zoneId: string) => void;
  // Supprime la section : absent pour le meuble entier
  onDeleteSection?: (zoneId: string) => void;
  onSetSplitRatio: (zoneId: string, ratio: number) => void;
  onSetSplitRatios?: (zoneId: string, ratios: number[]) => void;
  onSelectParent?: () => void;
  onToggleLight?: (zoneId: string) => void;
  onToggleCableHole?: (zoneId: string) => void;
  // Étagères au-dessus et en dessous du compartiment sélectionné (null : le dessus ou le dessous du meuble, ou deux
  // tiroirs sans planche entre eux). Absent : l'option « Tablette mobile » n'est pas proposée.
  adjacentShelves?: { above: AdjacentShelf | null; below: AdjacentShelf | null };
  // Pose ou retire la tablette mobile d'une étagère (id de la zone qui la surmonte)
  onToggleMovableShelf?: (shelfZoneId: string) => void;
  // Garder la planche entre deux tiroirs empilés (id de la division horizontale)
  onToggleKeepDividers?: (zoneId: string) => void;
  onToggleDressing?: (zoneId: string) => void;
  onApplyNoBack?: (zoneId: string) => void;
  onGroupZones?: (zoneIds: string[], forceContent?: ZoneContent) => void;
  onSetNicheOffset?: (zoneId: string, offsetMm: number | undefined) => void;
  // Couleur du boîtier du spot LED (compartiment avec éclairage)
  onSetLightColor?: (zoneId: string, color: LedColor) => void;
  onSetDrawerModel?: (zoneId: string, modelKey: string) => void;
  zoneHeightMm?: number; // Hauteur de la zone en mm
  zoneWidthMm?: number; // Largeur de la zone en mm
  depthMm?: number; // Profondeur du meuble en mm
  // Montage des façades : il décide de la place que la façade et son retrait prennent sur la profondeur des tiroirs
  mountingStyle?: MountingStyle;
  selectionWidthMm?: number; // Largeur totale de plusieurs compartiments sélectionnés
  isAdminCreateModel?: boolean;
  sections?: ZoneControlSection[]; // Sections à afficher (toutes par défaut)
}

// Composant simplifié pour afficher les dimensions de la zone sélectionnée
// Exporté pour utilisation dans ZoneEditor/index.tsx
export function SelectedZoneDimensions({
  widthMm,
  heightMm,
  canAdjustWidth,
  canAdjustHeight,
  onSetWidth,
  onSetHeight,
  label,
}: {
  widthMm: number;
  heightMm: number;
  canAdjustWidth: boolean;
  canAdjustHeight: boolean;
  onSetWidth?: (newValue: number) => void;
  onSetHeight?: (newValue: number) => void;
  label?: string;
}) {
  const stepMm = 10;
  const [widthInput, setWidthInput] = useState(widthMm.toString());
  const [heightInput, setHeightInput] = useState(heightMm.toString());

  // Le plan 2D éclaire la cote réglée dans la case sélectionnée : au survol du champ ou pendant la saisie
  useEffect(() => () => setActiveDimension(null), []);
  const dimensionFocus = (axis: 'width' | 'height') => dimensionFieldHandlers({ scope: 'zone', axis });

  // Sync inputs when props change
  useEffect(() => {
    setWidthInput(widthMm.toString());
  }, [widthMm]);

  useEffect(() => {
    setHeightInput(heightMm.toString());
  }, [heightMm]);

  const applyWidth = (value: string) => {
    const num = parseInt(value, 10);
    if (!isNaN(num) && num >= 50 && onSetWidth) {
      onSetWidth(num);
    } else {
      setWidthInput(widthMm.toString());
    }
  };

  const applyHeight = (value: string) => {
    const num = parseInt(value, 10);
    if (!isNaN(num) && num >= 50 && onSetHeight) {
      onSetHeight(num);
    } else {
      setHeightInput(heightMm.toString());
    }
  };

  const incrementWidth = () => {
    const currentValue = parseInt(widthInput, 10) || widthMm;
    const newValue = currentValue + stepMm;
    setWidthInput(newValue.toString());
    if (onSetWidth) onSetWidth(newValue);
  };

  const decrementWidth = () => {
    const currentValue = parseInt(widthInput, 10) || widthMm;
    const newValue = Math.max(50, currentValue - stepMm);
    setWidthInput(newValue.toString());
    if (onSetWidth) onSetWidth(newValue);
  };

  const incrementHeight = () => {
    const currentValue = parseInt(heightInput, 10) || heightMm;
    const newValue = currentValue + stepMm;
    setHeightInput(newValue.toString());
    if (onSetHeight) onSetHeight(newValue);
  };

  const decrementHeight = () => {
    const currentValue = parseInt(heightInput, 10) || heightMm;
    const newValue = Math.max(50, currentValue - stepMm);
    setHeightInput(newValue.toString());
    if (onSetHeight) onSetHeight(newValue);
  };

  return (
    <div className="flex items-center gap-4 border border-black/10 bg-white px-4 py-3" style={{ borderRadius: '4px' }}>
      {/* Label optionnel pour groupe */}
      {label && (
        <>
          <span className="text-sm font-medium text-am-navy">{label}</span>
          <div className="h-6 w-px bg-black/10" />
        </>
      )}
      {/* Largeur */}
      <div className="flex items-center gap-2" {...dimensionFocus('width')}>
        <Columns3 className="h-4 w-4 text-black/65" />
        <span className="text-sm text-black/65">Largeur:</span>
        {canAdjustWidth && onSetWidth ? (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={decrementWidth}
              className="flex h-8 w-8 items-center justify-center border border-black/10 bg-white text-black transition-all hover:border-am-navy"
              style={{ borderRadius: '2px' }}
            >
              <Minus className="h-3 w-3" />
            </button>
            <div className="relative">
              <input
                type="number"
                value={widthInput}
                onChange={(e) => setWidthInput(e.target.value)}
                onBlur={(e) => applyWidth(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && applyWidth(widthInput)}
                className="w-20 text-center font-mono text-sm font-medium border border-black/10 focus:border-am-navy outline-none py-1.5 pr-7"
                style={{ borderRadius: '2px' }}
                min={50}
              />
              <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-black/65">mm</span>
            </div>
            <button
              type="button"
              onClick={incrementWidth}
              className="flex h-8 w-8 items-center justify-center border border-black/10 bg-white text-black transition-all hover:border-am-navy"
              style={{ borderRadius: '2px' }}
            >
              <span className="text-sm font-semibold">+</span>
            </button>
          </div>
        ) : (
          <span className="font-mono text-sm font-medium text-black">{widthMm} mm</span>
        )}
      </div>

      <div className="h-6 w-px bg-black/10" />

      {/* Hauteur */}
      <div className="flex items-center gap-2" {...dimensionFocus('height')}>
        <Rows3 className="h-4 w-4 text-black/65" />
        <span className="text-sm text-black/65">Hauteur:</span>
        {canAdjustHeight && onSetHeight ? (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={decrementHeight}
              className="flex h-8 w-8 items-center justify-center border border-black/10 bg-white text-black transition-all hover:border-am-navy"
              style={{ borderRadius: '2px' }}
            >
              <Minus className="h-3 w-3" />
            </button>
            <div className="relative">
              <input
                type="number"
                value={heightInput}
                onChange={(e) => setHeightInput(e.target.value)}
                onBlur={(e) => applyHeight(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && applyHeight(heightInput)}
                className="w-20 text-center font-mono text-sm font-medium border border-black/10 focus:border-am-navy outline-none py-1.5 pr-7"
                style={{ borderRadius: '2px' }}
                min={50}
              />
              <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-black/65">mm</span>
            </div>
            <button
              type="button"
              onClick={incrementHeight}
              className="flex h-8 w-8 items-center justify-center border border-black/10 bg-white text-black transition-all hover:border-am-navy"
              style={{ borderRadius: '2px' }}
            >
              <span className="text-sm font-semibold">+</span>
            </button>
          </div>
        ) : (
          <span className="font-mono text-sm font-medium text-black">{heightMm} mm</span>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Petits blocs d'interface partagés par toutes les sections
// ─────────────────────────────────────────────────────────────

function SectionLabel({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <div className="mb-3">
      <p className="eyebrow-lg text-black/65">{children}</p>
      {hint && <p className="mt-1 text-xs text-black/65">{hint}</p>}
    </div>
  );
}

function InfoNote({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="border border-dashed border-black/20 bg-white px-3 py-3 text-xs leading-relaxed text-black/65"
      style={{ borderRadius: '2px' }}
    >
      {children}
    </div>
  );
}

function OptionTile({
  icon: Icon,
  label,
  desc,
  active,
  disabledReason,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  desc: string;
  active: boolean;
  // Limite physique non respectée : l'option est grisée et affiche la raison
  disabledReason?: string;
  onClick: () => void;
}) {
  const disabled = !!disabledReason && !active;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      title={disabledReason}
      className={`flex flex-col items-center justify-center gap-1.5 border-2 p-3 transition-all ${
        active
          ? 'border-am-navy bg-am-navy text-white'
          : disabled
            ? 'cursor-not-allowed border-black/10 bg-am-mist/15 text-black/30'
            : 'border-black/10 bg-white text-black hover:border-am-navy'
      }`}
      style={{ borderRadius: '4px' }}
    >
      <Icon className="h-5 w-5" />
      <div className="text-center">
        <span className="block text-[13px] font-semibold leading-tight">{label}</span>
        <span
          className={`mt-0.5 block text-[11px] leading-tight ${
            disabledReason ? (active ? 'text-am-mist' : 'text-am-wine') : active ? 'text-white/70' : 'text-black/65'
          }`}
        >
          {disabledReason ?? desc}
        </span>
      </div>
    </button>
  );
}

// Vignette d'une référence de tiroir : même sélection (bordure, anneau, coche) que les tuiles de couleur et
// de poignée, mais grisée (comme OptionTile) quand aucune profondeur de la référence ne tient dans le meuble.
function DrawerModelTile({
  model,
  selected,
  disabledReason,
  onSelect,
}: {
  model: DrawerModel;
  selected: boolean;
  disabledReason?: string;
  onSelect: () => void;
}) {
  const disabled = !!disabledReason && !selected;
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={disabled}
      aria-pressed={selected}
      title={disabledReason ?? model.name}
      className="group flex min-w-0 flex-col gap-1.5 text-left"
    >
      <div
        className={`relative aspect-square border-2 p-0.5 transition-all ${
          selected
            ? 'border-am-navy ring-4 ring-am-navy/15'
            : disabled
              ? 'cursor-not-allowed border-black/10 opacity-40'
              : 'border-black/10 group-hover:border-am-navy'
        }`}
        style={{ borderRadius: '2px' }}
      >
        <div className="h-full w-full overflow-hidden" aria-hidden="true">
          <DrawerModelPreview model={model} />
        </div>
        {selected && <ColorCheckBadge />}
      </div>
      <span className={`line-clamp-2 text-[11px] leading-tight ${selected ? 'font-medium text-black' : 'text-black/65'}`}>
        {disabledReason ?? model.name}
      </span>
    </button>
  );
}

// Couleur du boîtier du spot LED : blanc ou noir
function LedColorChoice({ value, onChange }: { value: LedColor; onChange: (color: LedColor) => void }) {
  return (
    <div className="border-2 border-black/10 bg-white p-3" style={{ borderRadius: '4px' }}>
      <span id="led-color-label" className="block text-sm font-semibold">Couleur du boîtier</span>
      <div role="radiogroup" aria-labelledby="led-color-label" className="mt-2 grid grid-cols-2 gap-2">
        {LED_COLORS.map((color) => {
          const selected = color === value;
          return (
            <button
              key={color}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(color)}
              className={`flex items-center gap-2 border-2 px-3 py-2 text-sm transition-all ${
                selected ? 'border-am-navy bg-am-navy/5 font-semibold text-black' : 'border-black/10 bg-white text-black hover:border-am-navy'
              }`}
              style={{ borderRadius: '4px' }}
            >
              <span aria-hidden="true" className="h-4 w-4 flex-shrink-0 border border-black/30" style={{ backgroundColor: LED_HOUSING_HEX[color], borderRadius: '2px' }} />
              {LED_COLOR_LABELS[color]}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ToggleRow({
  icon: Icon,
  iconActiveClass,
  label,
  desc,
  active,
  disabledReason,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  iconActiveClass: string;
  label: string;
  desc: string;
  active: boolean;
  disabledReason?: string;
  onClick: () => void;
}) {
  const disabled = !!disabledReason && !active;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      title={disabledReason}
      className={`flex items-center justify-between gap-3 border-2 p-3 transition-all ${
        active
          ? 'border-am-navy bg-am-navy/5 text-black'
          : disabled
            ? 'cursor-not-allowed border-black/10 bg-am-mist/15 text-black/30'
            : 'border-black/10 bg-white text-black hover:border-am-navy'
      }`}
      style={{ borderRadius: '4px' }}
    >
      <div className="flex items-center gap-3">
        <Icon className={`h-5 w-5 flex-shrink-0 ${active ? iconActiveClass : ''}`} />
        <div className="text-left">
          <span className="block text-sm font-semibold">{label}</span>
          <span className={`block text-xs ${disabledReason ? 'text-am-wine' : 'text-black/65'}`}>{disabledReason ?? desc}</span>
        </div>
      </div>
      <div className={`relative h-6 w-10 flex-shrink-0 rounded-full border-2 transition-all ${active ? 'border-am-navy bg-am-navy' : 'border-black/10 bg-am-mist/15'}`}>
        <div className={`absolute top-1 h-3 w-3 rounded-full transition-all ${active ? 'right-1 bg-white' : 'left-1 bg-black/35'}`} />
      </div>
    </button>
  );
}

// Compteur − / + avec curseur (comme Pickawood) : le maximum vient de la taille minimale d'une case
export function DivisionStepper({
  icon: Icon,
  label,
  value,
  max,
  sizeLabel,
  reason,
  blockedReason,
  onChange,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  // null : les sous-zones n'ont pas toutes le même nombre
  value: number | null;
  max: number;
  // Taille de chaque partie pour la valeur actuelle (ex. « 38 cm »)
  sizeLabel?: string;
  // Pourquoi on ne peut pas aller au-delà de `max`
  reason: string;
  // Réglage impossible pour cette zone (désactive tout le compteur)
  blockedReason?: string;
  onChange: (count: number) => void;
}) {
  const current = value ?? 1;
  const blocked = !!blockedReason;
  const atMax = current >= max;
  const stepButton =
    'flex h-9 w-9 flex-shrink-0 items-center justify-center border-2 border-black/10 bg-white text-lg font-semibold text-black transition-all hover:border-am-navy disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:border-black/10';

  return (
    <div className="border border-black/10 bg-white p-4" style={{ borderRadius: '4px' }}>
      <div className="flex items-center gap-3">
        <Icon className="h-5 w-5 flex-shrink-0 text-black" />
        <div className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-black">{label}</span>
          {sizeLabel && current > 1 && <span className="block text-xs text-black/65">{sizeLabel}</span>}
        </div>
        <button
          type="button"
          onClick={() => onChange(current - 1)}
          disabled={blocked || current <= 1}
          className={stepButton}
          style={{ borderRadius: '4px' }}
          aria-label={`Retirer : ${label}`}
        >
          −
        </button>
        <span className="w-10 text-center font-mono text-base font-medium text-black" aria-live="polite">
          {value ?? '–'}
        </span>
        <button
          type="button"
          onClick={() => onChange(current + 1)}
          disabled={blocked || atMax}
          title={blocked ? blockedReason : atMax ? reason : undefined}
          className={stepButton}
          style={{ borderRadius: '4px' }}
          aria-label={`Ajouter : ${label}`}
        >
          +
        </button>
      </div>
      {max > 1 && !blocked && (
        <input
          type="range"
          min={1}
          max={max}
          step={1}
          value={Math.min(current, max)}
          onChange={(e) => onChange(Number(e.target.value))}
          className="mt-3 w-full accent-am-navy"
          aria-label={label}
        />
      )}
      {blocked ? (
        <p className="mt-2 text-[11px] text-black/65">{blockedReason}</p>
      ) : (
        atMax && reason && <p className="mt-2 text-[11px] text-am-wine">{reason}</p>
      )}
    </div>
  );
}

const STORAGE_OPTIONS = [
  { id: 'drawer' as ZoneContent, icon: Archive, label: 'Tiroir', desc: 'Avec poignée' },
  { id: 'niche' as ZoneContent, icon: SquareDashed, label: 'Niche', desc: 'Intérieur coloré' },
];

// Les trois sens de porte : regroupés derrière une seule tuile « Porte » sur le menu d'un compartiment,
// voir doorTypeOptionTiles. Utilisés directement (en tuiles individuelles) pour plusieurs compartiments à la fois.
const DOOR_FAMILY_IDS: ZoneContent[] = ['door', 'door_right', 'door_double'];
// Ordre d'essai de la tuile « Porte » : la double porte d'abord
const DEFAULT_DOOR_ORDER: ZoneContent[] = ['door_double', 'door', 'door_right'];

const SLIDING_DOOR_OPTION = { id: 'sliding_door' as ZoneContent, icon: ArrowLeftRight, label: 'Coulissante', desc: 'Rail noir, idéale dressing' };

const DOOR_OPTIONS = [
  { id: 'door' as ZoneContent, icon: DoorClosed, label: 'Porte gauche', desc: 'Une seule porte' },
  { id: 'door_right' as ZoneContent, icon: DoorClosed, label: 'Porte droite', desc: 'Une seule porte' },
  { id: 'door_double' as ZoneContent, icon: DoubleDoorIcon, label: 'Double porte', desc: 'Deux portes' },
  SLIDING_DOOR_OPTION,
];

export default function ZoneControls({
  selectedZone,
  selectedZoneIds,
  parentZone,
  onSetDivisionCount,
  onSetContent,
  onSetDoorContent,
  onResetZone,
  onDeleteSection,
  onSelectParent,
  onToggleLight,
  onToggleCableHole,
  adjacentShelves,
  onToggleMovableShelf,
  onToggleKeepDividers,
  onToggleDressing,
  onApplyNoBack,
  onGroupZones,
  onSetNicheOffset,
  onSetLightColor,
  onSetDrawerModel,
  zoneHeightMm,
  zoneWidthMm,
  depthMm,
  mountingStyle = 'applique',
  selectionWidthMm,
  sections,
}: ZoneControlsProps) {
  const isLeaf = selectedZone.type === 'leaf';
  const isRoot = selectedZone.id === 'root';
  const visibleSections = sections ?? ALL_ZONE_SECTIONS;
  const show = (section: ZoneControlSection) => visibleSections.includes(section);
  const isMultiSelection = selectedZoneIds.length > 1;
  // Choix admin « Ignorer les limites physiques » : portes, tiroirs, penderie et étagères de toute taille
  const limitRules = useLimitRules();

  // Limites physiques : une taille inconnue n'impose aucune restriction
  const zoneWidth = zoneWidthMm ?? 0;
  const zoneHeight = zoneHeightMm ?? 0;
  const depth = depthMm ?? Infinity;
  // Profondeur laissée aux parois latérales du caisson (celle des glissières du catalogue) : le meuble moins la façade,
  // son retrait selon le montage, le fond et le jeu. C'est le même calcul que la vue 3D (voir ThreeCanvas), pour que
  // la référence grisée ici soit bien celle qui ne tient plus dans la scène.
  const drawerUsableDepthMm = Number.isFinite(depth) ? drawerBoxUsableDepthMm(depth, mountingStyle) : Infinity;
  const knownSize = zoneWidth > 0 && zoneHeight > 0;
  // Hauteur du compartiment, quand elle est connue : chaque référence de tiroir a une hauteur minimale
  const knownHeightMm = zoneHeight > 0 ? zoneHeight : undefined;
  const facadeReason = (content: ZoneContent, width = zoneWidth) =>
    width > 0
      ? facadeAvailability(content, width, depth, limitRules, { mountingStyle, zoneHeightMm: knownHeightMm }).reason
      : undefined;
  // Colonnes : chaque rangée garde la largeur de la zone. Étagères : elles se posent dans chaque colonne,
  // c'est donc la colonne la plus contraignante qui fixe le maximum. Impossible quand des groupes sont
  // imbriqués dans l'autre sens : il faut alors choisir la colonne à régler.
  // Colonnes à la racine = caissons : double planche entre chacun
  const columnGap = selectedZone.id === 'root' ? PANEL_THICKNESS_MM * 2 : PANEL_THICKNESS_MM;
  const columnsSplit = knownSize ? splitAvailability('vertical', zoneWidth, zoneHeight, columnGap) : { maxParts: 1, reason: '' };
  const shelvesGrid = isShelfGrid(selectedZone);
  const shelvesSplit = (() => {
    if (!knownSize || !shelvesGrid) return { maxParts: 1, reason: '' };
    return shelfColumnWidths(selectedZone, zoneWidth)
      .map((width) => splitAvailability('horizontal', width, zoneHeight, PANEL_THICKNESS_MM, limitRules))
      .reduce((tightest, option) => (option.maxParts < tightest.maxParts ? option : tightest));
  })();
  const columnCount = getDivisionCount(selectedZone, 'vertical');
  const shelfCount = getDivisionCount(selectedZone, 'horizontal');
  const cmLabel = (mm: number) => `${Math.round(mm / 10)} cm`;
  const railReason = knownSize ? hangingRailAvailability(zoneWidth, zoneHeight, depth, limitRules).reason : undefined;
  const currentFacade = isLeaf ? (selectedZone.content ?? 'empty') : (selectedZone.doorContent ?? 'empty');
  // Division horizontale où deux tiroirs se touchent : c'est elle qui décide de garder ou non les planches.
  // Sur un compartiment, l'option n'apparaît que si ce tiroir touche un autre tiroir (au-dessus ou en dessous).
  const leafIndex = isLeaf && parentZone ? (parentZone.children ?? []).findIndex((child) => child.id === selectedZone.id) : -1;
  const parentPairs = leafIndex >= 0 && parentZone ? drawerPairs(parentZone) : [];
  const dividerGroup = isLeaf
    ? (parentZone && (parentPairs[leafIndex - 1] || parentPairs[leafIndex]) ? parentZone : null)
    : (canKeepDividers(selectedZone) ? selectedZone : null);
  const keepDividersRow =
    dividerGroup && onToggleKeepDividers ? (
      <ToggleRow
        icon={Rows3}
        iconActiveClass="text-am-navy"
        label="Planche entre les tiroirs"
        desc={dividerGroup.keepDividers ? 'Une planche sépare chaque tiroir' : 'Tiroirs collés : plus de place, moins de matière'}
        active={!!dividerGroup.keepDividers}
        onClick={() => onToggleKeepDividers(dividerGroup.id)}
      />
    ) : null;

  const applyFacade = (content: ZoneContent) => {
    // Plusieurs compartiments : la porte se pose sur l'ensemble, qui est regroupé pour l'occasion
    if (isMultiSelection) {
      onGroupZones?.(selectedZoneIds, content);
    } else if (isLeaf) {
      onSetContent(selectedZone.id, content);
    } else {
      onSetDoorContent?.(selectedZone.id, content);
    }
  };

  // Mêmes portes pour plusieurs compartiments sélectionnés à la fois ; seule la largeur couverte
  // change les limites de fabrication. Sur un compartiment seul, elles sont regroupées derrière
  // une seule tuile « Porte », voir doorTypeOptionTiles.
  const doorOptionTiles = (width: number) =>
    DOOR_OPTIONS.map(({ id, icon, label, desc }) => (
      <OptionTile
        key={id}
        icon={icon}
        label={label}
        desc={desc}
        active={!isMultiSelection && currentFacade === id}
        disabledReason={facadeReason(id, width)}
        onClick={() => applyFacade(id)}
      />
    ));

  // Sous-menu de la tuile « Porte » : le sens d'ouverture, une fois une porte posée
  const doorTypeOptionTiles = (width: number) =>
    DOOR_OPTIONS.filter((option) => DOOR_FAMILY_IDS.includes(option.id)).map(({ id, icon, label, desc }) => (
      <OptionTile
        key={id}
        icon={icon}
        label={label}
        desc={desc}
        active={currentFacade === id}
        disabledReason={facadeReason(id, width)}
        onClick={() => applyFacade(id)}
      />
    ));

  // Grisée seulement si aucun sens d'ouverture ne tient dans la largeur : sinon le sous-menu
  // indique lui-même lequel des trois est disponible
  const doorFamilyDisabledReason = (width: number) => {
    const reasons = DOOR_FAMILY_IDS.map((id) => facadeReason(id, width));
    return reasons.every(Boolean) ? reasons[0] : undefined;
  };

  // Porte posée par la tuile « Porte » : la double porte, ou à défaut le premier sens d'ouverture qui tient dans
  // la largeur (un compartiment étroit n'a de place que pour une porte simple)
  const defaultDoorFacade = (width: number): ZoneContent =>
    DEFAULT_DOOR_ORDER.find((id) => !facadeReason(id, width)) ?? 'door_double';

  // Tiroirs & niches : uniquement sur un compartiment seul, ajoutés à la suite des portes dans le même menu
  const storageOptionTiles = () =>
    STORAGE_OPTIONS.map(({ id, icon, label, desc }) => (
      <OptionTile
        key={id}
        icon={icon}
        label={label}
        desc={desc}
        active={currentFacade === id}
        disabledReason={facadeReason(id)}
        onClick={() => applyFacade(id)}
      />
    ));

  const renderBreadcrumbs = () => {
    if (!onSelectParent || !parentZone) {
      return (
        <div className="flex items-center gap-2 text-xs font-medium text-black">
          <span className="bg-am-navy px-2 py-0.5 text-white" style={{ borderRadius: '2px' }}>
            Meuble entier
          </span>
        </div>
      );
    }

    return (
      <div className="flex items-center gap-2 text-xs font-medium text-black/65">
        <button
          type="button"
          onClick={() => onSelectParent()}
          className="flex items-center gap-1 transition-colors hover:text-black"
        >
          <BoxSelect className="h-3 w-3" />
          <span className="underline decoration-dotted underline-offset-2">Groupe parent</span>
        </button>
        <span className="text-white/85">/</span>
        <span className="font-semibold text-black">Zone actuelle</span>
      </div>
    );
  };

  // ── Plusieurs compartiments sélectionnés : on ne propose que de poser une porte commune ──
  if (isMultiSelection) {
    if (!show('facades')) {
      return (
        <InfoNote>
          {selectedZoneIds.length} compartiments sélectionnés. Sélectionnez-en un seul pour modifier cette étape.
        </InfoNote>
      );
    }

    return (
      <div className="space-y-4">
        {renderBreadcrumbs()}
        <div className="border border-black/10 bg-white p-4" style={{ borderRadius: '2px' }}>
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center border border-black/10 bg-am-mist/15" style={{ borderRadius: '2px' }}>
              <DoorClosed className="h-5 w-5 text-black" />
            </div>
            <div>
              <span className="block text-base font-semibold text-black">{selectedZoneIds.length} compartiments sélectionnés</span>
              <p className="text-xs text-black/65">Poser une porte sur cet ensemble</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">{doorOptionTiles(selectionWidthMm ?? 0)}</div>

          <p className="mt-3 text-center text-[11px] text-black/65">
            La porte recouvrira l&apos;intégralité de la zone sélectionnée.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {renderBreadcrumbs()}

      {/* ── Portes, tiroirs & niches ──────────────────────── */}
      {show('facades') && (
        <div>
          <SectionLabel
            hint={
              isLeaf
                ? 'Un tiroir ou une niche remplace la porte de ce compartiment.'
                : isRoot
                  ? 'Une seule façade couvrira tout le meuble.'
                  : 'Les portes recouvriront tout ce groupe de compartiments.'
            }
          >
            {isLeaf ? 'Portes & tiroirs' : isRoot ? 'Portes sur tout le meuble' : 'Portes sur ce groupe'}
          </SectionLabel>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <OptionTile
              icon={Minus}
              label="Aucune"
              desc={isLeaf ? 'Compartiment ouvert' : 'Pas de porte'}
              active={currentFacade === 'empty' && !selectedZone.noBack}
              onClick={() => applyFacade('empty')}
            />
            <OptionTile
              icon={DoorClosed}
              label="Porte"
              desc="Gauche, droite ou double"
              active={DOOR_FAMILY_IDS.includes(currentFacade)}
              disabledReason={doorFamilyDisabledReason(zoneWidth)}
              onClick={() => {
                if (!DOOR_FAMILY_IDS.includes(currentFacade)) applyFacade(defaultDoorFacade(zoneWidth));
              }}
            />
            <OptionTile
              icon={SLIDING_DOOR_OPTION.icon}
              label={SLIDING_DOOR_OPTION.label}
              desc={SLIDING_DOOR_OPTION.desc}
              active={currentFacade === SLIDING_DOOR_OPTION.id}
              disabledReason={facadeReason(SLIDING_DOOR_OPTION.id, zoneWidth)}
              onClick={() => applyFacade(SLIDING_DOOR_OPTION.id)}
            />
            {isLeaf && storageOptionTiles()}
            {isLeaf && onApplyNoBack && (
              <OptionTile
                icon={PanelBottomClose}
                label="Fond vide"
                desc="Pas de fond"
                active={!!selectedZone.noBack}
                onClick={() => onApplyNoBack(selectedZone.id)}
              />
            )}
          </div>

          {/* Sous-menu porte : le sens d'ouverture, une fois la tuile « Porte » posée (double porte par défaut) */}
          {DOOR_FAMILY_IDS.includes(currentFacade) && (
            <div className="mt-3 space-y-2">
              <SectionLabel hint="Choisissez le sens d'ouverture de la porte.">Type de porte</SectionLabel>
              <div className="grid grid-cols-3 gap-2.5">{doorTypeOptionTiles(zoneWidth)}</div>
            </div>
          )}

          {/* Sous-menu tiroir : uniquement un compartiment réglé en tiroir */}
          {isLeaf && keepDividersRow && <div className="mt-3">{keepDividersRow}</div>}

          {isLeaf && selectedZone.content === 'niche' && (
            <div className="mt-3 space-y-3">
              <InfoNote>
                Donnez-lui sa couleur à l&apos;étape Matières & couleurs : cliquez sur la niche, puis choisissez une teinte.
              </InfoNote>

              {onSetNicheOffset && (() => {
                const maxOffsetMm = Math.max(10, Math.round((depth * 0.3) / 10) * 10);
                const offsetMm = selectedZone.nicheOffset ?? 0;
                const clampedOffsetMm = Math.min(maxOffsetMm, Math.max(-maxOffsetMm, offsetMm));
                const niveauLabel =
                  clampedOffsetMm < 0 ? 'Niche encastrée' : clampedOffsetMm > 0 ? 'Niche débordante' : 'Niche affleurante';
                return (
                  <div className="border border-black/10 bg-white p-3" style={{ borderRadius: '4px' }}>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-black">{niveauLabel}</span>
                      <span className="font-mono text-sm text-black/65">
                        {clampedOffsetMm > 0 ? '+' : ''}{clampedOffsetMm} mm
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-maxOffsetMm}
                      max={maxOffsetMm}
                      step={5}
                      value={clampedOffsetMm}
                      onChange={(e) => onSetNicheOffset(selectedZone.id, Number(e.target.value) || undefined)}
                      className="mt-2 w-full"
                    />
                    <div className="mt-1 flex items-center justify-between text-xs text-black/50">
                      <span>Encastrée</span>
                      <span>Affleurante</span>
                      <span>Débordante</span>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {isLeaf && (selectedZone.content === 'drawer' || selectedZone.content === 'push_drawer') && onSetDrawerModel && (
            <div className="mt-3 space-y-2">
              <SectionLabel hint="La profondeur des glissières (côtés du caisson, derrière la façade) s'ajuste seule à celle du meuble, parmi celles disponibles pour cette référence. Une référence trop haute pour le compartiment, ou trop longue pour le meuble, est grisée.">
                Référence du tiroir
              </SectionLabel>
              <div className="grid grid-cols-3 gap-x-3 gap-y-4 sm:grid-cols-4">
                {DRAWER_MODELS.map((model) => (
                  <DrawerModelTile
                    key={model.key}
                    model={model}
                    selected={resolveZoneDrawerModel(selectedZone).key === model.key}
                    disabledReason={drawerModelDisabledReason(model, drawerUsableDepthMm, drawerDepthOverheadMm(mountingStyle), knownHeightMm)}
                    onSelect={() => onSetDrawerModel(selectedZone.id, model.key)}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Sous-menu tiroir d'un groupe : planche à garder ou non entre deux tiroirs empilés */}
          {!isLeaf && keepDividersRow && (
            <div className="mt-3">
              <SectionLabel hint="Sans planche, chaque tiroir coulisse sur ses glissières, fixées aux côtés du meuble.">
                Tiroirs de ce groupe
              </SectionLabel>
              {keepDividersRow}
            </div>
          )}
        </div>
      )}

      {/* ── Accessoires (compartiments uniquement) ───────── */}
      {show('accessories') && (
        <div>
          <SectionLabel>Accessoires</SectionLabel>
          {isLeaf ? (
            <div className="grid grid-cols-1 gap-2.5">
              <ToggleRow
                icon={Lightbulb}
                iconActiveClass="fill-yellow-200 text-yellow-500"
                label="Éclairage LED"
                desc={`Spot plat ${LED_SIZE_MM.width} × ${LED_SIZE_MM.depth} mm`}
                active={!!selectedZone.hasLight}
                onClick={() => onToggleLight?.(selectedZone.id)}
              />
              {selectedZone.hasLight && onSetLightColor && (
                <LedColorChoice value={parseLedColor(selectedZone.lightColor)} onChange={(color) => onSetLightColor(selectedZone.id, color)} />
              )}
              <ToggleRow
                icon={Plug}
                iconActiveClass="text-blue-500"
                label="Passe-câble"
                desc="Trou dans le fond"
                active={!!selectedZone.hasCableHole}
                onClick={() => onToggleCableHole?.(selectedZone.id)}
              />
              <ToggleRow
                icon={Shirt}
                iconActiveClass="text-indigo-500"
                label="Penderie"
                desc="Tringle intégrée"
                active={!!selectedZone.hasDressing}
                disabledReason={railReason}
                onClick={() => onToggleDressing?.(selectedZone.id)}
              />
              {adjacentShelves && onToggleMovableShelf && (
                <>
                  {([['above', 'du dessus'], ['below', 'du dessous']] as const).map(([side, text]) => {
                    const shelf = adjacentShelves[side];
                    return (
                      shelf && (
                        <ToggleRow
                          key={side}
                          icon={MoveVertical}
                          iconActiveClass="text-am-navy"
                          label={`Tablette mobile · étagère ${text}`}
                          desc="Trous de perçage pour changer sa hauteur"
                          active={shelf.mobile}
                          disabledReason={shelf.blockedReason}
                          onClick={() => onToggleMovableShelf(shelf.zoneId)}
                        />
                      )
                    );
                  })}
                  {!adjacentShelves.above && !adjacentShelves.below && (
                    <ToggleRow
                      icon={MoveVertical}
                      iconActiveClass="text-am-navy"
                      label="Tablette mobile"
                      desc=""
                      active={false}
                      disabledReason="Pas d'étagère au-dessus ni en dessous de ce compartiment : ajoutez-en à l'étape Division"
                      onClick={() => {}}
                    />
                  )}
                </>
              )}
            </div>
          ) : (
            <InfoNote>Ce groupe est divisé : cliquez sur l&apos;un de ses compartiments pour y ajouter des accessoires.</InfoNote>
          )}
        </div>
      )}

      {/* ── Division ─────────────────────────────────────── */}
      {show('division') && (
        <div>
          <SectionLabel hint="Réglez le nombre de colonnes et d'étagères : le maximum dépend de la taille minimale d'une case. Les tailles s'ajustent ensuite sur le plan ou en millimètres.">
            {isRoot ? 'Colonnes et étagères du meuble' : 'Colonnes et étagères de cette zone'}
          </SectionLabel>
          <div className="space-y-3">
            <DivisionStepper
              icon={Columns3}
              label="Colonnes"
              value={columnCount}
              max={Math.max(columnsSplit.maxParts, columnCount ?? 1)}
              sizeLabel={columnCount && knownSize ? `Colonnes de ${cmLabel(partSize(zoneWidth, columnCount, columnGap))}` : undefined}
              reason={columnsSplit.reason}
              onChange={(count) => onSetDivisionCount?.(selectedZone.id, 'vertical', count)}
            />
            <DivisionStepper
              icon={Rows3}
              label={selectedZone.type === 'vertical' ? 'Étagères par colonne' : 'Étagères'}
              value={shelfCount}
              max={Math.max(shelvesSplit.maxParts, shelfCount ?? 1)}
              sizeLabel={shelfCount && knownSize ? `Casiers de ${cmLabel(partSize(zoneHeight, shelfCount))} de haut` : undefined}
              reason={shelvesSplit.reason}
              blockedReason={shelvesGrid ? undefined : 'Cette zone contient des groupes imbriqués : sélectionnez une colonne pour régler ses étagères.'}
              onChange={(count) => onSetDivisionCount?.(selectedZone.id, 'horizontal', count)}
            />
            {!isLeaf && (
              <button
                type="button"
                onClick={() => onResetZone(selectedZone.id)}
                className="flex w-full items-center justify-center gap-2 border-2 border-black/10 bg-white py-3 text-sm font-medium text-black/65 transition-all hover:border-red-400 hover:bg-red-50 hover:text-red-600"
                style={{ borderRadius: '4px' }}
              >
                <Trash2 className="h-4 w-4" />
                <span>Annuler cette division</span>
              </button>
            )}
            {onDeleteSection && !isRoot && !isMultiSelection && (
              <button
                type="button"
                onClick={() => onDeleteSection(selectedZone.id)}
                title="La section voisine prend sa place"
                className="flex w-full items-center justify-center gap-2 border-2 border-black/10 bg-white py-3 text-sm font-medium text-black/65 transition-all hover:border-red-400 hover:bg-red-50 hover:text-red-600"
                style={{ borderRadius: '4px' }}
              >
                <Trash2 className="h-4 w-4" />
                <span>Supprimer cette section</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

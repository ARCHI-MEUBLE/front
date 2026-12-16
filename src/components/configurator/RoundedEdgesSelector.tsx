/* ****************************************
 *
 * Rounded front corners selection (full-height solid end caps on the left/right sides),
 * indépendants l'un de l'autre : on peut arrondir un seul côté ou les deux, et régler pour
 * chacun la largeur de l'extension et la profondeur de sa partie arrondie (voir le schéma
 * fourni : la largeur dépasse la planche latérale sur toute la profondeur sauf sur la partie
 * arrondie, où elle revient flush en courbe).
 *
 * ******************************************/

import type { ReactNode } from 'react';
import { ROUNDED_EDGE_DEFAULT_WIDTH_MM, ROUNDED_EDGE_DEFAULT_DEPTH_MM } from '@/lib/configurator/zoneBounds';

interface RoundedEdgesSelectorProps {
  left: boolean;
  leftWidth: number;
  leftDepth: number;
  onLeftChange: (value: boolean) => void;
  onLeftWidthChange: (value: number) => void;
  onLeftDepthChange: (value: number) => void;
  right: boolean;
  rightWidth: number;
  rightDepth: number;
  onRightChange: (value: boolean) => void;
  onRightWidthChange: (value: number) => void;
  onRightDepthChange: (value: number) => void;
  // Profondeur du meuble (mm), base de calcul des 3 gabarits proposés
  furnitureDepthMm?: number;
}

const VISUAL_LEFT_ROUND = (
  <svg viewBox="0 0 80 50" className="h-full w-full">
    <path
      d="M 22 10 H 70 V 45 H 22 A 12 12 0 0 1 10 33 V 22 A 12 12 0 0 1 22 10 Z"
      fill="currentColor"
      opacity="0.1"
      stroke="currentColor"
      strokeWidth="1.5"
    />
  </svg>
);

const VISUAL_RIGHT_ROUND = (
  <svg viewBox="0 0 80 50" className="h-full w-full">
    <path
      d="M 58 10 H 10 V 45 H 58 A 12 12 0 0 0 70 33 V 22 A 12 12 0 0 0 58 10 Z"
      fill="currentColor"
      opacity="0.1"
      stroke="currentColor"
      strokeWidth="1.5"
    />
  </svg>
);

function RoundedEdgeToggle({
  label,
  visual,
  active,
  onChange,
}: {
  label: string;
  visual: ReactNode;
  active: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!active)}
      aria-pressed={active}
      className={`flex flex-col items-center border-2 p-3 transition-all duration-200 ${
        active
          ? 'border-am-navy bg-am-navy text-white'
          : 'border-black/10 bg-white text-black hover:border-am-navy'
      }`}
      style={{ borderRadius: '2px' }}
    >
      <div className={`mb-2 h-8 w-12 ${active ? 'text-white' : 'text-black'}`}>{visual}</div>
      <span className="text-[13px] font-semibold leading-tight">{label}</span>
      <span className={`mt-0.5 text-[11px] leading-tight ${active ? 'text-white/70' : 'text-black/65'}`}>
        {active ? 'Arrondi, pleine hauteur' : 'Coin vif'}
      </span>
    </button>
  );
}

// Trois gabarits prédéfinis : plus de sliders, la largeur de l'extension et la profondeur de
// l'arrondi sont fixées par le gabarit choisi. "Petit arrondi" reprend la valeur fixe (en mm)
// appliquée par défaut quand aucun gabarit spécial n'est choisi ; les deux autres sont exprimés
// en fraction de la profondeur du meuble.
const ROUNDED_EDGE_PRESETS = [
  { id: 'petit', label: 'Petit arrondi', width: () => ROUNDED_EDGE_DEFAULT_WIDTH_MM, depth: () => ROUNDED_EDGE_DEFAULT_DEPTH_MM },
  { id: 'demi', label: 'Demi-arrondi', width: (depthMm: number) => depthMm / 2, depth: (depthMm: number) => depthMm / 2 },
  { id: 'elance', label: 'Arrondi élancé', width: (depthMm: number) => depthMm / 2, depth: (depthMm: number) => depthMm },
];

// Pictogramme d'un gabarit : le bord arrondi vu de dessus, le mur en haut et l'avant du meuble en bas, comme dans la
// scène 3D (droit côté mur, il se courbe vers l'avant jusqu'à rejoindre le côté du meuble). Dessiné à l'échelle de
// la profondeur du meuble : la largeur et la profondeur de l'arrondi y gardent leurs proportions réelles. Pour le
// bord gauche ; le bord droit est son image dans un miroir.
const ICON_WIDTH = 72;
const ICON_HEIGHT = 56;
// Meuble vu de dessus : sa profondeur occupe ICON_DEPTH_PX, du mur (ICON_WALL_Y) à l'avant ; son côté gauche
// (là où s'accroche le bord arrondi) est à ICON_SIDE_X
const ICON_WALL_Y = 8;
const ICON_DEPTH_PX = 40;
const ICON_SIDE_X = 30;
const ICON_BODY_RIGHT_X = 68;
// Le bord arrondi ne sort pas du cadre, même sur un meuble très peu profond
const ICON_MAX_EDGE_PX = ICON_SIDE_X - 6;

const edgeWidthPx = (widthMm: number, furnitureDepthMm: number) =>
  Math.min(ICON_MAX_EDGE_PX, Math.max(0, (widthMm * ICON_DEPTH_PX) / Math.max(1, furnitureDepthMm)));

export function roundedEdgeIconPath(widthMm: number, depthMm: number, furnitureDepthMm: number): string {
  const widthPx = edgeWidthPx(widthMm, furnitureDepthMm);
  const curvePx = Math.min(ICON_DEPTH_PX, Math.max(0, (depthMm * ICON_DEPTH_PX) / Math.max(1, furnitureDepthMm)));
  const outerX = ICON_SIDE_X - widthPx;
  const frontY = ICON_WALL_Y + ICON_DEPTH_PX;
  const curveStartY = frontY - curvePx;
  // Côté du meuble (de l'avant au mur), bord du mur, bord extérieur droit, puis quart d'ellipse jusqu'à l'avant
  return (
    `M ${ICON_SIDE_X} ${frontY} L ${ICON_SIDE_X} ${ICON_WALL_Y} L ${outerX} ${ICON_WALL_Y} L ${outerX} ${curveStartY} ` +
    `A ${widthPx} ${curvePx} 0 0 0 ${ICON_SIDE_X} ${frontY} Z`
  );
}

function RoundedEdgePictogram({
  side,
  widthMm,
  depthMm,
  furnitureDepthMm,
}: {
  side: 'left' | 'right';
  widthMm: number;
  depthMm: number;
  furnitureDepthMm: number;
}) {
  const outerX = ICON_SIDE_X - edgeWidthPx(widthMm, furnitureDepthMm);
  return (
    <svg viewBox={`0 0 ${ICON_WIDTH} ${ICON_HEIGHT}`} className="h-12 w-full" aria-hidden="true">
      <g transform={side === 'right' ? `translate(${ICON_WIDTH} 0) scale(-1 1)` : undefined}>
        {/* Le mur du fond */}
        <line
          x1={outerX}
          y1={ICON_WALL_Y - 2.5}
          x2={ICON_BODY_RIGHT_X}
          y2={ICON_WALL_Y - 2.5}
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          opacity="0.35"
        />
        {/* Le meuble */}
        <rect
          x={ICON_SIDE_X}
          y={ICON_WALL_Y}
          width={ICON_BODY_RIGHT_X - ICON_SIDE_X}
          height={ICON_DEPTH_PX}
          fill="currentColor"
          fillOpacity="0.1"
          stroke="currentColor"
          strokeOpacity="0.5"
          strokeWidth="1.5"
        />
        {/* Le bord arrondi */}
        <path
          d={roundedEdgeIconPath(widthMm, depthMm, furnitureDepthMm)}
          fill="currentColor"
          fillOpacity="0.85"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

function RoundedEdgePresets({
  title,
  side,
  width,
  depth,
  furnitureDepthMm,
  onWidthChange,
  onDepthChange,
}: {
  title: string;
  side: 'left' | 'right';
  width: number;
  depth: number;
  furnitureDepthMm: number;
  onWidthChange: (value: number) => void;
  onDepthChange: (value: number) => void;
}) {
  return (
    <div className="border border-black/10 bg-white p-3" style={{ borderRadius: '4px' }}>
      <div className="mb-2 text-sm font-semibold text-black">{title}</div>

      <div className="grid grid-cols-3 gap-2">
        {ROUNDED_EDGE_PRESETS.map((preset) => {
          const presetWidth = preset.width(furnitureDepthMm);
          const presetDepth = preset.depth(furnitureDepthMm);
          const active = Math.round(width) === Math.round(presetWidth) && Math.round(depth) === Math.round(presetDepth);

          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                onWidthChange(presetWidth);
                onDepthChange(presetDepth);
              }}
              aria-pressed={active}
              // Le nom n'est plus écrit : le pictogramme le remplace, il reste pour les lecteurs d'écran et l'infobulle
              aria-label={preset.label}
              title={preset.label}
              className={`flex flex-col items-center justify-center p-2 transition-all duration-200 ${
                active
                  ? 'border-2 border-am-navy bg-am-navy text-white'
                  : 'border-2 border-black/10 bg-white text-black hover:border-am-navy'
              }`}
              style={{ borderRadius: '2px' }}
            >
              <RoundedEdgePictogram side={side} widthMm={presetWidth} depthMm={presetDepth} furnitureDepthMm={furnitureDepthMm} />
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function RoundedEdgesSelector({
  left,
  leftWidth,
  leftDepth,
  onLeftChange,
  onLeftWidthChange,
  onLeftDepthChange,
  right,
  rightWidth,
  rightDepth,
  onRightChange,
  onRightWidthChange,
  onRightDepthChange,
  furnitureDepthMm,
}: RoundedEdgesSelectorProps) {
  const depthMm = furnitureDepthMm || 500;

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-2 gap-2.5">
        <RoundedEdgeToggle label="Bord gauche arrondi" visual={VISUAL_LEFT_ROUND} active={left} onChange={onLeftChange} />
        <RoundedEdgeToggle label="Bord droit arrondi" visual={VISUAL_RIGHT_ROUND} active={right} onChange={onRightChange} />
      </div>

      {left && (
        <RoundedEdgePresets
          title="Bord gauche arrondi"
          side="left"
          width={leftWidth}
          depth={leftDepth}
          furnitureDepthMm={depthMm}
          onWidthChange={onLeftWidthChange}
          onDepthChange={onLeftDepthChange}
        />
      )}

      {right && (
        <RoundedEdgePresets
          title="Bord droit arrondi"
          side="right"
          width={rightWidth}
          depth={rightDepth}
          furnitureDepthMm={depthMm}
          onWidthChange={onRightWidthChange}
          onDepthChange={onRightDepthChange}
        />
      )}
    </div>
  );
}

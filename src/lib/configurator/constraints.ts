import type { Zone, ZoneContent } from '@/components/configurator/ZoneEditor/types';
import { getChildRatios, isDoorContent, isDrawerContent, totalHorizontalGap, verticalGapAt } from './zoneStats';
import { PLINTH_HEIGHT_M, getCarcassHeightMm } from './zoneBounds';
import { SLIDING_DOOR, SLIDING_DOOR_MIN_WIDTH_MM } from './slidingDoor';
import { drawerMinFurnitureDepthMm, drawerMinZoneHeightMm } from './drawerFacade';
import { formatCm, formatCmUp, resolveZoneDrawerModel } from './drawerModels';
import type { MountingStyle } from './worktop';

/**
 * Limites physiques du meuble, appliquées directement dans le configurateur : les options qui ne
 * pourraient pas être fabriquées sont désactivées avec leur raison, et une configuration hors limites
 * (session ancienne, meuble réduit après coup…) est signalée et n'est ni générée ni enregistrée.
 * Toutes les valeurs sont en millimètres et se règlent ici.
 */

// Panneaux utilisés par le générateur : 19 mm d'épaisseur, plaques brutes de 2800 × 2070 mm
export const PANEL_THICKNESS_MM = 19;
export const PANEL_MAX_LENGTH_MM = 2800;
// Au-delà d'une plaque, le dessus et le dessous sont faits de plusieurs panneaux, joints au-dessus d'une séparation
// (topPanelJoints) : le joint est porté et se voit à peine
export const FURNITURE_MAX_WIDTH_MM = 6000;
// Partie la plus large sans séparation : un panneau du dessus va du bord (ou d'un joint) à un joint, au milieu d'une
// séparation, et doit tenir dans une plaque
export const MAX_UNJOINTED_SPAN_MM = PANEL_MAX_LENGTH_MM - 2 * PANEL_THICKNESS_MM;

export const DIMENSION_LIMITS = {
  width: { min: 300, max: FURNITURE_MAX_WIDTH_MM },
  // Hauteur totale, pieds compris
  height: { min: 300, max: 2500 },
  depth: { min: 200, max: 800 },
} as const;

export type DimensionKey = keyof typeof DIMENSION_LIMITS;

// Taille minimale d'une case (relevée sur Pickawood) : une colonne d'au moins 20 cm de large, un casier
// d'au moins 10 cm de haut. C'est elle qui limite le nombre de divisions, pas un nombre fixe ; en dessous,
// la case n'est pas utilisable et le générateur 3D ne sait pas la fabriquer.
export const MIN_COMPARTMENT_WIDTH_MM = 200;
export const MIN_COMPARTMENT_HEIGHT_MM = 100;
// Une étagère de 19 mm plus longue fléchit sous la charge
export const MAX_SHELF_SPAN_MM = 1000;
// Largeur d'un vantail de porte battante (charnières, poids, débattement)
export const DOOR_LEAF_WIDTH = { min: 150, max: 600 } as const;
// Coulisses de tiroir du marché : largeur du compartiment. Il n'y a pas de profondeur minimale fixe : elle se déduit du
// catalogue de glissières, de la façade, du fond et du montage (drawerMinFurnitureDepthMm, voir drawerFacade.ts).
export const DRAWER_LIMITS = { minWidth: 200, maxWidth: 1200 } as const;
// Penderie : hauteur d'un vêtement sur cintre, largeur d'un cintre, flèche de la tringle
export const HANGING_RAIL_LIMITS = { minHeight: 800, minDepth: 500, maxWidth: 1200 } as const;

const cm = (mm: number) => `${Math.round(mm / 10)} cm`;
// Valeur minimale annoncée, arrondie au cm SUPÉRIEUR : « min 30 cm » ne doit jamais être en dessous de la vraie limite
// (299 mm s'annonce 30 cm, 326 mm 33 cm). Le curseur de profondeur avance par pas de 10 mm.
const cmUp = (mm: number) => `${Math.ceil(mm / 10 - 1e-9)} cm`;
const length = (mm: number) => (mm >= 1000 ? `${(mm / 1000).toLocaleString('fr-FR')} m` : cm(mm));

export interface Availability {
  allowed: boolean;
  // Raison courte, affichée sur l'option désactivée
  reason?: string;
}

const ALLOWED: Availability = { allowed: true };

// Règles que l'admin peut lever (« Ignorer les limites physiques ») : tailles des portes, tiroirs et penderies, portée
// des étagères, partie sans séparation plus longue qu'une plaque. Restent imposées les cotes du meuble (le backend les
// refuse aussi : prix et génération) et la taille minimale d'une case (le générateur 3D ne sait pas la fabriquer).
export interface LimitOptions {
  ignoreRules?: boolean;
}

export function clampDimension(key: DimensionKey, value: number): number {
  const { min, max } = DIMENSION_LIMITS[key];
  return Math.min(max, Math.max(min, value));
}

export const minPartSize = (direction: 'horizontal' | 'vertical') =>
  direction === 'horizontal' ? MIN_COMPARTMENT_HEIGHT_MM : MIN_COMPARTMENT_WIDTH_MM;

// Nombre de parties possible sur `sizeMm`, en comptant l'épaisseur des séparations
// `gapMm` : épaisseur d'une séparation (double planche entre deux caissons)
export function maxPartsFor(sizeMm: number, minPartMm: number, gapMm = PANEL_THICKNESS_MM): number {
  return Math.max(1, Math.floor((sizeMm + gapMm) / (minPartMm + gapMm)));
}

// Taille utile de chaque partie quand `sizeMm` est partagé en `parts` parts égales
export function partSize(sizeMm: number, parts: number, gapMm = PANEL_THICKNESS_MM): number {
  return (sizeMm - (parts - 1) * gapMm) / parts;
}

// Toutes les limites physiques se jugent sur la taille intérieure utile (planches déduites), jamais sur la taille
// nominale : c'est la place réellement disponible pour la façade, le tiroir ou la penderie.

// Taille intérieure du meuble entier : largeur utile et hauteur totale (socle et plateau compris), moins le socle (de
// hauteur `plinthMm`, 80 à 150 mm pour un caisson bois), le plateau et les planches extérieures
export function rootInteriorSize(
  usableWidthMm: number,
  heightMm: number,
  hasSocle = false,
  hasWorktop = false,
  plinthMm = PLINTH_HEIGHT_M * 1000
): { width: number; height: number } {
  const sideHeight = getCarcassHeightMm(heightMm, hasSocle, hasWorktop, plinthMm);
  return { width: usableWidthMm - 2 * PANEL_THICKNESS_MM, height: sideHeight - 2 * PANEL_THICKNESS_MM };
}

// Taille intérieure de chaque enfant d'une zone divisée, séparateurs déduits (même calcul que la scène 3D)
export function childInteriorSizes(zone: Zone, width: number, height: number): { width: number; height: number }[] {
  const children = zone.children ?? [];
  const ratios = getChildRatios(zone);
  const vertical = zone.type === 'vertical';
  const available = vertical
    ? width - (children.length - 1) * verticalGapAt(zone, PANEL_THICKNESS_MM)
    : height - totalHorizontalGap(zone, PANEL_THICKNESS_MM);
  return children.map((_, i) => {
    const part = (available * ratios[i]) / 100;
    return vertical ? { width: part, height } : { width, height: part };
  });
}

// Combien de colonnes (vertical) ou de casiers (horizontal) une zone peut recevoir, et pourquoi pas plus
export function splitAvailability(
  direction: 'horizontal' | 'vertical',
  zoneWidthMm: number,
  zoneHeightMm: number,
  gapMm = PANEL_THICKNESS_MM,
  options: LimitOptions = {}
): { maxParts: number; reason: string } {
  if (!options.ignoreRules && direction === 'horizontal' && zoneWidthMm > MAX_SHELF_SPAN_MM + 0.5) {
    return { maxParts: 1, reason: `Étagères de plus de ${length(MAX_SHELF_SPAN_MM)} : divisez d'abord en colonnes.` };
  }
  const min = minPartSize(direction);
  const maxParts = maxPartsFor(direction === 'horizontal' ? zoneHeightMm : zoneWidthMm, min, gapMm);
  const unit = direction === 'horizontal' ? `un casier d'au moins ${cm(min)} de haut` : `une colonne d'au moins ${cm(min)} de large`;
  return { maxParts, reason: maxParts < 2 ? `Trop petit pour ${unit}.` : `Au plus ${maxParts} : ${unit}.` };
}

// Ce que la façade d'un tiroir demande en plus de la largeur et de la profondeur du meuble
export interface FacadeContext {
  // Montage des façades (applique sans valeur) : la façade prend de la profondeur au meuble (son épaisseur, et son retrait
  // en encastré), ce qui fixe la profondeur minimale d'un tiroir
  mountingStyle?: MountingStyle;
  // Hauteur intérieure du compartiment (mm), quand on la connaît : chaque référence de tiroir a une hauteur minimale
  zoneHeightMm?: number;
}

// Une porte ou un tiroir peut-il occuper une zone de cette taille ?
export function facadeAvailability(
  content: ZoneContent,
  zoneWidthMm: number,
  depthMm: number,
  options: LimitOptions = {},
  context: FacadeContext = {}
): Availability {
  if (options.ignoreRules) return ALLOWED;
  // Porte coulissante : pas de largeur maximale (2 puis 3 vantaux), mais deux vantaux qui se chevauchent au minimum
  if (content === 'sliding_door') {
    if (zoneWidthMm < SLIDING_DOOR_MIN_WIDTH_MM - 0.5) return { allowed: false, reason: `Min ${cm(SLIDING_DOOR_MIN_WIDTH_MM)}` };
    if (depthMm < SLIDING_DOOR.minFurnitureDepthMm - 0.5) return { allowed: false, reason: `Profondeur min ${cm(SLIDING_DOOR.minFurnitureDepthMm)}` };
    return ALLOWED;
  }
  if (content === 'door_double') {
    const leaf = zoneWidthMm / 2;
    if (leaf > DOOR_LEAF_WIDTH.max + 0.5) return { allowed: false, reason: `Max ${length(DOOR_LEAF_WIDTH.max * 2)}` };
    if (leaf < DOOR_LEAF_WIDTH.min - 0.5) return { allowed: false, reason: `Min ${cm(DOOR_LEAF_WIDTH.min * 2)}` };
    return ALLOWED;
  }
  if (isDoorContent(content)) {
    if (zoneWidthMm > DOOR_LEAF_WIDTH.max + 0.5) return { allowed: false, reason: `Max ${cm(DOOR_LEAF_WIDTH.max)} : double porte` };
    if (zoneWidthMm < DOOR_LEAF_WIDTH.min - 0.5) return { allowed: false, reason: `Min ${cm(DOOR_LEAF_WIDTH.min)}` };
    return ALLOWED;
  }
  if (isDrawerContent(content)) {
    if (zoneWidthMm > DRAWER_LIMITS.maxWidth + 0.5) return { allowed: false, reason: `Max ${length(DRAWER_LIMITS.maxWidth)}` };
    if (zoneWidthMm < DRAWER_LIMITS.minWidth - 0.5) return { allowed: false, reason: `Min ${cm(DRAWER_LIMITS.minWidth)}` };
    const { mountingStyle = 'applique', zoneHeightMm } = context;
    const minDepth = drawerMinFurnitureDepthMm(mountingStyle);
    if (depthMm < minDepth - 0.5) return { allowed: false, reason: `Profondeur min ${cmUp(minDepth)}` };
    // Aucune référence ne tient à la fois dans cette profondeur de meuble et dans ce compartiment : la plus basse de celles
    // qui tiennent dans la profondeur donne la hauteur minimale
    if (zoneHeightMm !== undefined) {
      const minHeight = drawerMinZoneHeightMm(depthMm, mountingStyle);
      if (minHeight !== null && zoneHeightMm < minHeight - 0.5) return { allowed: false, reason: `Hauteur min ${formatCmUp(minHeight)}` };
    }
    return ALLOWED;
  }
  return ALLOWED;
}

export function hangingRailAvailability(
  zoneWidthMm: number,
  zoneHeightMm: number,
  depthMm: number,
  options: LimitOptions = {}
): Availability {
  if (options.ignoreRules) return ALLOWED;
  if (zoneHeightMm < HANGING_RAIL_LIMITS.minHeight - 0.5) return { allowed: false, reason: `Hauteur min ${cm(HANGING_RAIL_LIMITS.minHeight)}` };
  if (depthMm < HANGING_RAIL_LIMITS.minDepth - 0.5) return { allowed: false, reason: `Profondeur min ${cm(HANGING_RAIL_LIMITS.minDepth)}` };
  if (zoneWidthMm > HANGING_RAIL_LIMITS.maxWidth + 0.5) return { allowed: false, reason: `Largeur max ${length(HANGING_RAIL_LIMITS.maxWidth)}` };
  return ALLOWED;
}

// ── Vérification d'une configuration complète ───────────────────────────────

// Étape où l'on corrige chaque type de problème
export type IssueKind = 'dimensions' | 'division' | 'facade' | 'accessory';

export interface ConstraintIssue {
  kind: IssueKind;
  // Zone à sélectionner pour corriger (null : réglage global du meuble)
  zoneId: string | null;
  message: string;
}

const FACADE_LABELS: Partial<Record<ZoneContent, string>> = {
  door: 'Porte',
  door_right: 'Porte',
  door_double: 'Double porte',
  sliding_door: 'Porte coulissante',
  push_door: 'Porte Push',
  push_door_right: 'Porte Push',
  mirror_door: 'Porte vitrée',
  mirror_door_right: 'Porte vitrée',
  drawer: 'Tiroir',
  push_drawer: 'Tiroir Push',
};

export function findConstraintIssues(
  root: Zone,
  dims: {
    width: number;
    height: number;
    depth: number;
    // Largeur réellement disponible pour les compartiments (réduite des bords avant arrondis, le
    // cas échéant) : `width` reste la taille déclarée du meuble, utilisée pour les limites de
    // fabrication globales (largeur mini/maxi), distinctes de l'espace intérieur dispo.
    usableWidth?: number;
    // Le socle et le plateau réduisent la hauteur du caisson ; `plinthMm` : hauteur du socle (100 mm sans valeur)
    hasSocle?: boolean;
    hasWorktop?: boolean;
    plinthMm?: number;
    // Montage des façades (applique sans valeur) : il décide de la profondeur minimale d'un tiroir
    mountingStyle?: MountingStyle;
  },
  options: LimitOptions = {}
): ConstraintIssue[] {
  const issues: ConstraintIssue[] = [];
  const { ignoreRules = false } = options;

  (Object.keys(DIMENSION_LIMITS) as DimensionKey[]).forEach((key) => {
    const { min, max } = DIMENSION_LIMITS[key];
    const label = key === 'width' ? 'Largeur' : key === 'height' ? 'Hauteur' : 'Profondeur';
    if (dims[key] > max) issues.push({ kind: 'dimensions', zoneId: null, message: `${label} supérieure à ${length(max)}.` });
    if (dims[key] < min) issues.push({ kind: 'dimensions', zoneId: null, message: `${label} inférieure à ${cm(min)}.` });
  });

  const checkFacade = (zone: Zone, content: ZoneContent | undefined, w: number, h: number) => {
    if (!content || content === 'empty') return;
    const availability = facadeAvailability(content, w, dims.depth, options, { mountingStyle: dims.mountingStyle, zoneHeightMm: h });
    if (!availability.allowed) {
      issues.push({ kind: 'facade', zoneId: zone.id, message: `${FACADE_LABELS[content] ?? 'Façade'} de ${cm(w)} de large : ${availability.reason}.` });
      return;
    }
    // Un tiroir a sa propre référence : une référence plus haute que le compartiment dépasserait de partout
    // (compartiment rétréci après le choix de la référence, ancienne configuration)
    if (!ignoreRules && zone.content === content && isDrawerContent(content)) {
      const model = resolveZoneDrawerModel(zone);
      if (h < model.minHeightMm - 0.5) {
        issues.push({
          kind: 'facade',
          zoneId: zone.id,
          message: `${FACADE_LABELS[content] ?? 'Tiroir'} ${model.name} : compartiment de ${formatCm(h)} de haut (min ${formatCmUp(model.minHeightMm)}).`,
        });
      }
    }
  };

  const visit = (zone: Zone, parent: Zone | null, w: number, h: number) => {
    // Seules les séparations verticales traversent le meuble jusqu'au dessus : une partie qui n'en a pas tient
    // dans une plaque
    if (!ignoreRules && zone.type !== 'vertical' && w > MAX_UNJOINTED_SPAN_MM + 0.5) {
      issues.push({
        kind: 'division',
        zoneId: zone.id,
        message: `Partie de ${length(w)} de large sans séparation : au-delà de ${length(MAX_UNJOINTED_SPAN_MM)}, divisez-la en colonnes (le dessus se raccorde au-dessus d'une séparation).`,
      });
    }
    if (zone.type === 'leaf' || !zone.children?.length) {
      if (!zone.isOpenSpace && w < MIN_COMPARTMENT_WIDTH_MM - 0.5) {
        issues.push({ kind: 'division', zoneId: parent?.id ?? zone.id, message: `Compartiment de ${cm(w)} de large (min ${cm(MIN_COMPARTMENT_WIDTH_MM)}).` });
      } else if (!zone.isOpenSpace && h < MIN_COMPARTMENT_HEIGHT_MM - 0.5) {
        issues.push({ kind: 'division', zoneId: parent?.id ?? zone.id, message: `Compartiment de ${cm(h)} de haut (min ${cm(MIN_COMPARTMENT_HEIGHT_MM)}).` });
      }
      checkFacade(zone, zone.content, w, h);
      if (zone.hasDressing || zone.content === 'dressing') {
        const rail = hangingRailAvailability(w, h, dims.depth, options);
        if (!rail.allowed) issues.push({ kind: 'accessory', zoneId: zone.id, message: `Penderie impossible : ${rail.reason}.` });
      }
      return;
    }

    // Les séparations horizontales sont des étagères, sauf entre tiroirs (pas de tablette entre eux)
    const allDrawers = zone.children.every((child) => isDrawerContent(child.content));
    if (!ignoreRules && zone.type === 'horizontal' && !allDrawers && w > MAX_SHELF_SPAN_MM + 0.5) {
      issues.push({ kind: 'division', zoneId: zone.id, message: `Étagères de ${length(w)} (max ${length(MAX_SHELF_SPAN_MM)}) : divisez d'abord en colonnes.` });
    }
    checkFacade(zone, zone.doorContent, w, h);

    const sizes = childInteriorSizes(zone, w, h);
    zone.children.forEach((child, i) => visit(child, zone, sizes[i].width, sizes[i].height));
  };

  const interior = rootInteriorSize(dims.usableWidth ?? dims.width, dims.height, dims.hasSocle, dims.hasWorktop, dims.plinthMm);
  visit(root, null, interior.width, interior.height);
  return issues;
}

// Joints du dessus et du dessous (mm depuis le bord gauche du caisson), au milieu des séparations verticales du
// meuble : aucun tant qu'une plaque suffit, le moins possible sinon, et pour un seul joint le plus près du milieu.
// null : une partie sans séparation est plus longue qu'une plaque (findConstraintIssues le signale).
export function topPanelJoints(root: Zone, usableWidthMm: number): number[] | null {
  if (usableWidthMm <= PANEL_MAX_LENGTH_MM) return [];
  const separators: number[] = [];
  if (root.type === 'vertical' && root.children?.length) {
    const interior = usableWidthMm - 2 * PANEL_THICKNESS_MM;
    const widths = childInteriorSizes(root, interior, 1).map((size) => size.width);
    const gap = widths.length > 1 ? (interior - widths.reduce((sum, w) => sum + w, 0)) / (widths.length - 1) : 0;
    let x = PANEL_THICKNESS_MM;
    widths.forEach((w, i) => {
      x += w;
      if (i < widths.length - 1) {
        separators.push(x + gap / 2);
        x += gap;
      }
    });
  }

  const single = separators
    .filter((at) => at <= PANEL_MAX_LENGTH_MM && usableWidthMm - at <= PANEL_MAX_LENGTH_MM)
    .sort((a, b) => Math.abs(a - usableWidthMm / 2) - Math.abs(b - usableWidthMm / 2));
  if (single.length) return [single[0]];

  const joints: number[] = [];
  let start = 0;
  while (usableWidthMm - start > PANEL_MAX_LENGTH_MM) {
    const reachable = separators.filter((at) => at > start && at - start <= PANEL_MAX_LENGTH_MM);
    if (!reachable.length) return null;
    start = Math.max(...reachable);
    joints.push(start);
  }
  return joints;
}

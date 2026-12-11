import type { Zone } from '@/components/configurator/ZoneEditor/types';
import { DIMENSION_LIMITS, PANEL_THICKNESS_MM, clampDimension, type DimensionKey } from './constraints';
import { getCarcassHeightMm, getZoneInteriorSizeMm, isCaissonSplit, PLINTH_HEIGHT_M, verticalSeparatorMm, WORKTOP_THICKNESS_M } from './zoneBounds';
import { applySplitRatios, moveDivider, type ResizeAxis } from './zoneResize';
import { findParentZone, findZoneById, getChildRatios, getZoneSize, horizontalGapAt, totalHorizontalGap, verticalGapAt } from './zoneStats';

// Saisie d'une cote dans le plan 2D (double-clic sur un nombre). Les cases affichent leur taille intérieure utile
// (planches déduites, voir getZoneInteriorSizeMm) : la valeur saisie est donc une taille intérieure. Les chaînes de
// cotes, hors du plan, donnent au contraire les tailles extérieures (voir planChain).

const PLINTH_HEIGHT_MM = PLINTH_HEIGHT_M * 1000;
const WORKTOP_THICKNESS_MM = WORKTOP_THICKNESS_M * 1000;

// Cadre du plan : largeur utile (entre les bords arrondis), hauteur totale (socle et plateau compris)
export interface PlanFrame {
  usableWidthMm: number;
  heightMm: number;
  hasSocle: boolean;
  // Hauteur du socle (mm) quand il est posé ; absente : celle d'origine (100 mm)
  plinthHeightMm?: number;
  // Plateau posé sur le dessus du caisson (absent : pas de plateau)
  hasWorktop?: boolean;
  // Largeur des bords arrondis actifs, gauche et droite additionnées
  roundedWidthMm: number;
}

export type PlanResize =
  // Une case ou une colonne change de taille, sa voisine absorbe la différence
  | { kind: 'zone'; axis: ResizeAxis; root: Zone; requestedMm: number; appliedMm: number }
  // Rien ne partage la cote dans ce sens : c'est le meuble entier qui grandit ou rétrécit
  | { kind: 'furniture'; axis: ResizeAxis; furnitureMm: number; requestedMm: number; appliedMm: number };

const splitsAlong = (zone: Zone | null, axis: ResizeAxis) =>
  !!zone && zone.type === (axis === 'width' ? 'vertical' : 'horizontal') && (zone.children?.length ?? 0) >= 2;

// La zone qui porte réellement la cote : la case elle-même, ou le premier parent partagé dans ce sens (la largeur
// d'une étagère est celle de sa colonne). null : la cote court sur tout le meuble.
function resizableAncestor(root: Zone, zoneId: string, axis: ResizeAxis): { target: Zone; parent: Zone } | null {
  let target = findZoneById(root, zoneId);
  let parent = target ? findParentZone(root, target.id) : null;
  while (target && parent && !splitsAlong(parent, axis)) {
    target = parent;
    parent = findParentZone(root, parent.id);
  }
  return target && parent ? { target, parent } : null;
}

const plinthMm = (frame: PlanFrame) => frame.plinthHeightMm ?? PLINTH_HEIGHT_MM;

// Tout ce qui s'ajoute à l'intérieur pour faire la cote extérieure du meuble
function furnitureExtraMm(axis: ResizeAxis, frame: PlanFrame): number {
  const sides = 2 * PANEL_THICKNESS_MM;
  if (axis === 'width') return sides + frame.roundedWidthMm;
  return sides + (frame.hasSocle ? plinthMm(frame) : 0) + (frame.hasWorktop ? WORKTOP_THICKNESS_MM : 0);
}

const carcassHeightMm = (frame: PlanFrame) => getCarcassHeightMm(frame.heightMm, frame.hasSocle, frame.hasWorktop, plinthMm(frame));
const interiorSize = (root: Zone, zoneId: string, frame: PlanFrame) =>
  getZoneInteriorSizeMm(root, zoneId, frame.usableWidthMm, frame.heightMm, frame.hasSocle, frame.hasWorktop, plinthMm(frame));

// Fixe la taille intérieure (mm) d'une zone dans un axe, comme si l'on glissait sa cloison ou son étagère.
// La dernière zone d'un groupe pousse la limite qui la précède.
export function resizeFromPlan(
  root: Zone,
  zoneId: string,
  axis: ResizeAxis,
  interiorMm: number,
  frame: PlanFrame
): PlanResize | null {
  if (!Number.isFinite(interiorMm) || interiorMm <= 0 || !findZoneById(root, zoneId)) return null;
  const requestedMm = Math.round(interiorMm);

  const holder = resizableAncestor(root, zoneId, axis);
  if (!holder) {
    const extra = furnitureExtraMm(axis, frame);
    const furnitureMm = clampDimension(axis, requestedMm + extra);
    return { kind: 'furniture', axis, furnitureMm, requestedMm, appliedMm: furnitureMm - extra };
  }

  const { target, parent } = holder;
  const children = parent.children ?? [];
  const index = children.findIndex((child) => child.id === target.id);
  const interior = interiorSize(root, parent.id, frame);
  const nominal = getZoneSize(root, parent.id, frame.usableWidthMm, carcassHeightMm(frame));
  if (!interior || !nominal || index < 0) return null;

  // Longueur que se partagent les enfants, séparations déduites (même calcul que la scène 3D)
  const gap = axis === 'height' ? totalHorizontalGap(parent, PANEL_THICKNESS_MM) : (children.length - 1) * verticalGapAt(parent, PANEL_THICKNESS_MM);
  const available = interior[axis] - gap;
  if (!(available > 0)) return null;

  const ratios = getChildRatios(parent);
  const share = (requestedMm / available) * 100;
  const before = ratios.slice(0, index).reduce((sum, ratio) => sum + ratio, 0);
  const next =
    index < children.length - 1
      ? moveDivider(parent, index, before + share, nominal[axis])
      : moveDivider(parent, index - 1, 100 - share, nominal[axis]);

  const finalRatios = next ?? ratios;
  return {
    kind: 'zone',
    axis,
    root: next ? applySplitRatios(root, parent.id, next) : root,
    requestedMm,
    appliedMm: Math.round((finalRatios[index] / 100) * available),
  };
}

const AXIS_LABEL: Record<DimensionKey, string> = { width: 'Largeur', height: 'Hauteur', depth: 'Profondeur' };

// Cote extérieure du meuble saisie directement (largeur, hauteur, profondeur) : ramenée dans les limites
export function clampFurnitureDimension(key: DimensionKey, requestedMm: number) {
  const requested = Math.round(requestedMm);
  const applied = clampDimension(key, requested);
  const { min, max } = DIMENSION_LIMITS[key];
  return {
    valueMm: applied,
    notice: applied === requested ? null : `${AXIS_LABEL[key]} réglée sur ${applied} mm : le meuble mesure de ${min} à ${max} mm.`,
  };
}

// Valeur tapée dans le plan : « 450 », « 450 mm », « 45 cm », « 1,2 m ». null si ce n'est pas une longueur.
export function parsePlanLength(text: string): number | null {
  const match = /^(\d+(?:[.,]\d+)?)\s*(mm|cm|m)?$/i.exec(text.replace(/[\s  ]/g, ''));
  if (!match) return null;
  const factor = { mm: 1, cm: 10, m: 1000 }[(match[2] ?? 'mm').toLowerCase() as 'mm' | 'cm' | 'm'];
  const value = Math.round(Number(match[1].replace(',', '.')) * factor);
  return value > 0 ? value : null;
}

// Segment d'une chaîne de cotes (sous la cote générale) : un caisson, un niveau, un arrondi ou le socle
export interface ChainSegment {
  key: string;
  // Position le long du plan (mm, depuis la gauche ou depuis le haut), enveloppe complète comprise
  startMm: number;
  endMm: number;
  // Taille extérieure d'un caisson ou d'un niveau (planches comprises) ; celle des bandes (arrondi, socle, plateau)
  valueMm: number;
  // Nom lu par les lecteurs d'écran et dans l'infobulle
  name: string;
  // Zone à redimensionner quand on saisit la valeur
  zoneId?: string;
  // Épaisseur (mm) des planches comprises dans valueMm, en plus de la taille intérieure de la zone : à retirer de la
  // valeur saisie pour retrouver la taille intérieure que resizeFromPlan attend
  extraMm?: number;
  // Partie qui ne se règle pas dans le plan
  locked?: 'rounded' | 'socle' | 'worktop';
}

// Chaîne de cotes d'un axe : les caissons ou colonnes (largeur) ou les niveaux (hauteur) du premier découpage, entre les
// bords arrondis ou entre le plateau (en haut) et le socle (en bas). Ce sont des tailles extérieures, planches comprises :
// la taille intérieure affichée dans les cases, plus les planches qui entourent chaque case (19 mm de chaque côté, sauf
// entre deux tiroirs voisins, qui n'ont pas de planche entre eux). Une étagère ou une cloison simple, partagée, compte
// pour les deux cases qu'elle sépare ; la cloison double entre deux caissons est une planche pour chacun.
export function planChain(
  root: Zone,
  axis: ResizeAxis,
  frame: PlanFrame,
  rounded: { leftMm: number; rightMm: number } = { leftMm: 0, rightMm: 0 }
): ChainSegment[] {
  const isWidth = axis === 'width';
  const worktopMm = !isWidth && frame.hasWorktop ? WORKTOP_THICKNESS_MM : 0;
  const carcassStart = isWidth ? rounded.leftMm : worktopMm;
  const carcassLength = isWidth ? frame.usableWidthMm : carcassHeightMm(frame);
  const interior = (zoneId: string) => interiorSize(root, zoneId, frame)?.[axis] ?? 0;

  const segments: ChainSegment[] = [];
  if (isWidth && rounded.leftMm > 0) {
    segments.push({ key: 'rounded-left', startMm: 0, endMm: rounded.leftMm, valueMm: Math.round(rounded.leftMm), name: "Largeur de l'arrondi gauche", locked: 'rounded' });
  }
  if (worktopMm > 0) {
    segments.push({ key: 'worktop', startMm: 0, endMm: worktopMm, valueMm: Math.round(worktopMm), name: 'Épaisseur du plateau', locked: 'worktop' });
  }

  const children = root.children ?? [];
  if (splitsAlong(root, axis)) {
    const ratios = getChildRatios(root);
    let position = carcassStart;
    children.forEach((child, index) => {
      const length = (ratios[index] / 100) * carcassLength;
      // Largeur : une planche de chaque côté (le côté du meuble ou la paroi propre du caisson). Hauteur : la planche
      // au-dessus et celle en dessous, s'il y en a une (le dessus et le dessous du meuble pour le premier et le dernier niveau).
      const extraMm = isWidth
        ? 2 * PANEL_THICKNESS_MM
        : (index === 0 ? PANEL_THICKNESS_MM : horizontalGapAt(root, index - 1, PANEL_THICKNESS_MM)) +
          (index === children.length - 1 ? PANEL_THICKNESS_MM : horizontalGapAt(root, index, PANEL_THICKNESS_MM));
      const noun = isWidth ? (isCaissonSplit(root) ? 'du caisson' : 'de la colonne') : 'du niveau';
      segments.push({
        key: child.id,
        startMm: position,
        endMm: position + length,
        valueMm: Math.round(interior(child.id) + extraMm),
        name: `${isWidth ? 'Largeur' : 'Hauteur'} extérieure ${noun} ${index + 1}`,
        zoneId: child.id,
        extraMm,
      });
      position += length;
    });
  } else {
    const extraMm = 2 * PANEL_THICKNESS_MM;
    segments.push({
      key: 'carcass',
      startMm: carcassStart,
      endMm: carcassStart + carcassLength,
      valueMm: Math.round(interior(root.id) + extraMm),
      name: `${isWidth ? 'Largeur' : 'Hauteur'} extérieure du caisson`,
      zoneId: root.id,
      extraMm,
    });
  }

  const end = carcassStart + carcassLength;
  if (isWidth && rounded.rightMm > 0) {
    segments.push({ key: 'rounded-right', startMm: end, endMm: end + rounded.rightMm, valueMm: Math.round(rounded.rightMm), name: "Largeur de l'arrondi droit", locked: 'rounded' });
  }
  if (!isWidth && frame.hasSocle) {
    segments.push({ key: 'socle', startMm: end, endMm: frame.heightMm, valueMm: plinthMm(frame), name: 'Hauteur du socle', locked: 'socle' });
  }
  return segments;
}

// Phrase à montrer quand la valeur saisie a dû être ajustée ; null si elle a été prise telle quelle.
// `offsetMm` : planches comprises dans la cote saisie (une taille extérieure) ; la phrase donne alors la taille extérieure.
export function planResizeNotice(result: PlanResize, offsetMm = 0): string | null {
  if (Math.abs(result.appliedMm - result.requestedMm) < 1) return null;
  const label = AXIS_LABEL[result.axis];
  const tooBig = result.appliedMm < result.requestedMm;
  const applied = result.appliedMm + offsetMm;
  // Pas de minimum chiffré : il compte les planches, la case non (« 94 mm : au moins 10 cm » serait contradictoire)
  if (result.kind === 'furniture') {
    return `${label} réglée sur ${applied} mm : le meuble entier mesure ${tooBig ? 'au plus' : 'au moins'} ${result.furnitureMm} mm.`;
  }
  return tooBig
    ? `${label} réglée sur ${applied} mm : la case voisine est déjà à sa taille minimale.`
    : `${label} réglée sur ${applied} mm, la plus petite possible pour cette case.`;
}

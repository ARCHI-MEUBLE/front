import { ZONE_CONTENT_META, type Zone } from '@/components/configurator/ZoneEditor/types';
import { findZoneById, getChildRatios, getZoneFacade, horizontalGapAt, listLeafZones, totalHorizontalGap, verticalGapAt } from './zoneStats';

// Position des zones dans la scène 3D (mètres). Reproduit le découpage fait par la scène : l'intérieur du
// meuble se partage entre les compartiments selon leurs proportions.

export type Vec3 = [number, number, number];

export interface Box {
  center: Vec3;
  size: Vec3;
}

export interface FurnitureLayout {
  // Largeur dispo pour poser portes/cloisons/planches latérales (réduite de la largeur de chaque
  // bord avant arrondi actif, voir getUsableWidthMm) : c'est elle qu'il faut utiliser pour tout
  // calcul de disposition interne (compartiments, séparateurs, tailles affichées...). C'est une
  // grandeur relative (une largeur dispo, pas une position absolue) : le décalage visuel quand un
  // seul côté est arrondi est géré séparément, côté 3D (ThreeCanvas).
  width: number;
  // Largeur totale réelle du meuble (ce que la personne a saisi), socle et bords arrondis compris :
  // à utiliser seulement pour l'enveloppe extérieure visuelle (caméra, boîte englobante).
  declaredWidth: number;
  depth: number;
  // Hauteur du caisson, socle et plateau exclus, et hauteur du socle
  sideHeight: number;
  yOffset: number;
  // Épaisseur du plateau posé sur le caisson (0 sans plateau)
  worktop: number;
  // Épaisseur des panneaux
  thickness: number;
}

// Épaisseur des panneaux et hauteur d'origine du socle de la scène 3D. Un caisson bois a la hauteur choisie par la
// personne (80 à 150 mm, voir plinth.ts) : les fonctions ci-dessous la reçoivent en `plinthMm` ; sans elle, c'est celle-ci.
export const PANEL_THICKNESS_M = 0.019;
export const PLINTH_HEIGHT_M = 0.1;
// Plateau de meuble (plan de travail) : une planche de l'épaisseur des panneaux posée sur le dessus du caisson, comme
// le « W » de procedure_real.py (matière extérieure, 19 mm)
export const WORKTOP_THICKNESS_M = PANEL_THICKNESS_M;

// Hauteur (mm) du caisson : la hauteur totale, moins le socle (de hauteur `plinthMm`) et le plateau quand ils sont posés
export function getCarcassHeightMm(heightMm: number, hasSocle: boolean, hasWorktop = false, plinthMm = PLINTH_HEIGHT_M * 1000): number {
  return heightMm - (hasSocle ? plinthMm : 0) - (hasWorktop ? WORKTOP_THICKNESS_M * 1000 : 0);
}

// Largeur (mm) par défaut d'un bord avant arrondi quand on l'active (voir ThreeCanvas RoundedCorner
// / char=="Z" dans procedure_real.py — les deux doivent rester synchronisés), avant que la personne
// l'ajuste avec les sliders.
export const ROUNDED_EDGE_DEFAULT_WIDTH_MM = 60;
export const ROUNDED_EDGE_DEFAULT_DEPTH_MM = 60;

// Largeur (mm) réellement disponible pour la disposition interne du meuble : la largeur déclarée,
// réduite de la largeur de chaque bord avant arrondi actif (0 si inactif).
export function getUsableWidthMm(widthMm: number, leftExtensionMm = 0, rightExtensionMm = 0): number {
  const declared = widthMm || 1500;
  return Math.max(100, declared - leftExtensionMm - rightExtensionMm);
}

// Dimensions du meuble dans la scène : le socle et le plateau sont compris dans la hauteur totale
export function getFurnitureLayout(
  widthMm: number,
  heightMm: number,
  depthMm: number,
  hasSocle: boolean,
  leftExtensionMm = 0,
  rightExtensionMm = 0,
  hasWorktop = false,
  plinthMm = PLINTH_HEIGHT_M * 1000
): FurnitureLayout {
  return {
    width: getUsableWidthMm(widthMm, leftExtensionMm, rightExtensionMm) / 1000,
    declaredWidth: (widthMm || 1500) / 1000,
    depth: (depthMm || 500) / 1000,
    sideHeight: getCarcassHeightMm(heightMm || 730, hasSocle, hasWorktop, plinthMm) / 1000,
    yOffset: hasSocle ? plinthMm / 1000 : 0,
    worktop: hasWorktop ? WORKTOP_THICKNESS_M : 0,
    thickness: PANEL_THICKNESS_M,
  };
}

// Boîte d'une zone (un compartiment ou un groupe) ; null si la zone n'existe pas
export function getZoneBox(root: Zone, zoneId: string, layout: FurnitureLayout): Box | null {
  const visit = (zone: Zone, cx: number, cy: number, width: number, height: number): Box | null => {
    if (zone.id === zoneId) return { center: [cx, cy, 0], size: [width, height, layout.depth] };

    const children = zone.children;
    if (!children?.length) return null;

    // Séparateurs déduits comme dans la scène : la boîte d'une zone est son intérieur, sans les planches autour
    const ratios = getChildRatios(zone);
    const sep = verticalGapAt(zone, layout.thickness);
    const availableWidth = width - (children.length - 1) * sep;
    const availableHeight = height - totalHorizontalGap(zone, layout.thickness);
    let position = 0;
    for (let i = 0; i < children.length; i++) {
      const share = ratios[i] / 100;
      let found: Box | null;
      if (zone.type === 'horizontal') {
        const childHeight = availableHeight * share;
        found = visit(children[i], cx, cy + height / 2 - position - childHeight / 2, width, childHeight);
        position += childHeight + (i < children.length - 1 ? horizontalGapAt(zone, i, layout.thickness) : 0);
      } else {
        const childWidth = availableWidth * share;
        found = visit(children[i], cx - width / 2 + position + childWidth / 2, cy, childWidth, height);
        position += childWidth + sep;
      }
      if (found) return found;
    }
    return null;
  };

  return visit(
    root,
    0,
    layout.sideHeight / 2 + layout.yOffset,
    layout.width - 2 * layout.thickness,
    layout.sideHeight - 2 * layout.thickness
  );
}

// Une division verticale à la racine sépare des caissons : chacun a sa propre paroi, la cloison entre deux est donc
// double (deux planches l'une contre l'autre). Même règle que la scène 3D (isCaissonSplit de ThreeCanvas) ; partout
// ailleurs une cloison est une seule planche.
export function isCaissonSplit(zone: Zone): boolean {
  return zone.id === 'root' && zone.type === 'vertical';
}

// Nombre de planches de chaque cloison d'une division verticale
export function verticalPlankCount(zone: Zone): 1 | 2 {
  return isCaissonSplit(zone) ? 2 : 1;
}

// Épaisseur (mm) retirée à chaque limite d'une division verticale
export function verticalSeparatorMm(zone: Zone): number {
  return verticalPlankCount(zone) * PANEL_THICKNESS_M * 1000;
}

// Taille intérieure utile (mm) d'un compartiment : la largeur/hauteur réellement disponible une fois
// déduite l'épaisseur des panneaux (côtés, dessus/dessous, séparateurs) — contrairement à getZoneSize
// (zoneStats.ts), purement proportionnel, qui donne la taille nominale du compartiment, planches
// comprises. Reproduit le découpage de collectGridCells (ThreeCanvas) : chaque niveau de division
// retire l'épaisseur des séparateurs entre ses enfants avant de répartir au prorata.
// `usableWidthMm` est déjà réduite des bords arrondis actifs (voir getUsableWidthMm) ; `heightMm` est
// la hauteur totale déclarée (socle et plateau compris), réduite ici du socle et du plateau quand ils sont posés.
export function getZoneInteriorSizeMm(
  root: Zone,
  zoneId: string,
  usableWidthMm: number,
  heightMm: number,
  hasSocle: boolean,
  hasWorktop = false,
  plinthMm = PLINTH_HEIGHT_M * 1000
): { width: number; height: number } | null {
  const thicknessMm = PANEL_THICKNESS_M * 1000;
  const sideHeightMm = getCarcassHeightMm(heightMm || 730, hasSocle, hasWorktop, plinthMm);

  const visit = (zone: Zone, width: number, height: number): { width: number; height: number } | null => {
    if (zone.id === zoneId) return { width, height };

    const children = zone.children;
    if (!children?.length) return null;

    const ratios = getChildRatios(zone);
    const isVertical = zone.type === 'vertical';
    const gap = isVertical ? (children.length - 1) * verticalGapAt(zone, thicknessMm) : totalHorizontalGap(zone, thicknessMm);
    const available = (isVertical ? width : height) - gap;

    for (let i = 0; i < children.length; i++) {
      const childSize = (available * ratios[i]) / 100;
      const found = isVertical ? visit(children[i], childSize, height) : visit(children[i], width, childSize);
      if (found) return found;
    }
    return null;
  };

  return visit(root, usableWidthMm - 2 * thicknessMm, sideHeightMm - 2 * thicknessMm);
}

// Plus petite boîte contenant toutes les boîtes données
export function unionBoxes(boxes: Box[]): Box | null {
  if (boxes.length === 0) return null;
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const { center, size } of boxes) {
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis], center[axis] - size[axis] / 2);
      max[axis] = Math.max(max[axis], center[axis] + size[axis] / 2);
    }
  }
  return {
    center: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2],
    size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]],
  };
}

// Enveloppe extérieure du meuble, socle, plateau et bords arrondis compris (du sol à sa hauteur totale)
export function getFurnitureBox(layout: FurnitureLayout): Box {
  const height = layout.sideHeight + layout.yOffset + layout.worktop;
  return { center: [0, height / 2, 0], size: [layout.declaredWidth, height, layout.depth] };
}

// Une limite entre deux enfants d'un groupe, telle que la scène 3D la dessine (cloison ou étagère)
export interface Divider {
  // Groupe dont on déplace la limite entre les enfants `index` et `index + 1`
  zoneId: string;
  index: number;
  // 'x' : cloison, elle se déplace de gauche à droite ; 'y' : étagère, de haut en bas
  axis: 'x' | 'y';
  // Milieu du séparateur, sur la face avant du meuble
  center: Vec3;
  // Longueur du séparateur : hauteur d'une cloison, largeur d'une étagère
  length: number;
  // Bord du groupe d'où l'on compte (gauche pour une cloison, haut pour une étagère) et longueur que se
  // partagent ses enfants, épaisseur des séparateurs déduite
  start: number;
  available: number;
  thickness: number;
  // Épaisseur des planches entre le début du groupe et cette limite (les limites sans planche comptent pour 0)
  before: number;
  // Identifiant du panneau dans la scène (outil « Retirer planches »)
  panelId: string;
  // Le séparateur est derrière une porte de groupe : invisible tant qu'elle est fermée
  behindDoor: boolean;
}

// Séparateurs de la scène 3D. Contrairement à getZoneBox, l'épaisseur des séparateurs est déduite comme dans
// la scène (collectSeparators de ThreeCanvas) : une poignée posée ici tombe pile sur la planche.
export function getDividers(root: Zone, layout: FurnitureLayout): Divider[] {
  const t = layout.thickness;
  const dividers: Divider[] = [];

  const visit = (zone: Zone, cx: number, cy: number, width: number, height: number, path: string, doorAbove: boolean) => {
    const children = zone.children;
    if (!children?.length) return;

    const zoneDoor = zone.doorContent || zone.content;
    const behindDoor = doorAbove || (typeof zoneDoor === 'string' && zoneDoor.includes('door'));

    if (children.length === 1) {
      visit(children[0], cx, cy, width, height, `${path}c0-`, behindDoor);
      return;
    }

    const ratios = getChildRatios(zone);
    if (zone.type === 'vertical') {
      const sep = verticalGapAt(zone, t);
      const available = width - (children.length - 1) * sep;
      const left = cx - width / 2;
      let x = left;
      children.forEach((child, i) => {
        const childWidth = (available * ratios[i]) / 100;
        if (i < children.length - 1) {
          dividers.push({
            zoneId: zone.id, index: i, axis: 'x',
            center: [x + childWidth + sep / 2, cy, layout.depth / 2],
            length: height, start: left, available, thickness: sep, before: i * sep,
            panelId: `separator-v-${path}v${i}-0`, behindDoor,
          });
        }
        visit(child, x + childWidth / 2, cy, childWidth, height, `${path}c${i}-`, behindDoor);
        x += childWidth + sep;
      });
    } else if (zone.type === 'horizontal') {
      // Deux tiroirs voisins : pas de planche, la limite n'a pas d'épaisseur (la poignée de glissement reste utilisable)
      const available = height - totalHorizontalGap(zone, t);
      const top = cy + height / 2;
      let y = top;
      let before = 0;
      children.forEach((child, i) => {
        const childHeight = (available * ratios[i]) / 100;
        const gap = i < children.length - 1 ? horizontalGapAt(zone, i, t) : 0;
        if (i < children.length - 1) {
          dividers.push({
            zoneId: zone.id, index: i, axis: 'y',
            center: [cx, y - childHeight - gap / 2, layout.depth / 2],
            length: width, start: top, available, thickness: gap, before,
            panelId: `separator-h-${path}h${i}-0`, behindDoor,
          });
        }
        visit(child, cx, y - childHeight / 2, width, childHeight, `${path}r${i}-`, behindDoor);
        y -= childHeight + gap;
        before += gap;
      });
    }
  };

  visit(root, 0, layout.sideHeight / 2 + layout.yOffset, layout.width - 2 * layout.thickness, layout.sideHeight - 2 * layout.thickness, '', false);
  return dividers;
}

// Part cumulée (%) des enfants qui précèdent la limite quand le milieu de son séparateur est à `coord`
// (x d'une cloison, y d'une étagère). Inverse du placement fait par getDividers.
export function dividerPercentAt(divider: Divider, coord: number): number {
  const { start, available, thickness, before } = divider;
  const offset = divider.axis === 'x' ? coord - start : start - coord;
  return ((offset - before - thickness / 2) / available) * 100;
}

export interface ZoneDescription {
  title: string;
  // Contenu et dimensions : « Tiroir · 567 × 730 mm »
  detail: string;
  // La zone porte une porte ou un tiroir qui peut s'ouvrir
  openable: boolean;
}

// Texte affiché dans l'infobulle d'une zone survolée dans la vue 3D
// `widthMm` : largeur utile (bords arrondis déduits), `heightMm` : hauteur totale (socle compris). La taille affichée est
// la taille intérieure, la même que sur le plan 2D : socle (de hauteur `plinthMm`) et plateau déduits comme là-bas.
export function describeZone(
  root: Zone,
  zoneId: string,
  widthMm: number,
  heightMm: number,
  hasSocle = false,
  hasWorktop = false,
  plinthMm = PLINTH_HEIGHT_M * 1000
): ZoneDescription | null {
  const zone = findZoneById(root, zoneId);
  if (!zone) return null;

  const leaves = listLeafZones(root);
  const isLeaf = zone.type === 'leaf' || !zone.children?.length;

  let title = 'Meuble entier';
  let content: string | null = null;
  if (isLeaf) {
    if (leaves.length > 1) title = `Compartiment ${leaves.findIndex((leaf) => leaf.id === zone.id) + 1} sur ${leaves.length}`;
    content = !zone.content || zone.content === 'empty' ? 'Vide' : ZONE_CONTENT_META[zone.content]?.label ?? null;
  } else {
    if (zone.id !== 'root') title = `Groupe · ${zone.children!.length} ${zone.type === 'horizontal' ? 'niveaux' : 'colonnes'}`;
    if (zone.doorContent && zone.doorContent !== 'empty') content = ZONE_CONTENT_META[zone.doorContent]?.label ?? null;
  }

  const size = getZoneInteriorSizeMm(root, zoneId, widthMm, heightMm, hasSocle, hasWorktop, plinthMm);
  const dimensions = size ? `${Math.round(size.width)} × ${Math.round(size.height)} mm` : null;

  return {
    title,
    detail: [content, dimensions].filter(Boolean).join(' · '),
    openable: !!getZoneFacade(zone),
  };
}

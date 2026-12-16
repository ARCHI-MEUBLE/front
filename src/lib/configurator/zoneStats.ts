import type { Zone, ZoneContent } from '@/components/configurator/ZoneEditor/types';

const SINGLE_DOOR_CONTENTS: ZoneContent[] = [
  'door',
  'door_right',
  'push_door',
  'push_door_right',
  'mirror_door',
  'mirror_door_right',
];

const DRAWER_CONTENTS: ZoneContent[] = ['drawer', 'push_drawer'];

// Façades sans poignée : ouverture par pression
const PUSH_CONTENTS: ZoneContent[] = ['push_door', 'push_door_right', 'push_drawer'];

export function isDoorContent(content?: ZoneContent): boolean {
  return !!content && (content === 'door_double' || content === 'sliding_door' || SINGLE_DOOR_CONTENTS.includes(content));
}

// Porte coulissante : vantaux sur rail, à l'intérieur du meuble (voir lib/configurator/slidingDoor.ts)
export function isSlidingDoor(content?: ZoneContent | null): boolean {
  return content === 'sliding_door';
}

export function isDrawerContent(content?: ZoneContent): boolean {
  return !!content && DRAWER_CONTENTS.includes(content);
}

export function isPushContent(content?: ZoneContent): boolean {
  return !!content && PUSH_CONTENTS.includes(content);
}

// Une façade (porte ou tiroir) est posée sur la zone, directement ou via un groupe parent
export function getZoneFacade(zone: Zone): ZoneContent | undefined {
  if (zone.type === 'leaf') {
    return isDoorContent(zone.content) || isDrawerContent(zone.content) ? zone.content : undefined;
  }
  return zone.doorContent && zone.doorContent !== 'empty' ? zone.doorContent : undefined;
}

export interface ZoneStats {
  compartments: number;
  doors: number;
  drawers: number;
  niches: number;
  lights: number;
  cableHoles: number;
  // Tablettes mobiles : étagères dont les plaques latérales portent des trous de perçage (voir movableShelves.ts)
  movableShelves: number;
  dressings: number;
}

export function computeZoneStats(root: Zone): ZoneStats {
  const stats: ZoneStats = {
    compartments: 0,
    doors: 0,
    drawers: 0,
    niches: 0,
    lights: 0,
    cableHoles: 0,
    movableShelves: countMovableShelves(root),
    dressings: 0,
  };

  const countDoors = (content?: ZoneContent) => {
    if (content === 'door_double') return 2;
    return isDoorContent(content) ? 1 : 0;
  };

  const visit = (zone: Zone) => {
    stats.doors += countDoors(zone.doorContent);

    if (zone.type === 'leaf') {
      if (!zone.isOpenSpace) stats.compartments += 1;
      stats.doors += countDoors(zone.content);
      if (isDrawerContent(zone.content)) stats.drawers += 1;
      if (zone.content === 'niche') stats.niches += 1;
      if (zone.hasLight) stats.lights += 1;
      if (zone.hasCableHole) stats.cableHoles += 1;
      if (zone.hasDressing) stats.dressings += 1;
      return;
    }

    zone.children?.forEach(visit);
  };

  visit(root);
  return stats;
}

// Compartiments dans l'ordre de lecture du plan (même numérotation que le plan 2D)
export function listLeafZones(root: Zone): Zone[] {
  if (root.type === 'leaf') return [root];
  return (root.children ?? []).flatMap(listLeafZones);
}

// Deux tiroirs l'un sur l'autre n'ont pas besoin de planche entre eux : chacun coulisse sur ses glissières, fixées aux
// montants. La planche reste quand le client la demande (`keepDividers` sur la division) ou quand l'un des deux niveaux
// n'est pas un tiroir (elle sert alors d'étagère ou de plafond à l'autre). Même règle que FurnitureCostLines côté back.
export function drawerPairs(zone: Zone): boolean[] {
  const children = zone.children ?? [];
  if (zone.type !== 'horizontal') return [];
  return children.slice(1).map((child, index) => isDrawerContent(children[index].content) && isDrawerContent(child.content));
}

// Au moins deux tiroirs voisins : c'est là que l'option « garder les planches » a un sens
export function canKeepDividers(zone: Zone): boolean {
  return drawerPairs(zone).some(Boolean);
}

// Une planche sépare le niveau `index` du suivant (index 0 = limite entre les deux premiers niveaux)
export function hasDividerBetween(zone: Zone, index: number): boolean {
  return zone.keepDividers === true || !drawerPairs(zone)[index];
}

// Ce qui empêche un compartiment de border une tablette mobile : elle monte et descend, il ne peut donc y avoir de chaque
// côté qu'un compartiment vide (ou sans fond, `noBack`), rien qu'elle puisse heurter.
// - 'divided' : il est découpé en plusieurs compartiments ;
// - 'filled'  : il porte une façade (porte, tiroir, porte coulissante...), une niche, une penderie, un éclairage...
// Le passe-câble ne gêne pas (c'est un trou dans le fond), pas plus que le fond retiré.
export type ShelfNeighbourBlocker = 'divided' | 'filled';

export function movableShelfBlocker(zone: Zone): ShelfNeighbourBlocker | null {
  if (zone.type !== 'leaf' || zone.children?.length) return 'divided';
  const hasContent = !!zone.content && zone.content !== 'empty';
  return hasContent || zone.doorContent || zone.hasDressing || zone.hasLight || zone.isOpenSpace ? 'filled' : null;
}

// Une planche existe sous le niveau `index` d'une division horizontale, le client en a fait une tablette mobile
// (`movableShelfBelow` sur le niveau qui la surmonte, voir movableShelves.ts), et les deux compartiments qu'elle sépare
// sont libres (movableShelfBlocker) : un choix resté sur une étagère devenue impossible est sans objet, il ne compte pas
export function isMovableDivider(zone: Zone, index: number): boolean {
  const children = zone.children ?? [];
  // La dernière zone d'un groupe n'a pas d'étagère dessous : son choix, s'il en reste un, est sans objet
  return (
    zone.type === 'horizontal' &&
    index >= 0 &&
    index < children.length - 1 &&
    children[index].movableShelfBelow === true &&
    hasDividerBetween(zone, index) &&
    movableShelfBlocker(children[index]) === null &&
    movableShelfBlocker(children[index + 1]) === null
  );
}

// Nombre de tablettes mobiles du meuble (un choix devenu sans objet, faute de planche dessous, ne compte pas)
export function countMovableShelves(root: Zone): number {
  let count = 0;
  const visit = (zone: Zone) => {
    const children = zone.children ?? [];
    if (zone.type === 'horizontal') {
      for (let index = 0; index < children.length - 1; index++) if (isMovableDivider(zone, index)) count += 1;
    }
    children.forEach(visit);
  };
  visit(root);
  return count;
}

// Épaisseur (mm ou m, comme `thickness`) retirée entre deux colonnes d'une division verticale. Une division
// verticale à la racine sépare des caissons : chacun a sa propre paroi, donc double planche (même règle que
// separatorThickness dans ThreeCanvas). Entre deux colonnes d'un compartiment, c'est une seule cloison.
export function verticalGapAt(zone: Zone, thickness: number): number {
  return zone.id === 'root' && zone.type === 'vertical' ? thickness * 2 : thickness;
}

// Épaisseur (mm ou m, comme `thickness`) retirée à la limite `index` d'une division horizontale
export function horizontalGapAt(zone: Zone, index: number, thickness: number): number {
  return hasDividerBetween(zone, index) ? thickness : 0;
}

// Épaisseur totale retirée entre tous les niveaux d'une division horizontale
export function totalHorizontalGap(zone: Zone, thickness: number): number {
  const limits = Math.max(0, (zone.children?.length ?? 0) - 1);
  let total = 0;
  for (let index = 0; index < limits; index++) total += horizontalGapAt(zone, index, thickness);
  return total;
}

// Part (en %) de chaque enfant d'une zone divisée
export function getChildRatios(zone: Zone): number[] {
  const children = zone.children ?? [];
  if (zone.splitRatios?.length === children.length) return zone.splitRatios;
  if (children.length === 2 && zone.splitRatio !== undefined) return [zone.splitRatio, 100 - zone.splitRatio];
  return children.map(() => 100 / children.length);
}

// Dimensions (mm) d'une zone, déduites des proportions de chaque division
export function getZoneSize(
  zone: Zone,
  targetId: string,
  width: number,
  height: number
): { width: number; height: number } | null {
  if (zone.id === targetId) return { width, height };
  const children = zone.children;
  if (!children?.length) return null;

  const ratios = getChildRatios(zone);
  for (let i = 0; i < children.length; i++) {
    const share = ratios[i] / 100;
    const found = getZoneSize(
      children[i],
      targetId,
      zone.type === 'vertical' ? width * share : width,
      zone.type === 'horizontal' ? height * share : height
    );
    if (found) return found;
  }
  return null;
}

// Parent direct d'une zone (null pour la racine ou une zone inconnue)
export function findParentZone(root: Zone, id: string): Zone | null {
  for (const child of root.children ?? []) {
    if (child.id === id) return root;
    const found = findParentZone(child, id);
    if (found) return found;
  }
  return null;
}

// Zone de l'arbre portant cet identifiant
export function findZoneById(root: Zone, id: string): Zone | null {
  if (root.id === id) return root;
  for (const child of root.children ?? []) {
    const found = findZoneById(child, id);
    if (found) return found;
  }
  return null;
}

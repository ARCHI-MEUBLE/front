import type { Zone } from '@/components/configurator/ZoneEditor/types';
import { hasDividerBetween, movableShelfBlocker, type ShelfNeighbourBlocker } from './zoneStats';

export { countMovableShelves, isMovableDivider, movableShelfBlocker } from './zoneStats';

// Tablette mobile : une étagère dont les plaques latérales sont percées de petits trous, au-dessus et en dessous,
// pour la monter ou la descendre. Le choix se fait étagère par étagère (jamais pour tout le meuble). Les trous ne
// sont qu'un repère dessiné dans la vue 3D : ni le prix ni le générateur ne les connaissent.
//
// Elle n'est possible qu'entre deux compartiments vides (ou sans fond) : ni tiroir, porte, niche, penderie, éclairage
// ni division à l'intérieur de l'un ou de l'autre (movableShelfBlocker). Un choix resté sur une étagère devenue
// impossible n'est plus compté ni dessiné (isMovableDivider), et revient si les compartiments se vident.
//
// Une étagère est la planche entre deux niveaux d'une division horizontale. Elle se repère par la zone qui la
// surmonte (`movableShelfBelow` sur cette zone), pas par un numéro : ajouter ou retirer une section ne décale rien.

// Trou de perçage : 5 mm de diamètre, centré à 5 mm de la face de l'étagère, au-dessus de sa face haute et en dessous
// de sa face basse. Deux trous par côté et par rangée, à 37 mm du bord avant et du fond (le repère du système 32 mm).
export const SHELF_PIN_HOLE_RADIUS_M = 0.0025;
export const SHELF_PIN_HOLE_OFFSET_M = 0.005;
export const SHELF_PIN_HOLE_SETBACK_M = 0.037;
// Le rond noir flotte juste devant la plaque pour ne pas scintiller avec elle
export const SHELF_PIN_HOLE_LIFT_M = 0.0008;

// Une étagère, repérée par la zone qui la surmonte
export interface ShelfRef {
  // Zone au-dessus de l'étagère : c'est elle qui porte `movableShelfBelow`
  zoneId: string;
}

export interface ShelvesAround {
  // Étagère juste au-dessus du compartiment, ou null : c'est le dessus du meuble, ou deux tiroirs sans planche entre eux
  above: ShelfRef | null;
  // Étagère juste en dessous
  below: ShelfRef | null;
}

function pathTo(root: Zone, id: string): Zone[] | null {
  if (root.id === id) return [root];
  for (const child of root.children ?? []) {
    const found = pathTo(child, id);
    if (found) return [root, ...found];
  }
  return null;
}

// Les étagères qui bordent un compartiment : celle de dessus et celle de dessous. On remonte l'arbre jusqu'à la
// première division horizontale où le compartiment (ou le groupe qui le contient) a un voisin de ce côté.
export function shelvesAround(root: Zone, zoneId: string): ShelvesAround {
  const path = pathTo(root, zoneId);
  const none: ShelvesAround = { above: null, below: null };
  if (!path) return none;

  let above: ShelfRef | null | undefined;
  let below: ShelfRef | null | undefined;
  for (let i = path.length - 2; i >= 0 && (above === undefined || below === undefined); i--) {
    const parent = path[i];
    if (parent.type !== 'horizontal' || !parent.children) continue;
    const index = parent.children.findIndex((child) => child.id === path[i + 1].id);
    if (above === undefined && index > 0) {
      above = hasDividerBetween(parent, index - 1) ? { zoneId: parent.children[index - 1].id } : null;
    }
    if (below === undefined && index < parent.children.length - 1) {
      below = hasDividerBetween(parent, index) ? { zoneId: path[i + 1].id } : null;
    }
  }
  return { above: above ?? null, below: below ?? null };
}

// Les deux zones que sépare l'étagère : celle qui la surmonte (`shelf.zoneId`) et celle juste en dessous
function shelfNeighbours(root: Zone, shelf: ShelfRef): { above: Zone; below: Zone } | null {
  const children = root.children ?? [];
  if (root.type === 'horizontal') {
    const index = children.findIndex((child) => child.id === shelf.zoneId);
    if (index >= 0 && index < children.length - 1) return { above: children[index], below: children[index + 1] };
  }
  for (const child of children) {
    const found = shelfNeighbours(child, shelf);
    if (found) return found;
  }
  return null;
}

const blockerOfShelf = (root: Zone, shelf: ShelfRef): ShelfNeighbourBlocker | null => {
  const around = shelfNeighbours(root, shelf);
  return around ? movableShelfBlocker(around.above) ?? movableShelfBlocker(around.below) : 'divided';
};

// Pourquoi l'étagère `side` du compartiment sélectionné ne peut pas être une tablette mobile (undefined : elle peut).
// `side` : 'above' pour l'étagère au-dessus du compartiment, 'below' pour celle en dessous. Le texte nomme le
// compartiment fautif, en commençant par celui qu'on a sélectionné.
export function movableShelfBlockReason(root: Zone, shelf: ShelfRef, selectedZoneId: string, side: 'above' | 'below'): string | undefined {
  const around = shelfNeighbours(root, shelf);
  if (!around) return undefined;
  // La zone du côté du compartiment sélectionné (ou le niveau qui le contient) et celle de l'autre côté de l'étagère
  const own = side === 'above' ? around.below : around.above;
  const other = side === 'above' ? around.above : around.below;
  const culprit = movableShelfBlocker(own) ? own : movableShelfBlocker(other) ? other : null;
  if (!culprit) return undefined;
  const subject =
    culprit === other
      ? `le compartiment ${side === 'above' ? 'du dessus' : 'du dessous'}`
      : culprit.id === selectedZoneId
        ? 'ce compartiment'
        : 'le niveau de ce compartiment';
  return `Pour une tablette mobile, ${subject} doit être vide ou sans fond (ni tiroir, porte, niche, penderie, éclairage ou autre compartiment dedans).`;
}

// Pose ou retire la tablette mobile de l'étagère. Un choix retiré disparaît de la zone plutôt que de rester à faux. On
// n'en pose pas entre des compartiments qui ne sont pas libres (movableShelfBlocker) : l'arbre revient tel quel.
export function toggleMovableShelf(root: Zone, shelf: ShelfRef): Zone {
  const visit = (zone: Zone): Zone => {
    if (zone.id === shelf.zoneId) {
      const { movableShelfBelow, ...rest } = zone;
      if (movableShelfBelow) return rest;
      return blockerOfShelf(root, shelf) ? zone : { ...zone, movableShelfBelow: true };
    }
    if (!zone.children) return zone;
    const children = zone.children.map(visit);
    return children.some((child, index) => child !== zone.children![index]) ? { ...zone, children } : zone;
  };
  return visit(root);
}

export function isMovableShelf(root: Zone, shelf: ShelfRef): boolean {
  const visit = (zone: Zone): boolean | null => {
    if (zone.id === shelf.zoneId) return zone.movableShelfBelow === true;
    for (const child of zone.children ?? []) {
      const found = visit(child);
      if (found !== null) return found;
    }
    return null;
  };
  return visit(root) === true;
}

export interface ShelfPinHole {
  // Centre du rond dans la scène (m)
  position: [number, number, number];
  // Rotation autour de y : +π/2 tourne le rond vers +x (plaque de gauche), −π/2 vers −x (plaque de droite)
  rotationY: number;
}

// Trous d'une tablette mobile : sur la face intérieure de chaque plaque latérale (celle de gauche et celle de droite
// de l'étagère), deux rangées (au-dessus et en dessous de l'étagère) de deux trous (près de l'avant et près du fond).
// x, y, z : centre de l'étagère ; width : sa largeur (entre les plaques) ; thickness : son épaisseur ; depth : sa
// profondeur (de l'avant au fond).
export function shelfPinHoles({
  x,
  y,
  z,
  width,
  thickness,
  depth,
}: {
  x: number;
  y: number;
  z: number;
  width: number;
  thickness: number;
  depth: number;
}): ShelfPinHole[] {
  const rows = [y + thickness / 2 + SHELF_PIN_HOLE_OFFSET_M, y - thickness / 2 - SHELF_PIN_HOLE_OFFSET_M];
  const columns = [z + depth / 2 - SHELF_PIN_HOLE_SETBACK_M, z - depth / 2 + SHELF_PIN_HOLE_SETBACK_M];
  const sides = [
    { x: x - width / 2 + SHELF_PIN_HOLE_LIFT_M, rotationY: Math.PI / 2 },
    { x: x + width / 2 - SHELF_PIN_HOLE_LIFT_M, rotationY: -Math.PI / 2 },
  ];
  return sides.flatMap((side) =>
    rows.flatMap((rowY) => columns.map((columnZ) => ({ position: [side.x, rowY, columnZ] as [number, number, number], rotationY: side.rotationY })))
  );
}

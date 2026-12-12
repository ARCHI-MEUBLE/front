import type { Zone, ZoneContent } from '@/components/configurator/ZoneEditor/types';
import {
  DIMENSION_LIMITS,
  DOOR_LEAF_WIDTH,
  DRAWER_LIMITS,
  HANGING_RAIL_LIMITS,
  MAX_SHELF_SPAN_MM,
  MAX_UNJOINTED_SPAN_MM,
  MIN_COMPARTMENT_HEIGHT_MM,
  MIN_COMPARTMENT_WIDTH_MM,
  PANEL_THICKNESS_MM,
  type ConstraintIssue,
  type DimensionKey,
  childInteriorSizes,
  clampDimension,
  facadeAvailability,
  findConstraintIssues,
  hangingRailAvailability,
  maxPartsFor,
  rootInteriorSize,
} from './constraints';
import { getChildRatios, isDoorContent, isDrawerContent, totalHorizontalGap, verticalGapAt } from './zoneStats';
import { SLIDING_DOOR_MIN_WIDTH_MM } from './slidingDoor';
import type { MountingStyle } from './worktop';
import { tallestDrawerModelFitting } from './drawerFacade';
import { formatCm, formatCmUp, resolveZoneDrawerModel } from './drawerModels';

/**
 * Correction automatique d'un meuble hors limites de fabrication (bouton « Corriger ») : on garde ce que le
 * client a voulu en le rendant fabricable plutôt qu'en le supprimant.
 * - Trop large pour un tiroir, une porte, une étagère ou une penderie : la partie est partagée en colonnes
 *   identiques (une pile de tiroirs de 1,38 m devient deux piles de 69 cm).
 * - Porte simple trop large : double porte ; double porte trop étroite : porte simple.
 * - Compartiments trop petits : parties remises à égalité, ou moins nombreuses si cela ne suffit pas.
 * - Dimensions hors limites : ramenées à la limite.
 * - Ce qui ne peut pas être sauvé (tiroir trop étroit, penderie trop basse…) est retiré.
 */

// Mêmes dimensions que la vérification de la page : `usableWidth` est la largeur intérieure, bords arrondis déduits.
// Sans elle, la correction travaillait sur la largeur totale et ne voyait pas les façades trop étroites.
// `roundedWidth` : largeur des bords arrondis actifs (gauche + droite), qui ne change pas quand la largeur est corrigée.
// `hasSocle`, `hasWorktop` et `plinthMm` (hauteur du socle, 100 mm sans valeur) donnent la hauteur réellement utile du caisson.
type Dims = {
  width: number;
  height: number;
  depth: number;
  usableWidth?: number;
  roundedWidth?: number;
  hasSocle?: boolean;
  hasWorktop?: boolean;
  plinthMm?: number;
  // Montage des façades (applique sans valeur) : il décide de la profondeur minimale d'un tiroir
  mountingStyle?: MountingStyle;
};

export interface ConstraintFix {
  root: Zone;
  dims: Dims;
  // Ce qui a été modifié, pour l'annoncer au client
  changes: string[];
  // Problèmes restants (vide si le meuble est désormais fabricable)
  remaining: ConstraintIssue[];
}

const cm = (mm: number) => `${Math.round(mm / 10)} cm`;
const length = (mm: number) => (mm >= 1000 ? `${(mm / 1000).toLocaleString('fr-FR')} m` : cm(mm));

const PLAIN_DOORS: ZoneContent[] = ['door', 'door_right'];
const LEFT_TO_RIGHT: Partial<Record<ZoneContent, ZoneContent>> = {
  door: 'door_right',
  mirror_door: 'mirror_door_right',
  push_door: 'push_door_right',
};
const RIGHT_TO_LEFT = Object.fromEntries(Object.entries(LEFT_TO_RIGHT).map(([left, right]) => [right, left])) as Partial<
  Record<ZoneContent, ZoneContent>
>;

const FACADE_NAMES: Partial<Record<ZoneContent, string>> = {
  door: 'porte',
  door_right: 'porte',
  door_double: 'double porte',
  sliding_door: 'porte coulissante',
  push_door: 'porte push',
  push_door_right: 'porte push',
  mirror_door: 'porte vitrée',
  mirror_door_right: 'porte vitrée',
  drawer: 'tiroir',
  push_drawer: 'tiroir push',
};

const hasFacade = (content?: ZoneContent) => isDoorContent(content) || isDrawerContent(content);
const hasRail = (zone: Zone) => !!zone.hasDressing || zone.content === 'dressing';
const isLeaf = (zone: Zone) => zone.type === 'leaf' || !zone.children?.length;

function equalRatios(count: number): Pick<Zone, 'splitRatio' | 'splitRatios'> {
  if (count === 2) return { splitRatio: 50, splitRatios: undefined };
  return { splitRatio: undefined, splitRatios: Array.from({ length: count }, () => 100 / count) };
}

// ── Largeur maximale ─────────────────────────────────────────────────────────

type WidthLimit = { max: number; cause: string };
const NO_LIMIT: WidthLimit = { max: Infinity, cause: '' };
const narrowest = (a: WidthLimit, b: WidthLimit) => (b.max < a.max ? b : a);

// Largeur maximale d'une façade ; une porte simple ordinaire peut devenir double porte, elle va donc jusqu'à 1,2 m
function facadeLimit(content?: ZoneContent): WidthLimit {
  // Porte coulissante : un vantail de plus quand l'ouverture s'élargit, jamais besoin de la partager
  if (!hasFacade(content) || content === 'sliding_door') return NO_LIMIT;
  if (isDrawerContent(content)) return { max: DRAWER_LIMITS.maxWidth, cause: `tiroirs : ${length(DRAWER_LIMITS.maxWidth)} max` };
  if (content === 'door_double' || PLAIN_DOORS.includes(content!)) {
    return { max: DOOR_LEAF_WIDTH.max * 2, cause: `doubles portes : ${length(DOOR_LEAF_WIDTH.max * 2)} max` };
  }
  return { max: DOOR_LEAF_WIDTH.max, cause: `${FACADE_NAMES[content!] ?? 'porte'} : ${length(DOOR_LEAF_WIDTH.max)} max` };
}

// Limite de largeur d'une zone et de tout ce qui partage sa largeur : façades, étagères d'une pile, penderie.
// Les colonnes d'un groupe vertical sont plus étroites que lui : elles sont vérifiées à leur tour.
function widthLimit(zone: Zone): WidthLimit {
  // Sans séparation verticale, le dessus et le dessous de la partie sont une seule plaque
  let limit = narrowest(facadeLimit(zone.doorContent), { max: MAX_UNJOINTED_SPAN_MM, cause: `dessus en une plaque : ${length(MAX_UNJOINTED_SPAN_MM)} max sans séparation` });
  if (isLeaf(zone)) {
    limit = narrowest(limit, facadeLimit(zone.content));
    if (hasRail(zone)) limit = narrowest(limit, { max: HANGING_RAIL_LIMITS.maxWidth, cause: `penderie : ${length(HANGING_RAIL_LIMITS.maxWidth)} max` });
    return limit;
  }
  if (zone.type === 'horizontal') {
    // Mêmes règles que findConstraintIssues : pas d'étagère entre des tiroirs empilés
    if (!zone.children!.every((child) => isDrawerContent(child.content))) {
      limit = narrowest(limit, { max: MAX_SHELF_SPAN_MM, cause: `étagères : ${length(MAX_SHELF_SPAN_MM)} max` });
    }
    for (const child of zone.children!) {
      limit = narrowest(limit, child.type === 'vertical' ? facadeLimit(child.doorContent) : widthLimit(child));
    }
  }
  return limit;
}

// ── Partage en colonnes ──────────────────────────────────────────────────────

function collectIds(zone: Zone, ids: Set<string>): Set<string> {
  ids.add(zone.id);
  zone.children?.forEach((child) => collectIds(child, ids));
  return ids;
}

function freshId(base: string, taken: Set<string>): string {
  let n = 1;
  while (taken.has(`${base}-${n}`)) n += 1;
  const id = `${base}-${n}`;
  taken.add(id);
  return id;
}

// Copie d'une zone avec de nouveaux identifiants, ses portes simples ouvrant du côté demandé
function copyZone(zone: Zone, side: 'left' | 'right', taken: Set<string>): Zone {
  const turn = (content?: ZoneContent) => {
    if (!content) return content;
    return (side === 'right' ? LEFT_TO_RIGHT[content] : RIGHT_TO_LEFT[content]) ?? content;
  };
  const copy: Zone = { ...zone, id: freshId(zone.id, taken), content: turn(zone.content), doorContent: turn(zone.doorContent) };
  if (copy.content === undefined) delete copy.content;
  if (copy.doorContent === undefined) delete copy.doorContent;
  if (zone.children) copy.children = zone.children.map((child) => copyZone(child, side, taken));
  return copy;
}

// La zone devient `count` colonnes identiques ; les portes de la moitié gauche ouvrent à gauche, les autres à droite
function splitIntoColumns(zone: Zone, count: number, taken: Set<string>): Zone {
  return {
    id: zone.id,
    type: 'vertical',
    ...equalRatios(count),
    children: Array.from({ length: count }, (_, i) => copyZone(zone, i < count / 2 ? 'left' : 'right', taken)),
  };
}

// ── Correction ───────────────────────────────────────────────────────────────

// Façade qui ne tient pas dans `width` : adaptée si possible, sinon retirée (undefined)
function fixFacade(
  content: ZoneContent,
  width: number,
  height: number,
  depth: number,
  mounting: MountingStyle,
  changes: string[]
): ZoneContent | undefined {
  if (PLAIN_DOORS.includes(content) && width > DOOR_LEAF_WIDTH.max + 0.5 && width <= DOOR_LEAF_WIDTH.max * 2 + 0.5) {
    changes.push(`Porte de ${cm(width)} remplacée par une double porte.`);
    return 'door_double';
  }
  if (content === 'door_double' && width < DOOR_LEAF_WIDTH.min * 2 - 0.5 && width >= DOOR_LEAF_WIDTH.min - 0.5) {
    changes.push(`Double porte de ${cm(width)} remplacée par une porte simple.`);
    return 'door';
  }
  // Trop étroite pour deux vantaux : une porte battante tient encore
  if (
    content === 'sliding_door' &&
    width < SLIDING_DOOR_MIN_WIDTH_MM - 0.5 &&
    facadeAvailability('door', width, depth).allowed
  ) {
    changes.push(`Porte coulissante de ${cm(width)} remplacée par une porte simple.`);
    return 'door';
  }
  const availability = facadeAvailability(content, width, depth, {}, { mountingStyle: mounting, zoneHeightMm: height });
  if (availability.allowed) return content;
  changes.push(`Retiré : ${FACADE_NAMES[content] ?? 'façade'} de ${cm(width)} de large (${availability.reason?.toLowerCase()}).`);
  return undefined;
}

// Tiroir dont la référence est plus haute que son compartiment : la plus haute qui tient dans le compartiment et dans la
// profondeur du meuble est posée à la place, le tiroir reste (fixFacade a déjà retiré ceux pour lesquels aucune ne tient)
function fitDrawerModel(zone: Zone, h: number, depth: number, mounting: MountingStyle, changes: string[]): Zone {
  if (!isDrawerContent(zone.content)) return zone;
  const model = resolveZoneDrawerModel(zone);
  if (h >= model.minHeightMm - 0.5) return zone;
  const replacement = tallestDrawerModelFitting(depth, h, mounting);
  if (!replacement) return zone;
  changes.push(
    `Tiroir ${model.name} remplacé par un ${replacement.name} : compartiment de ${formatCm(h)} de haut (min ${formatCmUp(model.minHeightMm)}).`
  );
  return { ...zone, drawerModelId: replacement.key };
}

// Une colonne reçoit la porte du groupe, sauf si elle a déjà sa façade (ou une niche, qui reste ouverte)
function giveDoor(child: Zone, door: ZoneContent): Zone | null {
  if (!isLeaf(child)) return hasFacade(child.doorContent) ? null : { ...child, doorContent: door };
  if (hasFacade(child.content) || child.content === 'niche' || child.content === 'shelf' || child.isOpenSpace) return null;
  const next: Zone = { ...child, content: door };
  if (child.content === 'dressing') next.hasDressing = true;
  return next;
}

// Porte trop large sur un groupe de colonnes : chaque colonne reçoit la sienne, ajustée ensuite à sa largeur (une
// double porte trop étroite y devient porte simple). Portes simples : à gauche sur la moitié gauche, à droite après.
function spreadDoorOverColumns(zone: Zone, w: number, changes: string[]): Zone {
  const door = zone.doorContent!;
  const { doorContent: _door, ...group } = zone;
  const count = zone.children!.length;
  let given = 0;
  const children = zone.children!.map((child, i) => {
    const side = i < count / 2 ? door : LEFT_TO_RIGHT[door] ?? door;
    const withDoor = giveDoor(child, side);
    if (withDoor) given += 1;
    return withDoor ?? child;
  });
  const name = FACADE_NAMES[door] ?? 'porte';
  changes.push(
    given > 0
      ? `${name.charAt(0).toUpperCase()}${name.slice(1)} de ${cm(w)} de large remplacée par une porte par colonne.`
      : `Retiré : ${name} de ${cm(w)} de large (ses colonnes ont déjà leurs façades).`
  );
  return { ...group, children };
}

function fixZone(zone: Zone, w: number, h: number, depth: number, mounting: MountingStyle, taken: Set<string>, changes: string[]): Zone {
  // Trop large pour ce qu'elle contient : partagée en colonnes, que l'on vérifie ensuite une à une
  if (zone.type !== 'vertical') {
    const limit = widthLimit(zone);
    if (w > limit.max + 0.5) {
      const count = Math.ceil((w - 0.5) / limit.max);
      changes.push(`Partie de ${cm(w)} de large partagée en ${count} colonnes de ${cm(w / count)} (${limit.cause}).`);
      return fixZone(splitIntoColumns(zone, count, taken), w, h, depth, mounting, taken, changes);
    }
  } else if (zone.children?.length && hasFacade(zone.doorContent) && w > facadeLimit(zone.doorContent).max + 0.5) {
    return fixZone(spreadDoorOverColumns(zone, w, changes), w, h, depth, mounting, taken, changes);
  }

  let next: Zone = { ...zone };

  if (hasFacade(next.doorContent)) {
    const door = fixFacade(next.doorContent!, w, h, depth, mounting, changes);
    if (door) next.doorContent = door;
    else delete next.doorContent;
  }

  if (isLeaf(next)) {
    if (hasFacade(next.content)) next.content = fixFacade(next.content!, w, h, depth, mounting, changes) ?? 'empty';
    next = fitDrawerModel(next, h, depth, mounting, changes);
    if (hasRail(next)) {
      const rail = hangingRailAvailability(w, h, depth);
      if (!rail.allowed) {
        changes.push(`Retiré : penderie (${rail.reason?.toLowerCase()}).`);
        next.hasDressing = false;
        if (next.content === 'dressing') next.content = 'empty';
      }
    }
    return next;
  }

  // Parties trop petites : remises à égalité, ou moins nombreuses si l'égalité ne suffit pas
  const vertical = next.type === 'vertical';
  const size = vertical ? w : h;
  const min = vertical ? MIN_COMPARTMENT_WIDTH_MM : MIN_COMPARTMENT_HEIGHT_MM;
  const unit = vertical ? 'colonnes' : 'casiers';
  const [equalized, reduced, each] = vertical ? ['remises', 'ramenées', 'chacune'] : ['remis', 'ramenés', 'chacun'];
  const ratios = getChildRatios(next);
  // Place partagée entre les parties : séparateurs déduits
  const available =
    size - (vertical ? (next.children!.length - 1) * verticalGapAt(next, PANEL_THICKNESS_MM) : totalHorizontalGap(next, PANEL_THICKNESS_MM));
  const tooSmall = next.children!.some((child, i) => !(isLeaf(child) && child.isOpenSpace) && (available * ratios[i]) / 100 < min - 0.5);
  if (tooSmall) {
    const count = next.children!.length;
    if (available / count >= min - 0.5) {
      changes.push(`${count} ${unit} ${equalized} à la même taille (${cm(available / count)} ${each}).`);
      next = { ...next, ...equalRatios(count) };
    } else {
      const kept = maxPartsFor(size, min, vertical ? verticalGapAt(next, PANEL_THICKNESS_MM) : PANEL_THICKNESS_MM);
      if (kept < 2) {
        changes.push(`Division retirée : trop petite pour plusieurs ${unit}.`);
        const { children: _children, splitRatio: _ratio, splitRatios: _ratios, doorContent, ...rest } = next;
        return fixZone({ ...rest, type: 'leaf', content: doorContent ?? 'empty' }, w, h, depth, mounting, taken, changes);
      }
      changes.push(`${count} ${unit} ${reduced} à ${kept} (${cm(min)} minimum ${each}).`);
      next = { ...next, children: next.children!.slice(0, kept), ...equalRatios(kept) };
    }
  }

  const sizes = childInteriorSizes(next, w, h);
  next.children = next.children!.map((child, i) => fixZone(child, sizes[i].width, sizes[i].height, depth, mounting, taken, changes));
  return next;
}

const DIMENSION_LABELS: Record<DimensionKey, string> = { width: 'Largeur', height: 'Hauteur', depth: 'Profondeur' };

// Largeur intérieure minimale, comme getUsableWidthMm (zoneBounds.ts)
const MIN_USABLE_WIDTH_MM = 100;

export function fixConstraintIssues(root: Zone, dims: Dims): ConstraintFix {
  const changes: string[] = [];
  const fixedDims: Dims = { ...dims };
  (Object.keys(DIMENSION_LIMITS) as DimensionKey[]).forEach((key) => {
    const value = clampDimension(key, dims[key]);
    if (value !== dims[key]) {
      changes.push(`${DIMENSION_LABELS[key]} ramenée à ${cm(value)}.`);
      fixedDims[key] = value;
    }
  });
  // Les bords arrondis gardent leur largeur : la place intérieure suit la largeur corrigée
  if (dims.usableWidth !== undefined || dims.roundedWidth !== undefined) {
    const rounded = dims.roundedWidth ?? dims.width - (dims.usableWidth ?? dims.width);
    // Arrondis si larges qu'il ne reste pas la place d'un compartiment : le meuble s'élargit
    // (la case se mesure à l'intérieur : les deux planches latérales ne comptent pas)
    if (fixedDims.width - rounded - 2 * PANEL_THICKNESS_MM < MIN_COMPARTMENT_WIDTH_MM - 0.5) {
      fixedDims.width = clampDimension('width', Math.ceil(rounded + MIN_COMPARTMENT_WIDTH_MM + 2 * PANEL_THICKNESS_MM));
      changes.push(`Largeur portée à ${cm(fixedDims.width)} : les bords arrondis laissent la place d'un compartiment.`);
    }
    fixedDims.usableWidth = Math.max(MIN_USABLE_WIDTH_MM, fixedDims.width - rounded);
  }
  const innerWidth = fixedDims.usableWidth ?? fixedDims.width;

  // Une correction peut en appeler une autre (colonnes créées, puis façades adaptées) : on repasse tant qu'il reste
  // un problème et que la passe précédente a changé quelque chose
  const taken = collectIds(root, new Set());
  let next = root;
  for (let pass = 0; pass < 8 && findConstraintIssues(next, fixedDims).length > 0; pass += 1) {
    const before = changes.length;
    const interior = rootInteriorSize(innerWidth, fixedDims.height, fixedDims.hasSocle, fixedDims.hasWorktop, fixedDims.plinthMm);
    next = fixZone(next, interior.width, interior.height, fixedDims.depth, fixedDims.mountingStyle ?? 'applique', taken, changes);
    if (changes.length === before) break;
  }

  return { root: next, dims: fixedDims, changes: [...new Set(changes)], remaining: findConstraintIssues(next, fixedDims) };
}

// Phrase annoncée après « Corriger » : la première modification, et combien d'autres
export function describeConstraintFix(changes: string[]): string {
  if (changes.length === 0) return 'Meuble corrigé.';
  const [first, ...others] = changes;
  if (others.length === 0) return `Meuble corrigé : ${first}`;
  const plural = others.length > 1 ? 's' : '';
  return `Meuble corrigé : ${first} (et ${others.length} autre${plural} modification${plural})`;
}

// Fiche texte d'un meuble commandé, à copier dans l'admin pour la donner à une IA (ou à un menuisier) : tout ce que
// contient la configuration enregistrée (config_data), rédigé en clair, cotes en millimètres.

import { ZONE_CONTENT_META, type Zone, type ZoneContent } from '@/components/configurator/ZoneEditor/types';
import { displayColorName, displayMaterialName } from '@/lib/displayNames';
import { formatPrice } from '@/lib/format';
import { resolveZoneDrawerModel, type DrawerModel } from './drawerModels';
import {
  HANDLE_ORIENTATION_LABELS,
  HANDLE_SHAPE_LABELS,
  LEGACY_HANDLE_LABELS,
  defaultHandleModel,
  handleFacadeKind,
  hasSlidingDoor,
  listHandleFacades,
  parseHandleDefaults,
  resolveZoneHandle,
  shapeHasOrientation,
  type HandleDefaults,
  type HandleFacadeKind,
  type HandleModel,
  type ResolvedHandle,
} from './handles';
import { describeRemovedPanels } from './removedPanels';
import { SLIDING_DOOR, slidingPanels } from './slidingDoor';
import { PANEL_THICKNESS_M, PLINTH_HEIGHT_M, WORKTOP_THICKNESS_M, getUsableWidthMm, getZoneInteriorSizeMm, isCaissonSplit } from './zoneBounds';
import { parseWorktopJoint } from './worktop';
import { parsePlinthHeight, plinthHeightMm } from './plinth';
import { LED_COLOR_LABELS, LED_SIZE_MM, parseLedColor } from './zoneLight';
import {
  computeZoneStats,
  drawerPairs,
  getChildRatios,
  getZoneFacade,
  isDoorContent,
  isDrawerContent,
  isMovableDivider,
  isPushContent,
  isSlidingDoor,
  listLeafZones,
} from './zoneStats';

export interface FurnitureSpecInput {
  // config_data de la ligne de commande : objet, ou texte JSON (parfois encodé deux fois)
  configData: unknown;
  name?: string | null;
  orderNumber?: string | null;
  configurationId?: number | null;
  quantity?: number | null;
  unitPrice?: number | string | null;
  // Code de fabrication (texte de génération)
  prompt?: string | null;
  // Modèles de poignées connus (actifs d'abord, comme le configurateur : le premier sert quand le meuble n'en a pas choisi)
  handleModels?: HandleModel[];
  // Noms des teintes par identifiant (échantillons de l'admin)
  colorNames?: ReadonlyMap<number, string>;
  // Matière de chaque teinte (échantillons de l'admin) : un meuble peut mélanger les matières, une partie est
  // fabriquée dans la matière de sa couleur
  colorMaterials?: ReadonlyMap<number, string>;
}

type Json = Record<string, unknown>;

const THICKNESS_MM = Math.round(PANEL_THICKNESS_M * 1000);
const PLINTH_MM = Math.round(PLINTH_HEIGHT_M * 1000);
const WORKTOP_MM = Math.round(WORKTOP_THICKNESS_M * 1000);

// Le caisson bois a la hauteur choisie par le client (styling.socleHeight, 100 mm sans choix) ; les pieds métal, toujours 100 mm
function socleLabel(socle: string, woodHeight: unknown): string {
  if (socle === 'none') return 'aucun, le meuble est posé au sol';
  if (socle === 'wood') return `caisson bois (plinthe) de ${parsePlinthHeight(woodHeight)} mm de haut`;
  if (socle === 'metal') return `pieds métal de ${PLINTH_MM} mm de haut`;
  return socle;
}

// Pièces qui peuvent avoir leur propre couleur (et donc leur matière). Les cloisons verticales suivent la structure,
// les séparations horizontales les étagères : comme la scène 3D, le modèle généré et le prix.
const COMPONENT_LABELS: Array<[string, string, string]> = [
  ['structure', 'Structure (côtés, dessus, dessous, cloisons verticales)', 'structure et cloisons verticales'],
  ['doors', 'Portes', 'portes'],
  ['drawers', 'Façades de tiroirs', 'façades de tiroirs'],
  ['shelves', 'Étagères (séparations horizontales)', 'étagères'],
  ['back', 'Fond', 'fond'],
  ['base', 'Socle', 'socle'],
  ['worktop', 'Plateau', 'plateau'],
];

// Sens du bois, les mêmes règles que la vue 3D (scene/panelGeometry.tsx) et le générateur de plans (python/lib/geometry_model.py)
const GRAIN_LINES = [
  'SENS DU BOIS',
  "- Structure (côtés, dessus, dessous, séparations, étagères, fond, socle, plateau) : fibres dans la plus grande dimension de chaque panneau ; un panneau carré a ses fibres à la verticale",
  '- Portes (battantes et coulissantes) : fibres à la verticale, quelles que soient les proportions de la porte',
  "- Façades de tiroir : fibres à l'horizontale, quelles que soient les proportions de la façade",
];

function parseObject(value: unknown): Json | null {
  let current = value;
  // Deux passes : certaines lignes de commande gardent un JSON encodé dans un texte JSON
  for (let i = 0; i < 2 && typeof current === 'string'; i++) {
    try {
      current = JSON.parse(current);
    } catch {
      return null;
    }
  }
  return current && typeof current === 'object' && !Array.isArray(current) ? (current as Json) : null;
}

function obj(value: unknown): Json {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : {};
}

function num(value: unknown): number | null {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

function mm(value: number): string {
  return `${Math.round(value)} mm`;
}

function percent(value: number): string {
  return `${String(Math.round(value * 10) / 10).replace('.', ',')} %`;
}

// « 68,5 » : décimale à la française
function decimal(value: number): string {
  return String(value).replace('.', ',');
}

// Porte du meuble entier (features.doorType, anciens modèles) : seulement quand aucun compartiment n'a sa propre
// porte, comme la scène 3D et le texte de génération (hasZoneSpecificDoors du configurateur)
const ZONE_DOORS: ZoneContent[] = ['door', 'door_right', 'door_double', 'sliding_door'];

function hasZoneSpecificDoors(zone: Zone | null): boolean {
  if (!zone) return false;
  if (zone.type === 'leaf' && zone.content && ZONE_DOORS.includes(zone.content)) return true;
  return (zone.children ?? []).some(hasZoneSpecificDoors);
}

function globalDoorText(features: Json, root: Zone | null): string | null {
  if (hasZoneSpecificDoors(root)) return null;
  if (features.doorType === 'double') return 'double porte (deux vantaux) sur toute la façade du meuble';
  if (features.doorType === 'single') {
    return `porte simple sur toute la façade du meuble, ouverture à ${features.doorSide === 'right' ? 'droite' : 'gauche'}`;
  }
  return null;
}

// Porte coulissante : nombre et largeur des vantaux, d'après la largeur de l'ouverture (mêmes règles que la scène 3D)
function slidingDoorText(openingWidthMm: number): string {
  const panels = slidingPanels(openingWidthMm);
  return (
    `${panels.length} vantaux de ${mm(panels[0].widthMm)} (${SLIDING_DOOR.panelThicknessMm} mm d'épaisseur, ` +
    `chevauchement ${SLIDING_DOOR.overlapMm} mm) sur rail noir à deux voies encastré dans le dessus et le dessous, ` +
    `porte toujours posée à l'intérieur du meuble ; elle prend ${SLIDING_DOOR.depthMm} mm de profondeur à l'avant`
  );
}

function drawerModelText(model: DrawerModel): string {
  return (
    `${model.name} (parois de ${decimal(model.sideHeightMm)} mm de haut, glissières de ` +
    `${model.availableDepthsMm.join(', ')} mm)`
  );
}

// Texte brut à coller ailleurs : espaces ordinaires plutôt que les espaces insécables d'Intl (« 1 060 € »)
function price(value: number): string {
  return formatPrice(value).replace(/[  ]/g, ' ');
}

function isZone(value: unknown): value is Zone {
  const zone = obj(value);
  return typeof zone.id === 'string' && (zone.type === 'leaf' || zone.type === 'horizontal' || zone.type === 'vertical');
}

function contentLabel(content: ZoneContent | undefined): string {
  if (!content || content === 'empty') return 'Vide (espace libre)';
  return ZONE_CONTENT_META[content]?.label ?? content;
}

// « Chêne naturel (#D8C7A1) » : nom de la teinte si on le connaît, toujours son code couleur
function colorText(colorId: unknown, hex: unknown, colorNames: ReadonlyMap<number, string> | undefined, fallbackName?: string | null): string {
  const id = num(colorId);
  const name = (id !== null ? colorNames?.get(id) : undefined) ?? (fallbackName ? displayColorName(fallbackName) : null);
  const code = text(hex);
  if (name && code) return `${name} (${code})`;
  return name ?? code ?? 'non précisée';
}

const materialKey = (name: string) => name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// Couleur d'une partie, avec sa matière quand elle n'est pas celle du meuble
interface MaterialContext {
  colorNames?: ReadonlyMap<number, string>;
  colorMaterials?: ReadonlyMap<number, string>;
  mainMaterial: string | null;
}

function partColorText(colorId: unknown, hex: unknown, ctx: MaterialContext): string {
  const id = num(colorId);
  const material = id !== null ? ctx.colorMaterials?.get(id) : undefined;
  const color = colorText(colorId, hex, ctx.colorNames);
  if (!material || (ctx.mainMaterial && materialKey(material) === materialKey(ctx.mainMaterial))) return color;
  return `${color}, en ${displayMaterialName(material)}`;
}

// Façades (portes, tiroirs) qui prennent la couleur de leur pièce, faute de couleur propre
function facadesWithoutOwnColor(root: Zone | null, globalDoor: boolean): { doors: number; drawers: number } {
  const counts = { doors: 0, drawers: 0 };
  const visit = (zone: Zone) => {
    const own = !!(zone.zoneColor?.hex || zone.zoneColor?.colorId);
    const facades = zone.type === 'leaf' ? [zone.content, zone.doorContent] : [zone.doorContent];
    if (!own && facades.some((facade) => isDoorContent(facade))) counts.doors += 1;
    if (!own && zone.type === 'leaf' && isDrawerContent(zone.content)) counts.drawers += 1;
    zone.children?.forEach(visit);
  };
  if (root) visit(root);
  if (globalDoor) counts.doors += 1;
  return counts;
}

interface MaterialUse {
  name: string;
  // Faux pour les pièces dont la teinte n'a pas de matière connue (« matière non précisée »)
  known: boolean;
  // Pièces fabriquées dans cette matière : « structure et cloisons verticales », « compartiment 3 (porte gauche) »…
  places: string[];
}

// Matières du meuble, la principale d'abord, avec les pièces faites dans chacune (« Plaqué bois : structure et cloisons
// verticales, fond ; MDF : façades de tiroirs, compartiment 3 (porte gauche) »). Vide quand on ne connaît pas la
// matière des teintes : seule la matière principale est alors connue.
function materialBreakdown(config: Json, root: Zone | null, colors: MaterialContext, socle: string): MaterialUse[] {
  if (!colors.colorMaterials) return [];
  const byMaterial = new Map<string, MaterialUse>();
  const add = (material: string | null | undefined, place: string) => {
    const key = material ? materialKey(material) : '';
    const entry = byMaterial.get(key) ?? { name: material ? displayMaterialName(material) : 'matière non précisée', known: !!material, places: [] };
    entry.places.push(place);
    byMaterial.set(key, entry);
  };
  const ownMaterial = (part: Json) => {
    const id = num(part.colorId);
    return (id !== null ? colors.colorMaterials?.get(id) : undefined) ?? null;
  };

  const doorType = text(obj(config.features).doorType);
  const plain = facadesWithoutOwnColor(root, !!doorType && doorType !== 'none');
  const components = obj(config.componentColors);
  for (const [key, , place] of COMPONENT_LABELS) {
    if ((key === 'doors' && plain.doors === 0) || (key === 'drawers' && plain.drawers === 0) || (key === 'base' && socle !== 'wood')) continue;
    if (key === 'worktop' && obj(config.features).worktop !== true) continue;
    const part = obj(components[key]);
    // Le plateau garde sa propre couleur même quand le reste du meuble est d'une seule couleur
    const own = (config.useMultiColor === true || key === 'worktop') && (text(part.hex) || num(part.colorId) !== null);
    add(own ? ownMaterial(part) : colors.mainMaterial, place);
  }

  if (root) {
    const leafNumbers = new Map(listLeafZones(root).map((leaf, index) => [leaf.id, index + 1]));
    const visit = (zone: Zone) => {
      if (zone.zoneColor?.hex || zone.zoneColor?.colorId) {
        const numbers = listLeafZones(zone).map((leaf) => leafNumbers.get(leaf.id)).filter((n): n is number => n !== undefined);
        const where = numbers.length === 1 ? `compartiment ${numbers[0]}` : `compartiments ${numbers[0]} à ${numbers[numbers.length - 1]}`;
        const what = contentLabel(zone.type === 'leaf' ? zone.content : zone.doorContent).toLowerCase();
        add(ownMaterial(obj(zone.zoneColor)), `${where} (${what}, couleur propre)`);
      }
      zone.children?.forEach(visit);
    };
    visit(root);
  }

  const mainKey = colors.mainMaterial ? materialKey(colors.mainMaterial) : null;
  return Array.from(byMaterial.entries())
    .sort(([a], [b]) => Number(b === mainKey) - Number(a === mainKey))
    .map(([, use]) => use);
}

// « Matière » quand le meuble n'en a qu'une ; sinon la liste de toutes ses matières. Puis les pièces faites dans
// chacune, dès qu'il y a plus d'une matière ou des pièces de matière inconnue.
function materialLines(main: string | null, uses: MaterialUse[]): string[] {
  const known = uses.filter((use) => use.known);
  const lines: string[] = [];
  if (known.length < 2) {
    const only = known[0]?.name ?? (main ? displayMaterialName(main) : null);
    lines.push(`- Matière : ${only ?? 'non précisée'}`);
  } else {
    const mainName = main ? displayMaterialName(main) : null;
    const names = known.map(({ name }) => (name === mainName ? `${name} (matière principale)` : name));
    lines.push(`- Matières (${known.length} dans ce meuble) : ${names.join(', ')}`);
  }
  if (uses.length > 1) {
    lines.push('- Répartition des matières :', ...uses.map(({ name, places }) => `  - ${name} : ${places.join(', ')}`));
  }
  return lines;
}

function modelText(model: HandleModel): string {
  const details = [
    HANDLE_SHAPE_LABELS[model.shape] ?? model.shape,
    model.length_mm ? `longueur ${model.length_mm} mm` : null,
    model.center_distance_mm ? `entraxe des vis ${model.center_distance_mm} mm` : null,
    model.width_mm ? `largeur ${model.width_mm} mm` : null,
    model.projection_mm ? `saillie ${model.projection_mm} mm` : null,
    text(model.finish_hex) ? `finition ${model.finish_hex}` : null,
  ].filter(Boolean);
  return `${model.name} (${details.join(', ')})`;
}

function resolvedHandleText(resolved: ResolvedHandle, zone: Zone): string {
  if (resolved.hidden) {
    return "système push lâche (aucune poignée, la façade s'ouvre d'une pression)";
  }
  if (resolved.legacyType) {
    return `${LEGACY_HANDLE_LABELS[resolved.legacyType]} (ancien type de poignée, sans modèle)`;
  }
  if (!resolved.model) {
    return hasSlidingDoor(zone) ? 'aucune, les vantaux se tirent par leur tranche' : 'poignée standard (aucun modèle enregistré)';
  }
  const orientation = shapeHasOrientation(resolved.model.shape)
    ? `, posée ${HANDLE_ORIENTATION_LABELS[resolved.orientation].toLowerCase()}`
    : '';
  return `${modelText(resolved.model)}${orientation}`;
}

interface TreeContext {
  root: Zone;
  usableWidth: number;
  height: number;
  hasSocle: boolean;
  plinthMm: number;
  hasWorktop: boolean;
  leafNumbers: Map<string, number>;
  models: HandleModel[];
  defaults: HandleDefaults;
  colors: MaterialContext;
}

// Façade portée par la zone (porte, tiroir), sa poignée si elle a son propre choix, et sa couleur propre
function facadeNotes(zone: Zone, ctx: TreeContext): string[] {
  const notes: string[] = [];
  const kind: HandleFacadeKind | null = handleFacadeKind(zone);
  const facade = zone.type === 'leaf' ? (zone.content && zone.content !== 'empty' ? zone.content : undefined) : zone.doorContent;

  if (kind) {
    const resolved = resolveZoneHandle(zone, kind, ctx.models, ctx.defaults);
    if (resolved.customized || hasSlidingDoor(zone)) notes.push(`poignée propre : ${resolvedHandleText(resolved, zone)}`);
  } else if (isPushContent(facade) || isPushContent(zone.doorContent)) {
    notes.push('sans poignée, ouverture par pression (push-to-open)');
  }
  if (zone.zoneColor?.hex || zone.zoneColor?.colorId) {
    notes.push(`couleur propre : ${partColorText(zone.zoneColor.colorId, zone.zoneColor.hex, ctx.colors)}`);
  }
  return notes;
}

function describeZone(zone: Zone, ctx: TreeContext, label: string, depth: number, lines: string[]) {
  const indent = '  '.repeat(depth);
  const size = getZoneInteriorSizeMm(ctx.root, zone.id, ctx.usableWidth, ctx.height, ctx.hasSocle, ctx.hasWorktop, ctx.plinthMm);
  const sizeText = size ? `${mm(size.width)} de large × ${mm(size.height)} de haut (intérieur)` : null;
  const children = zone.children ?? [];

  if (zone.type === 'leaf' || children.length === 0) {
    const number = ctx.leafNumbers.get(zone.id);
    const parts = [contentLabel(zone.content)];
    if (sizeText) parts.push(sizeText);
    if (zone.type === 'leaf' && zone.doorContent && zone.doorContent !== 'empty') parts.push(`porte posée devant : ${contentLabel(zone.doorContent)}`);
    if (size && (isSlidingDoor(zone.content) || isSlidingDoor(zone.doorContent))) parts.push(slidingDoorText(size.width));
    if (isDrawerContent(zone.content)) parts.push(`caisson de tiroir ${resolveZoneDrawerModel(zone).name}`);
    if (zone.hasDressing && zone.content !== 'dressing') parts.push('tringle de penderie');
    if (zone.hasLight) parts.push(`éclairage LED (spot plat ${LED_SIZE_MM.width} × ${LED_SIZE_MM.depth} mm, ${LED_SIZE_MM.height} mm d'épaisseur, boîtier ${LED_COLOR_LABELS[parseLedColor(zone.lightColor)].toLowerCase()})`);
    if (zone.hasCableHole) parts.push('passe-câble');
    if (zone.isOpenSpace) parts.push('espace ouvert : ni fond ni dessus, le mur reste visible');
    else if (zone.noBack) parts.push('sans fond');
    const offset = num(zone.nicheOffset);
    if (zone.content === 'niche' && offset) {
      parts.push(`niche ${offset < 0 ? 'en retrait' : 'en saillie'} de ${Math.abs(Math.round(offset))} mm par rapport aux façades`);
    }
    parts.push(...facadeNotes(zone, ctx));
    lines.push(`${indent}- ${label}${number ? ` · compartiment ${number}` : ''} : ${parts.join(' ; ')}`);
    return;
  }

  const rows = zone.type === 'horizontal';
  const ratios = getChildRatios(zone);
  const parts = [
    `${children.length} ${rows ? 'niveaux superposés, de haut en bas' : 'colonnes côte à côte, de gauche à droite'}`,
    `proportions ${ratios.map(percent).join(' / ')}`,
  ];
  if (sizeText) parts.unshift(sizeText);
  const touching = rows ? drawerPairs(zone).flatMap((pair, index) => (pair ? [`${index + 1}-${index + 2}`] : [])) : [];
  if (touching.length > 0) {
    parts.push(
      zone.keepDividers
        ? `planche de ${THICKNESS_MM} mm gardée entre les tiroirs voisins (choix du client)`
        : `pas de planche entre les tiroirs voisins (niveaux ${touching.join(', ')}) : chaque tiroir coulisse sur ses glissières`
    );
  }
  // Tablette mobile : l'étagère sous un niveau a ses plaques latérales percées de petits trous, pour en changer la hauteur
  const mobileShelves = rows ? children.flatMap((_, index) => (isMovableDivider(zone, index) ? [index + 1] : [])) : [];
  if (mobileShelves.length > 0) {
    parts.push(
      `${mobileShelves.length > 1 ? 'tablettes mobiles' : 'tablette mobile'} : étagère sous ${mobileShelves.length > 1 ? 'les niveaux' : 'le niveau'} ${mobileShelves.join(', ')}, plaques latérales percées de petits trous au-dessus et en dessous (à 5 mm de ses faces) pour en changer la hauteur`
    );
  }
  if (zone.doorContent && zone.doorContent !== 'empty') parts.push(`façade sur tout ce groupe : ${contentLabel(zone.doorContent)}`);
  if (size && isSlidingDoor(zone.doorContent)) parts.push(slidingDoorText(size.width));
  parts.push(...facadeNotes(zone, ctx));
  lines.push(`${indent}- ${label} : ${parts.join(' ; ')}`);

  children.forEach((child, index) => {
    describeZone(child, ctx, `${rows ? 'Niveau' : 'Colonne'} ${index + 1}`, depth + 1, lines);
  });
}

function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count} ${count > 1 ? pluralForm : singular}`;
}

// Caissons de tiroirs : chaque référence posée, ses compartiments
function drawerModelLines(root: Zone, leafNumbers: ReadonlyMap<string, number>): string[] {
  const byModel = new Map<string, { model: DrawerModel; numbers: number[] }>();
  for (const leaf of listLeafZones(root)) {
    if (!isDrawerContent(leaf.content)) continue;
    const model = resolveZoneDrawerModel(leaf);
    const entry = byModel.get(model.key) ?? { model, numbers: [] };
    const number = leafNumbers.get(leaf.id);
    if (number) entry.numbers.push(number);
    byModel.set(model.key, entry);
  }
  if (byModel.size === 0) return [];
  return [
    '',
    'CAISSONS DE TIROIRS',
    ...Array.from(byModel.values(), ({ model, numbers }) => `- ${drawerModelText(model)} : ${numbers.length > 1 ? 'compartiments' : 'compartiment'} ${numbers.join(', ')}`),
    "- Longueur de glissière : la plus grande longueur de la référence qui tient dans la profondeur intérieure du meuble, fond déduit",
  ];
}

export function buildFurnitureSpec(input: FurnitureSpecInput): string {
  const config = parseObject(input.configData);
  const lines: string[] = [];
  const title = text(input.name) ?? text(config?.name) ?? 'Meuble sur mesure';

  lines.push(`FICHE TECHNIQUE — ${title}`);
  lines.push(
    "Meuble sur mesure commandé chez ArchiMeuble, conçu dans son configurateur en ligne. Toutes les cotes sont en millimètres ; " +
      `les panneaux font ${THICKNESS_MM} mm d'épaisseur.`
  );
  const reference = [
    text(input.orderNumber) ? `Commande ${input.orderNumber}` : null,
    input.configurationId ? `configuration n° ${input.configurationId}` : null,
    num(input.quantity) ? `quantité ${num(input.quantity)}` : null,
    num(input.unitPrice) !== null ? `prix unitaire ${price(num(input.unitPrice)!)}` : null,
  ].filter(Boolean);
  if (reference.length > 0) lines.push(reference.join(' · '));

  if (!config) {
    lines.push('', "Configuration détaillée indisponible pour ce meuble : seul le code de fabrication ci-dessous est connu.");
    if (text(input.prompt)) lines.push('', 'CODE DE FABRICATION', input.prompt!.trim());
    return lines.join('\n');
  }

  const dimensions = obj(config.dimensions);
  const styling = obj(config.styling);
  const features = obj(config.features);
  const width = num(dimensions.width);
  const depth = num(dimensions.depth);
  const height = num(dimensions.height);
  const socle = text(styling.socle) ?? 'none';
  const hasSocle = socle !== 'none';
  const hasWorktop = features.worktop === true;
  const leftRounded = features.roundedLeft === true;
  const rightRounded = features.roundedRight === true;
  const included = [hasSocle && 'socle', hasWorktop && 'plateau'].filter(Boolean).join(' et ');
  const root = isZone(config.advancedZones) ? config.advancedZones : null;
  const leafNumbers = new Map(root ? listLeafZones(root).map((leaf, index) => [leaf.id, index + 1] as const) : []);

  // Dimensions et structure
  lines.push('', 'DIMENSIONS EXTÉRIEURES');
  lines.push(`- Largeur : ${width !== null ? mm(width) : 'non précisée'}`);
  lines.push(`- Profondeur : ${depth !== null ? mm(depth) : 'non précisée'}`);
  lines.push(`- Hauteur totale : ${height !== null ? mm(height) : 'non précisée'}${included ? `, ${included} compris` : ''}`);
  lines.push(`- Socle : ${socleLabel(socle, styling.socleHeight)}`);
  if (hasWorktop) {
    // Une seule pièce sur tout le dessus : avec des bords arrondis, ses angles avant sont découpés comme eux
    lines.push(
      leftRounded || rightRounded
        ? `- Plateau : planche de ${WORKTOP_MM} mm d'une seule pièce, posée sur le caisson et les bords arrondis, sur toute la largeur et la profondeur du meuble ; ses angles avant arrondis suivent la courbe des bords arrondis`
        : `- Plateau : planche de ${WORKTOP_MM} mm d'une seule pièce, posée sur le dessus du caisson, sur toute sa largeur et sa profondeur`
    );
    // La jonction avec les portes ne se choisit qu'en applique ; en encastré, le plateau est au nu du caisson
    if (features.mountingStyle !== 'encastre') {
      lines.push(
        parseWorktopJoint(features.worktopJoint) === 'tall-doors'
          ? "- Jonction du plateau : au nu du caisson, les portes et tiroirs du haut montent jusqu'au dessus du plateau pour en couvrir le côté"
          : "- Jonction du plateau : il avance jusqu'à la face avant des portes et des tiroirs du haut, qu'il recouvre par le haut"
      );
    }
  }
  lines.push(
    `- Montage des façades : ${features.mountingStyle === 'encastre' ? 'encastré (les façades affleurent dans le cadre)' : 'en applique (les façades recouvrent le cadre)'}`
  );
  if (leftRounded || rightRounded) {
    const edge = (side: string, w: unknown, d: unknown) => `${side} ${num(w) ?? '?'} mm de large × ${num(d) ?? '?'} mm de profondeur`;
    const edges = [
      leftRounded ? edge('gauche', features.roundedLeftWidth, features.roundedLeftDepth) : null,
      rightRounded ? edge('droit', features.roundedRightWidth, features.roundedRightDepth) : null,
    ].filter(Boolean);
    lines.push(`- Bords avant arrondis : ${edges.join(' ; ')} (compris dans la largeur${hasWorktop ? ', sous le plateau' : ''})`);
  }
  const globalDoor = globalDoorText(features, root);
  if (globalDoor) lines.push(`- Porte du meuble entier : ${globalDoor}`);
  if (root && isCaissonSplit(root) && (root.children?.length ?? 0) > 1) {
    lines.push(
      `- Construction : ${root.children!.length} caissons indépendants côte à côte (les colonnes du meuble entier), ` +
        `deux planches accolées (${2 * THICKNESS_MM} mm) entre deux caissons`
    );
  } else if (root) {
    lines.push('- Construction : un seul caisson');
  }
  const removed = describeRemovedPanels(config.deletedPanelIds, { root, leafNumbers });
  if (removed.length > 0) {
    lines.push('- Panneaux retirés par le client (à ne pas fabriquer) :', ...removed.map((panel) => `  - ${panel}`));
  }

  // Matière et couleurs
  // Matière du meuble : celle de sa couleur principale (échantillons de l'admin), sinon celle enregistrée
  const mainColorId = num(styling.colorId ?? styling.selectedColorId);
  const material =
    (mainColorId !== null ? input.colorMaterials?.get(mainColorId) : undefined) ??
    text(styling.materialLabel) ??
    text(styling.materialKey) ??
    text(styling.finish);
  const colors: MaterialContext = { colorNames: input.colorNames, colorMaterials: input.colorMaterials, mainMaterial: material };
  lines.push('', 'MATIÈRE ET COULEURS');
  const materialUses = materialBreakdown(config, root, colors, socle);
  lines.push(...materialLines(material, materialUses));
  lines.push(`- Couleur principale : ${colorText(styling.colorId ?? styling.selectedColorId, styling.color, input.colorNames, text(styling.colorLabel))}`);
  if (config.useMultiColor === true) {
    const components = obj(config.componentColors);
    for (const [key, label] of COMPONENT_LABELS) {
      if (key === 'worktop') continue;
      const part = obj(components[key]);
      const own = text(part.hex) || num(part.colorId) !== null;
      lines.push(`- ${label} : ${own ? partColorText(part.colorId, part.hex, colors) : 'couleur principale'}`);
    }
  }
  if (hasWorktop) {
    const part = obj(obj(config.componentColors).worktop);
    const own = text(part.hex) || num(part.colorId) !== null;
    lines.push(`- Couleur du plateau : ${own ? partColorText(part.colorId, part.hex, colors) : 'celle de la structure'}`);
  }

  lines.push('', ...GRAIN_LINES);

  // Découpage intérieur
  const models = input.handleModels ?? [];
  const defaults = parseHandleDefaults(config.handles);

  if (root) {
    const stats = computeZoneStats(root);
    const equipment = [
      stats.doors > 0 && plural(stats.doors, 'porte'),
      stats.drawers > 0 && plural(stats.drawers, 'tiroir'),
      stats.niches > 0 && plural(stats.niches, 'niche'),
      stats.dressings > 0 && plural(stats.dressings, 'penderie'),
      stats.lights > 0 && `${stats.lights} éclairage${stats.lights > 1 ? 's' : ''} LED`,
      stats.cableHoles > 0 && plural(stats.cableHoles, 'passe-câble'),
      stats.movableShelves > 0 && plural(stats.movableShelves, 'tablette mobile'),
    ].filter(Boolean);
    lines.push('', 'ÉQUIPEMENTS');
    lines.push(`- ${plural(stats.compartments, 'compartiment')}${equipment.length > 0 ? ` : ${equipment.join(', ')}` : ', sans équipement'}`);

    // Poignées : le choix du meuble, puis celui de chaque façade qui en a un autre (dans le découpage)
    const facades = listHandleFacades(root);
    lines.push('', 'POIGNÉES');
    if (facades.length === 0) {
      lines.push('- Aucune poignée (pas de porte ni de tiroir à poignée)');
    } else {
      const furnitureModel = defaultHandleModel(models, defaults);
      if (defaults.noHandles) {
        lines.push('- Modèle pour tout le meuble : système push lâche (aucune poignée, sauf façade avec son propre choix et porte coulissante, qui garde sa poignée encastrée)');
      } else {
        lines.push(`- Modèle pour tout le meuble : ${furnitureModel ? modelText(furnitureModel) : 'poignée standard (aucun modèle enregistré)'}`);
        if (!furnitureModel || shapeHasOrientation(furnitureModel.shape)) {
          lines.push(
            `- Sens de pose : ${HANDLE_ORIENTATION_LABELS[defaults.doorOrientation].toLowerCase()} sur les portes, ${HANDLE_ORIENTATION_LABELS[defaults.drawerOrientation].toLowerCase()} sur les tiroirs`
          );
        }
      }
      // Une double porte compte ses deux vantaux, comme le résumé des équipements
      const doorCount = facades
        .filter((facade) => facade.kind === 'door')
        .reduce((count, { zone }) => count + ((getZoneFacade(zone) ?? zone.doorContent) === 'door_double' ? 2 : 1), 0);
      const drawerCount = facades.filter((facade) => facade.kind === 'drawer').length;
      lines.push(`- Façades à poignée : ${[doorCount && plural(doorCount, 'porte'), drawerCount && plural(drawerCount, 'tiroir')].filter(Boolean).join(', ')}`);
      if (facades.some(({ zone, kind }) => resolveZoneHandle(zone, kind, models, defaults).customized)) {
        lines.push('- Certaines façades ont leur propre poignée : voir « poignée propre » dans le découpage');
      }
    }

    lines.push(...drawerModelLines(root, leafNumbers));

    const usableWidth = getUsableWidthMm(
      width ?? 0,
      leftRounded ? num(features.roundedLeftWidth) ?? 0 : 0,
      rightRounded ? num(features.roundedRightWidth) ?? 0 : 0
    );
    lines.push('', 'DÉCOUPAGE INTÉRIEUR');
    lines.push(
      "Arbre des divisions : chaque groupe se partage en niveaux (de haut en bas) ou en colonnes (de gauche à droite) selon les " +
        `proportions indiquées, séparations de ${THICKNESS_MM} mm déduites (${2 * THICKNESS_MM} mm, deux planches, entre deux caissons ; aucune entre deux tiroirs voisins, sauf mention contraire). Les compartiments sont numérotés comme sur le plan.`
    );
    describeZone(
      root,
      { root, usableWidth, height: height ?? 0, hasSocle, plinthMm: plinthHeightMm(socle, styling.socleHeight), hasWorktop, leafNumbers, models, defaults, colors },
      'Meuble entier',
      0,
      lines
    );
  }

  lines.push('', 'OPTIONS');
  lines.push(`- Pose et montage chez le client : ${features.installation === true ? 'compris (posé par un artisan)' : 'non compris (en kit, livraison seule)'}`);

  if (text(input.prompt)) {
    lines.push('', 'CODE DE FABRICATION (format interne ArchiMeuble, lu par le générateur de plans)', input.prompt!.trim());
  }

  return lines.join('\n');
}

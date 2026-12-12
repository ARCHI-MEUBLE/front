// Lecture du texte de génération (« M1(2000,550,2000)bFS2V[39,22,39](H[320,568,112](HI[106,106,108](T,T,T),D,),…) »)
// en arbre de zones, et contrôle d'un texte saisi à la main pour un modèle du catalogue.
//
// Les nombres entre crochets sont des poids relatifs, pas des pourcentages : le générateur Python les divise par leur
// somme (prop / np.sum(prop) dans geometry_model.py), et le configurateur les écrit lui-même sur 1000 quand il
// regroupe des tiroirs (voir mixedRowRuns). [320,568,112] vaut donc 32 %, 56,8 % et 11,2 % ; lus comme des
// pourcentages, ils donnaient une penderie de 10 m dans un meuble de 2 m.

import type { Zone, ZoneContent } from '@/components/configurator/ZoneEditor/types';
import { findConstraintIssues, type LimitOptions } from './constraints';
import { promptWoodPlinth } from './plinth';
import { leafHandleFromPrompt, matchGroupDoor } from './promptHandles';
import { getUsableWidthMm, ROUNDED_EDGE_DEFAULT_WIDTH_MM } from './zoneBounds';
import { getChildRatios, isDrawerContent } from './zoneStats';

// Poids relatifs ramenés en pourcentages (somme 100). undefined, donc parts égales, quand leur nombre ne correspond
// pas aux compartiments ou qu'un poids n'est pas un nombre supérieur à 0.
export function weightsToPercentages(weights: number[] | undefined, count: number): number[] | undefined {
  if (!weights || count < 2 || weights.length !== count) return undefined;
  if (!weights.every((weight) => Number.isFinite(weight) && weight > 0)) return undefined;
  const sum = weights.reduce((total, weight) => total + weight, 0);
  return weights.map((weight) => (weight / sum) * 100);
}

// Division : H (étagères) ou V (colonnes), « I » sans planches, « L » en longueurs, puis les poids entre crochets ou le
// nombre de parts, puis les compartiments entre parenthèses
const DIVISION = /^([HV])(I?)(L?)(?:\[([^\]]*)\]|(\d+))?\((.*)\)$/;

// Enfants d'une division : les virgules dans les sous-divisions et entre crochets ne séparent pas des enfants
function splitTopLevel(inner: string): string[] {
  const parts: string[] = [];
  let current = '';
  let depth = 0;
  for (const char of inner) {
    if (char === '(' || char === '[') depth++;
    if (char === ')' || char === ']') depth--;
    if (char === ',' && depth === 0) {
      parts.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  parts.push(current);
  return parts;
}

function readWeights(code: string, raw: string | undefined, count: number, issues?: string[]): number[] | undefined {
  if (raw === undefined) return undefined;
  const weights = raw.split(',').map((weight) => (weight.trim() === '' ? NaN : Number(weight)));
  if (weights.length !== count) {
    issues?.push(`« ${code} » : ${weights.length} proportions pour ${count} compartiments.`);
  } else if (!weights.every((weight) => Number.isInteger(weight) && weight > 0)) {
    // Le générateur lit chaque poids avec int() : une décimale le fait échouer, un zéro donne une case vide
    issues?.push(`« ${code} » : les proportions doivent être des nombres entiers supérieurs à 0.`);
  }
  return weightsToPercentages(weights, count);
}

function ratioFields(shares: number[] | undefined): Pick<Zone, 'splitRatio' | 'splitRatios'> {
  if (!shares) return {};
  return shares.length === 2 ? { splitRatio: shares[0] } : { splitRatios: shares };
}

// Porte d'une case, en tête de son code (« Pc », « Pg1 », « P21 »). Les codes longs passent avant « P », comme
// matchGroupDoor : « P2 » est une double porte, jamais une porte « P » à poignée horizontale.
const LEAF_DOOR = /^(P2|Pc|Pm|Po|Pd|Pg|P)\d?/;

const LEAF_DOOR_CONTENT: Record<string, ZoneContent> = {
  P2: 'door_double',
  Pc: 'sliding_door',
  Pm: 'mirror_door',
  Po: 'push_door',
  Pd: 'door_right',
  Pg: 'door',
  P: 'door',
};

// Case : sa porte (en tête), puis ce qu'il y a derrière, comme l'écrit le configurateur (buildPromptFromZoneTree,
// zoneFacadeCodes) : tiroir (T, To), niche (n, n(-20)), tringle de penderie (D), passe-câble (c). « PcD » est une
// porte coulissante devant une tringle (la porte ne se perd plus derrière la penderie), « PgT » une porte devant un
// tiroir. « p » (ancien panneau perforé) et « v » (étagère en verre) n'ont pas d'équivalent : ignorés.
function parseLeaf(code: string, id: string): Zone {
  const door = LEAF_DOOR.exec(code);
  const doorContent = door ? LEAF_DOOR_CONTENT[door[1]] : undefined;
  const rest = door ? code.slice(door[0].length) : code;
  const niche = /n(?:\((-?\d+)\))?/.exec(rest);
  const inner: ZoneContent | undefined = rest.includes('To') ? 'push_drawer' : rest.includes('T') ? 'drawer' : niche ? 'niche' : undefined;
  const rail = rest.includes('D');

  // Chiffre de poignée : un sens de pose (le modèle reste celui du meuble), ou l'ancien bouton / encastrée
  const zone: Zone = { id, type: 'leaf', content: 'empty', ...leafHandleFromPrompt(code) };
  if (inner) {
    zone.content = inner;
    if (doorContent) zone.doorContent = doorContent;
    if (rail) zone.hasDressing = true;
  } else if (doorContent) {
    zone.content = doorContent;
    if (rail) zone.hasDressing = true;
  } else if (rail) {
    zone.content = 'dressing';
  }
  const offset = niche?.[1] ? Number(niche[1]) : 0;
  if (inner === 'niche' && offset !== 0) zone.nicheOffset = offset;
  if (rest.includes('c')) zone.hasCableHole = true;
  return zone;
}

interface Parsed {
  zone: Zone;
  // Pile de tiroirs sans planches (« HI[…](T,T) ») : ses tiroirs reprennent leur place dans la division parente
  drawerStack: boolean;
}

function parseCode(code: string, id: string, issues?: string[]): Parsed {
  const division = DIVISION.exec(code);
  if (division) return parseDivision(code, division, id, issues);

  const group = matchGroupDoor(code);
  if (group) {
    const parts = splitTopLevel(group.inner);
    // Porte sur une division, comme l'écrit le configurateur (« Pc(V2(,)) ») : la porte se pose sur la division
    // elle-même. L'emballer dans un groupe d'un seul enfant ajoutait un niveau à chaque relecture (« Pc(V1(V2(,))) »).
    if (parts.length === 1 && group.ratios === undefined) {
      const zone: Zone = { ...parseCode(parts[0], id, issues).zone, ...group.handle };
      if (group.doorContent) zone.doorContent = group.doorContent;
      // Une pile de tiroirs sous une porte garde sa porte : elle ne se remet pas à plat dans la division parente
      return { zone, drawerStack: false };
    }
    const shares = readWeights(code.slice(0, code.indexOf('(')), group.ratios, parts.length, issues);
    return {
      zone: {
        id,
        type: group.inner.startsWith('H') ? 'horizontal' : group.inner.startsWith('V') ? 'vertical' : 'leaf',
        doorContent: group.doorContent,
        ...group.handle,
        children: parts.map((part, index) => parseCode(part, `${id}-${index}`, issues).zone),
        ...ratioFields(shares),
      },
      drawerStack: false,
    };
  }

  // Une parenthèse ou un crochet dans une case : division mal écrite (le décalage de niche « n(-20) » est permis)
  if (/[([]/.test(code.replace(/n\(-?\d+\)/g, ''))) issues?.push(`Code « ${code} » illisible.`);
  return { zone: parseLeaf(code, id), drawerStack: false };
}

function parseDivision(code: string, match: RegExpExecArray, id: string, issues?: string[]): Parsed {
  const [, axis, invisible, lengths, rawWeights, count, inner] = match;
  const head = code.slice(0, code.indexOf('('));
  const parts = splitTopLevel(inner);
  if (lengths) issues?.push(`« ${head} » : le mode longueur (L) n'est pas pris en charge par le configurateur, écrivez des proportions.`);
  if (count !== undefined && Number(count) !== parts.length) {
    issues?.push(`« ${head} » annonce ${count} compartiments mais en contient ${parts.length}.`);
  }
  const weights = readWeights(head, rawWeights, parts.length, issues);

  // Les étagères s'écrivent du bas vers le haut, l'arbre de zones les range du haut vers le bas
  const horizontal = axis === 'H';
  const orderedParts = horizontal ? [...parts].reverse() : parts;
  const orderedShares = weights && horizontal ? [...weights].reverse() : weights;
  const children = orderedParts.map((part, index) => parseCode(part, `${id}-${index}`, issues));

  let zones = children.map((child) => child.zone);
  let shares = orderedShares;
  // Tiroirs voisins regroupés par le configurateur dans une division à planches (mixedRowRuns) : on les remet à plat,
  // leur part étant celle du groupe partagée selon ses propres poids
  if (horizontal && !invisible && children.some((child) => child.drawerStack)) {
    const groupShares = orderedShares ?? children.map(() => 100 / children.length);
    zones = [];
    shares = [];
    children.forEach((child, index) => {
      if (!child.drawerStack) {
        zones.push(child.zone);
        shares!.push(groupShares[index]);
        return;
      }
      const innerShares = getChildRatios(child.zone);
      child.zone.children!.forEach((drawer, drawerIndex) => {
        zones.push(drawer);
        shares!.push((groupShares[index] * innerShares[drawerIndex]) / 100);
      });
    });
  }

  const zone: Zone = { id, type: horizontal ? 'horizontal' : 'vertical', children: zones, ...ratioFields(shares) };
  // Deux tiroirs voisins écrits directement dans une division à planches (« H2(T,T) ») : le configurateur ne l'écrit
  // ainsi que si le client garde la planche entre eux, sinon il les regroupe sans planche (« HI[…](T,T) »). Le
  // générateur pose bien une planche entre eux : la relecture la garde aussi.
  const isDrawer = (child: Parsed) => child.zone.type === 'leaf' && isDrawerContent(child.zone.content) && !child.drawerStack;
  if (horizontal && !invisible && children.some((child, index) => index > 0 && isDrawer(child) && isDrawer(children[index - 1]))) {
    zone.keepDividers = true;
  }
  const drawerStack =
    horizontal && invisible === 'I' && zones.length >= 2 && zones.every((child) => child.type === 'leaf' && isDrawerContent(child.content));
  return { zone, drawerStack };
}

// Options du meuble, entre les dimensions et la structure : bords arrondis, plateau (W), enveloppe, fond, socle (S, S2
// ou S2(hauteur)), retrait, couleurs et nom (anciens textes)
const FURNITURE_OPTION = /^(?:Z[gd]?(?:\([\d.]+,[\d.]+\))?|S(?:2(?:\(\d+\))?)?|[WEbFhgdaR]|[CN]\([^)]*\))/;
// Porte battante du meuble entier (features.doorType) : « P2 », « Pg », « Pd » ou « P », sans chiffre de poignée ni
// parenthèses. « Pc », « Pm » et « Po » n'en sont jamais : ce sont des portes de case (coulissante, vitrée, push).
const WHOLE_DOOR = /^(?:P2|P[gd])(?![\d(])|^P(?![2gdcmo\d(])/;

// Texte de génération coupé en deux : les options du meuble (une par élément : « Zg(60,60) », « W », « S2(120) »...), la
// porte du meuble entière lue parmi elles, et sa structure (ce qui suit)
function splitPrompt(prompt: string): { wholeDoor: string | null; options: string[]; structure: string } {
  let rest = prompt.replace(/\s+/g, '').replace(/^M\d+\([^)]+\)/, '');
  let wholeDoor: string | null = null;
  const options: string[] = [];
  for (;;) {
    const option = FURNITURE_OPTION.exec(rest);
    const door = option ? null : WHOLE_DOOR.exec(rest);
    const token = option ?? door;
    if (!token) break;
    if (door) wholeDoor = door[0];
    else options.push(token[0]);
    rest = rest.slice(token[0].length);
  }
  return { wholeDoor, options, structure: rest };
}

// Porte battante du meuble entier écrite dans les options du texte (anciens modèles). Une porte coulissante, vitrée ou
// push n'en est pas une : c'est une case (parsePromptRootZone).
export function parsePromptWholeDoor(prompt: string): { doorType: 'none' | 'single' | 'double'; doorSide: 'left' | 'right' } {
  const { wholeDoor } = splitPrompt(prompt);
  if (wholeDoor === 'P2') return { doorType: 'double', doorSide: 'left' };
  if (wholeDoor) return { doorType: 'single', doorSide: wholeDoor === 'Pd' ? 'right' : 'left' };
  return { doorType: 'none', doorSide: 'left' };
}

// Arbre de zones d'un texte de génération complet (les options du meuble, avant la structure, sont ignorées)
export function parsePromptRootZone(prompt: string, issues?: string[]): Zone {
  const { structure } = splitPrompt(prompt);
  // Sans structure (ou seulement la porte du meuble entier) : une seule case
  if (!structure) return { id: 'root', type: 'leaf', content: 'empty' };
  return parseCode(structure, 'root', issues).zone;
}

function bracketsProblem(text: string): string | null {
  const open: string[] = [];
  for (const char of text) {
    if (char === '(' || char === '[') open.push(char);
    if (char === ')' || char === ']') {
      if (open.pop() !== (char === ')' ? '(' : '[')) return 'Parenthèses ou crochets mal fermés.';
    }
  }
  return open.length > 0 ? 'Parenthèses ou crochets mal fermés.' : null;
}

// Largeur des bords avant arrondis (« Zg(l,p) », « Zd(l,p) », ou « Z » pour les deux), comme les lit le configurateur
function roundedEdgeWidths(options: string): [number, number] {
  const width = (pattern: RegExp) => {
    const match = options.match(pattern);
    if (!match) return 0;
    return match[1] ? parseFloat(match[1]) : ROUNDED_EDGE_DEFAULT_WIDTH_MM;
  };
  const left = width(/Zg(?:\(([\d.]+),[\d.]+\))?/);
  const right = width(/Zd(?:\(([\d.]+),[\d.]+\))?/);
  if (left || right) return [left, right];
  const both = width(/Z(?:\(([\d.]+),[\d.]+\))?(?![gd])/);
  return [both, both];
}

// Problèmes d'un texte de génération saisi à la main : écriture (le configurateur et le générateur ne le liraient
// pas comme prévu) puis limites de fabrication, les mêmes que celles qui bloquent le configurateur. Vide : le texte
// peut devenir un modèle du catalogue. `limitRules.ignoreRules` : choix admin « Ignorer les limites physiques »
export function checkModelPrompt(prompt: string, limitRules: LimitOptions = {}): string[] {
  const compact = prompt.replace(/\s+/g, '');
  const head = /^M[1-5]\((\d+),(\d+),(\d+)\)/.exec(compact);
  if (!head) return ['Le prompt doit commencer par M1(largeur,profondeur,hauteur), en millimètres.'];
  const brackets = bracketsProblem(compact);
  if (brackets) return [brackets];

  const issues: string[] = [];
  const root = parsePromptRootZone(compact, issues);
  const [width, depth, height] = head.slice(1).map(Number);
  const [left, right] = roundedEdgeWidths(compact.slice(head[0].length));
  // Le socle (« S » : pieds métal de 100 mm, « S2(h) » : caisson bois de h mm) et le plateau (« W ») réduisent la hauteur
  // du caisson, comme dans le configurateur
  const { options } = splitPrompt(compact);
  const socle = options.find((option) => option.startsWith('S'));
  const limits = findConstraintIssues(root, {
    width,
    height,
    depth,
    usableWidth: getUsableWidthMm(width, left, right),
    hasSocle: socle !== undefined,
    hasWorktop: options.includes('W'),
    plinthMm: socle === undefined || socle === 'S' ? undefined : promptWoodPlinth(socle) ?? undefined,
  }, limitRules);
  return Array.from(new Set([...issues, ...limits.map((issue) => issue.message)]));
}

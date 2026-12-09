// Panneaux retirés par le client (config_data.deletedPanelIds), rédigés en clair : quel panneau, et où il se trouve
// dans le découpage. Sert à la fiche technique (furnitureSpec.ts), lue par une IA ou un menuisier.
//
// Identifiants posés par la vue 3D (ThreeCanvas) :
// - « panel-left-0 », « panel-right-0 », « panel-top-0 », « panel-bottom-0 » : le côté, le dessus ou le dessous entier
// - « panel-back-c{colonnes}-r{niveaux} » : le fond d'un compartiment, retrouvé par les indices de colonne et de niveau
//   rencontrés en descendant l'arbre (« c1_0-r2 » : 2e colonne, puis 1re colonne, et 3e niveau)
// - « separator-v-{chemin}v{i}-0 », « separator-h-{chemin}h{i}-0 » : la cloison verticale après la colonne i, ou la
//   séparation horizontale après le niveau i, du groupe atteint par le chemin (« c1-r0- » : 2e colonne, puis 1er niveau)
// D'anciennes configurations (plan 2D, retiré depuis) ont des côtés et des séparations coupés en morceaux
// (« panel-left-1 », « separator-h-h0-2 ») : le morceau est signalé tel quel.

import type { Zone } from '@/components/configurator/ZoneEditor/types';

const SIDE_LABELS: Record<string, string> = {
  left: 'Côté gauche',
  right: 'Côté droit',
  top: 'Dessus',
  bottom: 'Dessous',
};

export interface RemovedPanelContext {
  root: Zone | null;
  // Numéro de chaque compartiment (feuille), comme le plan et la fiche
  leafNumbers: ReadonlyMap<string, number>;
}

// Groupe ou compartiment, nommé comme dans le découpage de la fiche, article compris : « du compartiment 3 »,
// « de la zone Colonne 2 › Niveau 1 », « du meuble entier »
function zoneName(path: Array<{ zone: Zone; label: string }>, ctx: RemovedPanelContext): string {
  const target = path[path.length - 1];
  const number = target.zone.type === 'leaf' ? ctx.leafNumbers.get(target.zone.id) : undefined;
  if (number) return `du compartiment ${number}`;
  if (path.length === 1) return 'du meuble entier';
  return `de la zone ${path.slice(1).map((step) => step.label).join(' › ')}`;
}

function childLabel(parent: Zone, index: number): string {
  return `${parent.type === 'horizontal' ? 'Niveau' : 'Colonne'} ${index + 1}`;
}

// Fond : on descend l'arbre en prenant l'indice de colonne à chaque division verticale, celui de niveau à chaque
// division horizontale, jusqu'au compartiment
function backPanel(colPath: number[], rowPath: number[], ctx: RemovedPanelContext): string | null {
  if (!ctx.root) return null;
  const cols = [...colPath];
  const rows = [...rowPath];
  const path = [{ zone: ctx.root, label: '' }];
  let zone = ctx.root;
  while (zone.type !== 'leaf' && zone.children?.length) {
    const index = zone.type === 'vertical' ? cols.shift() : rows.shift();
    const child = index === undefined ? undefined : zone.children[index];
    if (!child || index === undefined) return null;
    path.push({ zone: child, label: childLabel(zone, index) });
    zone = child;
  }
  return `Fond ${zoneName(path, ctx)}`;
}

// Séparation : on suit le chemin (« c1-r0- ») jusqu'au groupe, puis la limite entre ses enfants i et i + 1
function separator(steps: string, orientation: 'v' | 'h', index: number, segment: number, ctx: RemovedPanelContext): string | null {
  if (!ctx.root) return null;
  const path = [{ zone: ctx.root, label: '' }];
  let zone = ctx.root;
  for (const step of steps.match(/[cr]\d+/g) ?? []) {
    const childIndex = Number(step.slice(1));
    const child = zone.children?.[childIndex];
    if (!child) return null;
    path.push({ zone: child, label: childLabel(zone, childIndex) });
    zone = child;
  }
  const expected = orientation === 'v' ? 'vertical' : 'horizontal';
  if (zone.type !== expected || !zone.children || index + 1 >= zone.children.length) return null;

  const what = orientation === 'v' ? 'Cloison verticale' : 'Séparation horizontale (étagère fixe)';
  const between =
    orientation === 'v' ? `entre les colonnes ${index + 1} et ${index + 2}` : `entre les niveaux ${index + 1} et ${index + 2}`;
  const piece = segment > 0 ? ` (morceau ${segment + 1} seulement)` : '';
  return `${what} ${between} ${zoneName(path, ctx)}${piece}`;
}

// Un panneau retiré, en clair ; l'identifiant brut quand il ne correspond plus au découpage
export function describeRemovedPanel(id: string, ctx: RemovedPanelContext): string {
  const side = /^panel-(left|right|top|bottom)(?:-(\d+))?$/.exec(id);
  if (side) {
    const segment = side[2] ? Number(side[2]) : 0;
    return segment > 0 ? `${SIDE_LABELS[side[1]]} (morceau ${segment + 1} seulement)` : `${SIDE_LABELS[side[1]]} entier`;
  }

  // Ancien identifiant du fond d'un meuble sans découpage
  if (/^panel-back-\d+-\d+$/.test(id)) {
    return !ctx.root || ctx.root.type === 'leaf' ? 'Fond entier' : `Fond, morceau non retrouvé dans le découpage (${id})`;
  }

  const back = /^panel-back-c([\d_]*)-?r?([\d_]*)$/.exec(id);
  if (back) {
    const parse = (value: string) => (value ? value.split('_').filter(Boolean).map(Number) : []);
    return backPanel(parse(back[1]), parse(back[2]), ctx) ?? `Fond, morceau non retrouvé dans le découpage (${id})`;
  }

  const sep = /^separator-([vh])-((?:[cr]\d+-)*)([vh])(\d+)-(\d+)$/.exec(id);
  if (sep && sep[1] === sep[3]) {
    const orientation = sep[1] as 'v' | 'h';
    return (
      separator(sep[2], orientation, Number(sep[4]), Number(sep[5]), ctx) ??
      `${orientation === 'v' ? 'Cloison verticale' : 'Séparation horizontale'} non retrouvée dans le découpage (${id})`
    );
  }

  return `Panneau non identifié (${id})`;
}

// Tous les panneaux retirés, dans l'ordre enregistré, sans doublon
export function describeRemovedPanels(value: unknown, ctx: RemovedPanelContext): string[] {
  if (!Array.isArray(value)) return [];
  const ids = Array.from(new Set(value.filter((id): id is string => typeof id === 'string' && id.trim() !== '')));
  return ids.map((id) => describeRemovedPanel(id, ctx));
}

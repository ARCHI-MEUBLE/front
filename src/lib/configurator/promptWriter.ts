// Écriture du texte de génération (« M1(1500,500,730)EbFS2V[400,600](H2(T2,T),Pd1(H2(,))) ») d'un meuble du
// configurateur : un seul endroit pour le prompt envoyé au générateur Python (GLB et DXF), celui enregistré avec une
// configuration ou un lien de partage, et celui d'un modèle du catalogue. Relu par promptZones.ts
// (parsePromptRootZone, parsePromptWholeDoor) : les deux fichiers vont ensemble.
//
// Ce que le texte ne porte pas (couleurs, modèles de poignées et de caissons de tiroirs, éclairage, fonds retirés
// compartiment par compartiment, montage en applique ou encastré…) reste dans config_data.

import type { Zone, ZoneContent } from '@/components/configurator/ZoneEditor/types';
import { mixedRowRuns } from './generationRows';
import type { HandleDefaults, HandleModel } from './handles';
import { socleCode } from './plinth';
import { zoneFacadeCodes } from './promptHandles';
import { worktopPromptFlag } from './worktop';
import { getChildRatios, hasDividerBetween, isDoorContent } from './zoneStats';

export interface ZonePromptOptions {
  // Panneaux retirés (identifiants de la vue 3D) : une division dont toutes les planches sont retirées s'écrit « VI »/« HI »
  deletedPanelIds: ReadonlySet<string>;
  handleModels: HandleModel[];
  handleDefaults: HandleDefaults;
}

// Proportions saisies (en %), écrites en poids entiers à 0,1 % près : le générateur divise chaque poids par leur somme.
// Arrondies au pour-cent, elles décalaient une cloison de 10 mm sur un meuble de 2 m.
function weights(percentages: number[]): string {
  return percentages.map((share) => Math.max(1, Math.round(share * 10))).join(',');
}

function hasExplicitRatios(zone: Zone): boolean {
  const count = zone.children?.length ?? 0;
  return zone.splitRatios?.length === count || (count === 2 && zone.splitRatio !== undefined);
}

// Code d'une zone et de tout ce qu'elle contient. `path` suit les identifiants de séparateurs de la vue 3D
// (« c1-r0- ») pour retrouver les planches retirées.
export function buildZonePrompt(zone: Zone, options: ZonePromptOptions, path = ''): string {
  // Code de la porte (Pg, Pd, P2, Pc, Pm, Po) et du contenu (T, To, D), chiffre de poignée compris
  const { door: doorCode, leaf: leafChar } = zoneFacadeCodes(zone, options.handleModels, options.handleDefaults);

  if (zone.type === 'leaf' || !zone.children?.length) {
    // n(décalage signé en mm) : 0 ou absent = affleurante, négatif = encastrée, positif = débordante
    // (voir le bloc char=="n" de procedure_real.py)
    const niche = zone.content === 'niche' ? (zone.nicheOffset ? `n(${Math.round(zone.nicheOffset)})` : 'n') : '';
    const cableHole = zone.hasCableHole ? 'c' : '';
    const rail = zone.hasDressing && zone.content !== 'dressing' ? 'D' : '';
    return doorCode + leafChar + niche + cableHole + rail;
  }

  const horizontal = zone.type === 'horizontal';
  const children = zone.children;
  const count = children.length;

  // Le générateur range les niveaux du bas vers le haut, l'arbre de zones du haut vers le bas
  const childPrompts = children.map((child, index) =>
    buildZonePrompt(child, options, `${path}${horizontal ? 'r' : 'c'}${index}-`)
  );
  const ordered = horizontal ? [...childPrompts].reverse() : childPrompts;

  let prefix = horizontal ? 'H' : 'V';
  // Limites où une planche existe vraiment : entre deux tiroirs voisins il n'y en a pas (sauf si le client la garde)
  const boardLimits = Array.from({ length: count - 1 }, (_, index) => index).filter(
    (index) => !horizontal || hasDividerBetween(zone, index)
  );
  const separatorId = (index: number) => `separator-${horizontal ? 'h' : 'v'}-${path}${horizontal ? 'h' : 'v'}${index}-0`;
  if (count >= 2 && (boardLimits.length === 0 || boardLimits.every((index) => options.deletedPanelIds.has(separatorId(index))))) {
    prefix += 'I';
  }

  let code: string;
  // Division horizontale mixte (des tiroirs voisins et d'autres niveaux) : les tiroirs voisins forment un bloc sans planche
  const runs = prefix === 'H' ? mixedRowRuns(zone) : null;
  if (runs) {
    const parts = runs.map((run) => {
      const prompts = run.children.map((index) => childPrompts[index]);
      return run.children.length === 1 ? prompts[0] : `HI[${run.innerWeights.join(',')}](${prompts.join(',')})`;
    });
    code = `${prefix}[${runs.map((run) => run.weight).join(',')}](${parts.join(',')})`;
  } else if (hasExplicitRatios(zone)) {
    const ratios = getChildRatios(zone);
    code = `${prefix}[${weights(horizontal ? [...ratios].reverse() : ratios)}](${ordered.join(',')})`;
  } else {
    code = `${prefix}${count}(${ordered.join(',')})`;
  }

  return doorCode ? `${doorCode}(${code})` : code;
}

// Une porte est posée quelque part dans le découpage (case ou groupe) : la porte du meuble entier ne s'écrit pas en plus
function hasZoneDoor(zone: Zone): boolean {
  const doors: Array<ZoneContent | undefined> = [zone.doorContent, zone.type === 'leaf' ? zone.content : undefined];
  return doors.some((content) => isDoorContent(content)) || (zone.children ?? []).some(hasZoneDoor);
}

export interface FurniturePromptInput extends ZonePromptOptions {
  // Type du modèle de départ (M1 à M5). Le configurateur ne connaît que des meubles rectangulaires à 3 cotes.
  type?: string | null;
  width: number;
  depth: number;
  height: number;
  roundedLeft?: { width: number; depth: number } | null;
  roundedRight?: { width: number; depth: number } | null;
  socle: string;
  // Hauteur (mm) du caisson bois, config_data.styling.socleHeight : lue par parsePlinthHeight, 100 mm sans valeur
  socleHeight?: unknown;
  // Plateau de meuble posé sur le caisson
  worktop?: boolean;
  doorType?: 'none' | 'single' | 'double' | string | null;
  doorSide?: 'left' | 'right' | string | null;
  root: Zone;
  // Texte envoyé au générateur Python : toujours « M1 ». Il lit M2 et M3 comme des meubles sous mansarde ou sous
  // escalier à 4 cotes, M4 et M5 comme d'autres formes : avec les 3 cotes du configurateur, la génération échouait.
  forGenerator?: boolean;
}

// Texte complet d'un meuble. Mêmes options partout, dans l'ordre que le générateur attend : plateau (W, posé en premier
// sur toute la largeur, bords arrondis compris : le reste se construit dessous), bords arrondis (sous le plateau, avant
// les côtés qu'ils remplacent), côtés et dessus (E), dessous (b), fond (F), socle (S, S2(hauteur)), porte du meuble entier, puis le
// découpage. Les côtés et le dessus sont toujours écrits : la vue 3D les montre toujours (un panneau retiré par le
// client est enlevé du plan par la liste des panneaux retirés, à part), et sans « E » le générateur n'en posait aucun.
export function buildFurniturePromptText(input: FurniturePromptInput): string {
  const type = !input.forGenerator && /^M[1-5]$/.test(input.type ?? '') ? input.type! : 'M1';
  const rounded = (side: 'g' | 'd', edge: FurniturePromptInput['roundedLeft']) =>
    edge ? `Z${side}(${Math.round(edge.width)},${Math.round(edge.depth)})` : '';

  let text = `${type}(${Math.round(input.width)},${Math.round(input.depth)},${Math.round(input.height)})`;
  text += worktopPromptFlag(input.worktop === true);
  text += rounded('g', input.roundedLeft) + rounded('d', input.roundedRight);
  text += 'EbF';
  // Sans hauteur transmise : « S2 » nu, l'ancien caisson bois (voir plinth.ts) ; le configurateur la donne toujours
  text += input.socle === 'wood' && input.socleHeight === undefined ? 'S2' : socleCode(input.socle, input.socleHeight);

  if (!hasZoneDoor(input.root)) {
    if (input.doorType === 'double') text += 'P2';
    else if (input.doorType === 'single') text += input.doorSide === 'right' ? 'Pd' : 'Pg';
  }

  return text + buildZonePrompt(input.root, input);
}

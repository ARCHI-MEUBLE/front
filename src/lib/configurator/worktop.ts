// Plateau de meuble : une planche posée sur le dessus du meuble, comme un plan de travail de cuisine. D'une seule pièce,
// il couvre toute la largeur, bords arrondis compris (ses angles avant suivent leur courbe, voir worktopOutline dans
// scene/roundedBase.ts), et toute la profondeur. Il compte dans la hauteur totale comme le socle : le caisson et les bords
// arrondis perdent son épaisseur (voir WORKTOP_THICKNESS_M dans zoneBounds.ts). Il se règle à l'étape Base & bords :
// en applique (montage choisi à l'étape Portes & tiroirs), le client choisit comment le plateau rejoint les portes (WorktopJoint).
//
// Enregistré dans config_data.features.worktop, que le backend compte dans le prix (Worktop.php). Texte de génération :
// « W » (voir char=="W" dans procedure_real.py), juste après les cotes, avant les bords arrondis (« Zg(…) », « Zd(…) »)
// et l'enveloppe (« E ») : le générateur pose le plateau, puis les bords arrondis, les côtés et le dessus en dessous.

import type { Zone } from '@/components/configurator/ZoneEditor/types';
import { getZoneFacade, isDrawerContent, isSlidingDoor } from './zoneStats';

export const WORKTOP_PROMPT_FLAG = 'W';

export type MountingStyle = 'applique' | 'encastre';

// Jonction du plateau avec les façades (portes et tiroirs), seulement en applique (elles y sont posées devant le caisson) :
// - 'overhang' : le plateau avance jusqu'à la face avant des façades, qu'il recouvre par le haut ;
// - 'tall-doors' : le plateau reste au nu du caisson, les façades du haut montent jusqu'à son dessus pour en couvrir le côté.
// En encastré, les façades sont dans le cadre : le plateau reste au nu du caisson, les façades ne changent pas.
// Enregistrée dans config_data.features.worktopJoint ; sans effet sur le prix ni sur le texte de génération.
export type WorktopJoint = 'overhang' | 'tall-doors';

export const DEFAULT_WORKTOP_JOINT: WorktopJoint = 'overhang';

// Valeur lue dans une configuration enregistrée : rien d'y est garanti
export function parseWorktopJoint(value: unknown): WorktopJoint {
  return value === 'tall-doors' ? 'tall-doors' : DEFAULT_WORKTOP_JOINT;
}

// Avance (m) du plateau devant le caisson, vue 3D : la face avant des façades en applique, sinon rien
export function worktopOverhangM(mountingStyle: MountingStyle, joint: WorktopJoint, facadeFrontM: number): number {
  return mountingStyle === 'applique' && joint === 'overhang' ? facadeFrontM : 0;
}

// Hauteur (m) que gagnent les façades de la rangée du haut pour couvrir le côté du plateau. En applique elles
// recouvrent déjà la planche du haut du caisson : il ne reste que l'épaisseur du plateau.
export function topFacadeExtraHeightM(mountingStyle: MountingStyle, joint: WorktopJoint, worktopM: number): number {
  return mountingStyle === 'applique' && joint === 'tall-doors' && worktopM > 0 ? worktopM : 0;
}

// Face avant (m, devant le caisson) de la façade la plus en avant de la rangée du haut : celle des portes si l'une
// y figure, sinon celle des tiroirs, plus en arrière. Sans façade en haut, celle des portes. Les portes coulissantes
// sont dans le meuble : elles ne comptent pas. La rangée du haut est la première case d'une étagère, et toutes les
// colonnes d'une division verticale.
export function topRowFacadeFrontM(root: Zone | null, doorFrontM: number, drawerFrontM: number): number {
  let hasDoor = false;
  let hasDrawer = false;
  const visit = (zone: Zone) => {
    const facade = getZoneFacade(zone);
    if (facade && !isSlidingDoor(facade)) {
      if (isDrawerContent(facade)) hasDrawer = true;
      else hasDoor = true;
    }
    const children = zone.children ?? [];
    if (zone.type === 'horizontal') {
      if (children.length > 0) visit(children[0]);
    } else {
      children.forEach(visit);
    }
  };
  if (root) visit(root);
  return hasDoor || !hasDrawer ? doorFrontM : drawerFrontM;
}

// Code à écrire juste après celui des bords arrondis
export function worktopPromptFlag(worktop: boolean): string {
  return worktop ? WORKTOP_PROMPT_FLAG : '';
}

// Plateau présent dans les options du texte de génération, entre les cotes et la structure (« M1(…)WEbFS2V3(…) »)
export function promptHasWorktop(prompt: string): boolean {
  const options = prompt.replace(/\s+/g, '').match(/^M\d+\([^)]*\)([^HV[]*)/)?.[1] ?? '';
  return options.includes(WORKTOP_PROMPT_FLAG);
}

// Couleur du plateau : config_data.componentColors.worktop. Elle ne dépend pas de « Couleur du meuble » : le plateau
// garde la sienne, choisie par le client dans « Personnaliser une partie », sinon la couleur de base réglée dans l'admin
// (Prix & livraison > Plateau), sinon il prend celle de la structure.
export interface WorktopColor {
  colorId: number | null;
  hex: string | null;
  imageUrl?: string | null;
}

// Couleur à appliquer au plateau ; null : celle de la structure
export function worktopColorChoice(
  own: WorktopColor | null | undefined,
  adminDefault: { id: number; hex?: string | null; image_url?: string | null } | null | undefined
): WorktopColor | null {
  if (own && (own.colorId !== null || own.hex)) return own;
  if (adminDefault) return { colorId: adminDefault.id, hex: adminDefault.hex || null, imageUrl: adminDefault.image_url || null };
  return null;
}

// Couleur de base du plateau réglée dans l'admin (identifiant d'une couleur des échantillons) ; null : aucune, ou
// le serveur n'a pas répondu (le plateau prend alors la couleur de la structure)
export async function fetchWorktopDefaultColorId(signal?: AbortSignal): Promise<number | null> {
  try {
    const response = await fetch('/backend/api/pricing/worktop.php', { signal });
    const body = await response.json().catch(() => null);
    const id = body?.data?.default_color_id;
    return response.ok && typeof id === 'number' && Number.isInteger(id) && id > 0 ? id : null;
  } catch {
    return null;
  }
}

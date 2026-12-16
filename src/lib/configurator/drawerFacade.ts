import { DRAWER_MODELS, type DrawerModel } from './drawerModels';
import type { MountingStyle } from './worktop';

// Taille des façades de tiroir, position et profondeur de leur caisson dans la vue 3D.
//
// Un tiroir a toujours un jeu avec ses voisins : procedure_real.py laisse 3 mm autour de chaque façade de tiroir (case "T"),
// la façade ne touche donc jamais la planche ou la façade d'à côté. En applique ce jeu existait déjà (compartmentGap), mais
// en encastré compartmentGap vaut 0 : deux tiroirs sans planche entre eux se touchaient pile, et leurs façades coplanaires
// se confondaient en une seule surface. Les tiroirs gardent donc le même joint dans les deux montages (les portes
// encastrées gardent leur règle, voir compartmentGap dans ThreeCanvas).

// Joint (m) entre deux façades de tiroir superposées, ou entre une façade et la planche voisine : retiré de la hauteur de
// la façade, donc moitié en haut, moitié en bas
export const DRAWER_JOINT_M = 0.003;

// Hauteur (m) de la façade d'un tiroir posé dans un compartiment de `zoneHeightM`. `topOverlapM` et `bottomOverlapM` sont
// ce dont la façade recouvre le cadre au-dessus et en dessous (nuls en encastré), `extraHeightM` ce qu'elle gagne pour
// couvrir le côté d'un plateau (applique seulement).
export function drawerFacadeHeightM(zoneHeightM: number, topOverlapM = 0, bottomOverlapM = 0, extraHeightM = 0): number {
  return zoneHeightM - DRAWER_JOINT_M + topOverlapM + bottomOverlapM + extraHeightM;
}

// De combien (m) le dessous du caisson (tout ce qui coulisse derrière la façade : parois, fond, plancher) est remonté
// par rapport au bas de sa façade : 20 mm, dans tous les cas (applique ou encastré, avec ou sans planche). Avant, ce
// décalage dépendait de la planche (8 mm en applique avec planche, 17,5 mm pour le tiroir du bas) et il manquait en encastré.
export const DRAWER_BOX_LIFT_M = 0.02;

// Hauteur (m) du dessous du caisson, dans le repère de la façade (centrée en 0) : 20 mm au-dessus du bas de la façade
// (DRAWER_BOX_LIFT_M), avec deux bornes :
// - jamais sous la vraie planche du bas du compartiment (une façade en applique la recouvre et descend plus bas) ;
// - jamais assez haut pour que le haut des parois dépasse du compartiment : dans un compartiment à sa hauteur minimale
//   (parois + 17 mm, voir minHeightMm dans drawerModels.ts), le caisson ne remonte que de ces 17 mm au-dessus de la
//   planche, au lieu de 21,5 mm (20 mm au-dessus d'une façade qui s'arrête 1,5 mm plus haut que la planche).
export function drawerBoxBottomM(
  zoneHeightM: number,
  doorYOffsetM: number,
  extraHeightM: number,
  facadeHeightM: number,
  sideHeightM: number
): number {
  const zoneBottom = -zoneHeightM / 2 - doorYOffsetM - extraHeightM / 2;
  const zoneTop = zoneBottom + zoneHeightM;
  const liftedFromFacade = -facadeHeightM / 2 + DRAWER_BOX_LIFT_M;
  return Math.max(zoneBottom, Math.min(liftedFromFacade, zoneTop - sideHeightM));
}

// ── Profondeur du caisson ─────────────────────────────────────────────────────────────────────────────────────────
//
// La profondeur de glissière du catalogue (270, 300… 600 mm, voir drawerModels.ts) est la longueur des PAROIS LATÉRALES du
// caisson, la partie qui coulisse derrière la façade, et non celle du tiroir entier. La façade (20 mm) s'y ajoute : elle est
// posée contre le bout avant des parois, et chaque millimètre qu'elle prend est autant que le meuble ne peut plus donner
// aux glissières. Le caisson commence donc à l'ARRIÈRE de la façade (et non en son milieu, où ses parois la traversaient) et
// finit au plus DRAWER_BACK_CLEARANCE_M devant le fond du meuble.

// Épaisseur (m) de la façade d'un tiroir, centrée sur l'origine du tiroir (voir AnimatedDrawers)
export const DRAWER_FACADE_THICKNESS_M = 0.02;

// En applique, le centre de la façade est posé 9 mm devant le bord avant du meuble (son arrière touche donc 1 mm derrière ce
// bord) ; en encastré, ce décalage vient s'ajouter à ENCASTRE_MOUNTING_OFFSET_M. Même repère que la scène 3D.
export const DRAWER_FACADE_FRONT_OFFSET_M = 0.009;

// Recul (m) de tout ce qui est posé dans l'ouverture en encastré : 4 mm derrière le bord avant (comme la porte), plus les
// 23 mm que la porte a elle-même devant son origine (DOOR_FACE_Z, AnimatedDoors) pour que ce soit le recul réel.
export const ENCASTRE_MOUNTING_OFFSET_M = -0.004 - 0.023;

// Le fond du meuble n'est pas collé à l'arrière : il glisse dans une rainure des plaques latérales (même valeur que
// RAINURE_FOND_MM dans procedure_real.py) et est dessiné sur 4 mm. Les tiroirs, étagères et cloisons s'arrêtent devant lui.
export const BACK_PANEL_GROOVE_M = 0.02;
export const BACK_PANEL_RENDER_THICKNESS_M = 0.004;
export const BACK_PANEL_THICKNESS_M = BACK_PANEL_GROOVE_M + BACK_PANEL_RENDER_THICKNESS_M;

// Profondeur utile (mm) du meuble : de l'avant du caisson au début (la face avant) de la plaque du fond, soit la profondeur
// du meuble moins la rainure et l'épaisseur du fond. C'est la place qu'ont à l'intérieur les tiroirs, étagères et cloisons.
export function furnitureUsableDepthMm(furnitureDepthMm: number): number {
  return Math.max(0, Math.round(furnitureDepthMm - BACK_PANEL_THICKNESS_M * 1000));
}

// Jeu (m) laissé entre l'arrière du caisson et le fond du meuble
export const DRAWER_BACK_CLEARANCE_M = 0.004;

// Profondeur du meuble (m) que les parois du caisson ne peuvent pas utiliser : ce qui les sépare du bord avant du meuble
// (le retrait de la façade, plus son épaisseur) et du fond (panneau arrière, jeu). `recessM` : recul de la façade quand une
// porte coulissante prend l'avant du meuble. En applique, le bout des parois est quasiment au bord avant : il ne reste que le
// fond et le jeu, plus 1 mm.
export function drawerDepthOverheadM(mountingOffsetM: number, recessM = 0): number {
  const facadeCenterFromFront = mountingOffsetM + DRAWER_FACADE_FRONT_OFFSET_M - recessM;
  const boxFrontFromFront = facadeCenterFromFront - DRAWER_FACADE_THICKNESS_M / 2;
  return BACK_PANEL_THICKNESS_M + DRAWER_BACK_CLEARANCE_M - boxFrontFromFront;
}

// Profondeur (m) disponible pour les parois latérales du caisson, de l'arrière de la façade au fond du meuble : c'est elle
// qu'on compare aux profondeurs de glissière du catalogue (resolveDrawerDepthMm).
export function drawerBoxUsableDepthM(furnitureDepthM: number, mountingOffsetM: number, recessM = 0): number {
  return furnitureDepthM - drawerDepthOverheadM(mountingOffsetM, recessM);
}

const mountingOffsetM = (mounting: MountingStyle) => (mounting === 'encastre' ? ENCASTRE_MOUNTING_OFFSET_M : 0);

// Profondeur du meuble (mm) qu'il manque aux parois du caisson : à ajouter à une profondeur de glissière pour savoir
// quel meuble la reçoit (29 mm en applique, 56 mm en encastré). Arrondie au millième de mm : les cotes sont en mètres
// dans la scène, et 0,029 × 1000 ne tombe pas pile.
export function drawerDepthOverheadMm(mounting: MountingStyle = 'applique'): number {
  return Math.round(drawerDepthOverheadM(mountingOffsetM(mounting)) * 1e6) / 1e3;
}

// Même calcul que drawerBoxUsableDepthM, en millimètres et à partir du montage choisi : pour l'interface (sélecteur de
// référence de tiroir)
export function drawerBoxUsableDepthMm(furnitureDepthMm: number, mounting: MountingStyle = 'applique'): number {
  return Math.max(furnitureDepthMm - drawerDepthOverheadMm(mounting), 0);
}

// Plus courte glissière du catalogue, toutes références confondues (mm) : 270, celle des références M, E Tube et E Boxcap
export const SHORTEST_DRAWER_SLIDE_MM = Math.min(...DRAWER_MODELS.flatMap((model) => model.availableDepthsMm));

// Profondeur minimale du meuble (mm) pour y poser un tiroir, quelle que soit sa référence : la plus courte glissière du
// catalogue, plus ce que prennent la façade, son retrait selon le montage, le fond et le jeu (drawerDepthOverheadMm).
// 299 mm en applique, 326 mm en encastré. Une référence dont la plus courte glissière est plus longue (N, K, E Boxcover)
// demande davantage : elle est alors grisée dans le sélecteur de référence (drawerModelDisabledReason).
export function drawerMinFurnitureDepthMm(mounting: MountingStyle = 'applique'): number {
  return SHORTEST_DRAWER_SLIDE_MM + drawerDepthOverheadMm(mounting);
}

// Références dont la plus courte glissière tient dans un meuble de cette profondeur (mm)
export function drawerModelsFittingDepth(furnitureDepthMm: number, mounting: MountingStyle = 'applique'): DrawerModel[] {
  const usable = drawerBoxUsableDepthMm(furnitureDepthMm, mounting);
  return DRAWER_MODELS.filter((model) => Math.min(...model.availableDepthsMm) <= usable + 0.5);
}

// Hauteur minimale (mm) d'un compartiment pour y poser un tiroir dans un meuble de cette profondeur : celle de la plus
// basse des références qui y tiennent (108 mm pour la M dans un meuble peu profond, 85,5 mm pour la N à partir de 429 mm).
// null : aucune référence ne tient dans cette profondeur, la profondeur est alors la première limite (drawerMinFurnitureDepthMm).
export function drawerMinZoneHeightMm(furnitureDepthMm: number, mounting: MountingStyle = 'applique'): number | null {
  const fitting = drawerModelsFittingDepth(furnitureDepthMm, mounting);
  return fitting.length ? Math.min(...fitting.map((model) => model.minHeightMm)) : null;
}

// La référence la plus haute qui tient à la fois dans cette profondeur de meuble et dans cette hauteur de compartiment
// (celle qu'on garde le plus près de ce qui était voulu quand le compartiment devient trop bas) ; null si aucune ne tient
export function tallestDrawerModelFitting(
  furnitureDepthMm: number,
  zoneHeightMm: number,
  mounting: MountingStyle = 'applique'
): DrawerModel | null {
  const fitting = drawerModelsFittingDepth(furnitureDepthMm, mounting).filter((model) => model.minHeightMm <= zoneHeightMm + 0.5);
  return fitting.reduce<DrawerModel | null>((best, model) => (!best || model.sideHeightMm > best.sideHeightMm ? model : best), null);
}

// Références de caisson de tiroir (gamme Merivox) et résolution du modèle posé sur un tiroir ou un tiroir Push.
//
// Catalogue codé en dur pour l'instant : pas encore d'admin ni de prix (voir AGENTS côté produit). La forme de
// ce fichier (clé, résolution avec repli, disabledReason par profondeur) suit volontairement le même principe que
// lib/configurator/handles.ts pour qu'un passage à un catalogue admin/backend plus tard n'oblige pas à tout
// réécrire : il suffirait de remplacer DRAWER_MODELS par des modèles chargés de l'API, comme HandleModel.
//
// Contrairement aux poignées, il n'y a pas de choix "pour tout le meuble" : chaque tiroir (compartiment) porte
// directement sa référence (zone.drawerModelId), choisie juste sous le bouton "Tiroir"/"Tiroir Push" dans
// ZoneControls.

export type DrawerModelKey = 'N' | 'M' | 'K' | 'E_TUBE' | 'E_BOXCAP' | 'E_BOXCOVER';

// Allure de la paroi latérale dans la vue 3D (simplifiée, pas un plan fabricant). Les références E (192 mm)
// ont une plaque basse (identique pour les trois) et une plaque haute qui les distingue :
// - 'solid' : une seule plaque, pleine sur toute la hauteur (N, M, K — pas de plaque haute)
// - 'cap' : plaque haute en sandwich alu / verre / alu dans le sens de la profondeur (avant / milieu / arrière,
//   pas empilé en hauteur) (E Boxcap)
// - 'cover' : plaque haute pleine, même alu que la plaque basse (E Boxcover)
// - 'tube' : pas de plaque haute, un tube apparent tout en haut de chaque paroi, collé à la plaque du fond (E Tube, voir
//   DRAWER_TUBE_SIZE_MM)
export type DrawerTopStyle = 'solid' | 'cap' | 'tube' | 'cover';

// Épaisseur de la paroi latérale du caisson (mm), commune à toutes les références (cotes du gabarit fabricant)
export const DRAWER_WALL_THICKNESS_MM = 28;

// Tube apparent des références 'tube', tout en haut de la paroi : la moitié de l'épaisseur de la paroi, et cette épaisseur
// en hauteur (14 × 28 mm). Il est décalé vers l'intérieur du caisson pour toucher la plaque du fond (voir AnimatedDrawers).
export const DRAWER_TUBE_SIZE_MM = {
  width: DRAWER_WALL_THICKNESS_MM / 2,
  height: DRAWER_WALL_THICKNESS_MM,
} as const;

export interface DrawerModel {
  key: DrawerModelKey;
  name: string;
  // Hauteur de la paroi latérale du caisson (mm), gabarit fabricant
  sideHeightMm: number;
  // Hauteur minimale (mm) du compartiment pour y poser cette référence : les parois plus 17 mm de place sous le
  // caisson. En dessous, le caisson dépasse du compartiment (voir drawerFacade.ts pour sa position). Valeurs fixées
  // le 2026-12-12 ; une référence trop haute pour le compartiment est grisée dans le sélecteur et signalée par
  // findConstraintIssues.
  minHeightMm: number;
  // Profondeurs de glissière disponibles (mm) ; aucune valeur intermédiaire n'existe
  availableDepthsMm: number[];
  topStyle: DrawerTopStyle;
  // Photo catalogue (public/images/drawers), recadrée du gabarit fabricant fourni ; sans elle (plus tard, modèle
  // admin sans photo), le sélecteur retombe sur le dessin généré (voir DrawerModelPreview, même logique que
  // HandleModelPreview pour les poignées).
  imageUrl: string | null;
}

export const DRAWER_MODELS: DrawerModel[] = [
  { key: 'N', name: 'Merivox N', sideHeightMm: 68.5, minHeightMm: 85.5, availableDepthsMm: [400, 450, 500, 550], topStyle: 'solid', imageUrl: '/images/drawers/n.jpg' },
  { key: 'M', name: 'Merivox M', sideHeightMm: 91, minHeightMm: 108, availableDepthsMm: [270, 300, 350, 400, 450, 500, 550, 600], topStyle: 'solid', imageUrl: '/images/drawers/m.jpg' },
  { key: 'K', name: 'Merivox K', sideHeightMm: 129, minHeightMm: 146, availableDepthsMm: [300, 350, 400, 450, 500, 550, 600], topStyle: 'solid', imageUrl: '/images/drawers/k.jpg' },
  { key: 'E_TUBE', name: 'Merivox E Tube', sideHeightMm: 192, minHeightMm: 209, availableDepthsMm: [270, 300, 350, 400, 450, 500, 550, 600], topStyle: 'tube', imageUrl: '/images/drawers/e-tube.jpg' },
  { key: 'E_BOXCAP', name: 'Merivox E Boxcap', sideHeightMm: 192, minHeightMm: 209, availableDepthsMm: [270, 300, 350, 400, 450, 500, 550, 600], topStyle: 'cap', imageUrl: '/images/drawers/e-boxcap.jpg' },
  { key: 'E_BOXCOVER', name: 'Merivox E Boxcover', sideHeightMm: 192, minHeightMm: 209, availableDepthsMm: [450, 500, 550, 600], topStyle: 'cover', imageUrl: '/images/drawers/e-boxcover.jpg' },
];

// Référence posée par défaut quand le compartiment n'en a pas encore choisi (nouveau tiroir, ou configuration
// enregistrée avant cette fonctionnalité) : seule M couvre toute la plage de profondeurs, elle ne sera donc
// jamais grisée par la profondeur du meuble.
export const DEFAULT_DRAWER_MODEL_KEY: DrawerModelKey = 'M';

export function isDrawerModelKey(value: unknown): value is DrawerModelKey {
  return typeof value === 'string' && DRAWER_MODELS.some((model) => model.key === value);
}

function findDrawerModel(key: string | null | undefined): DrawerModel | null {
  if (!key) return null;
  return DRAWER_MODELS.find((model) => model.key === key) ?? null;
}

export function defaultDrawerModel(): DrawerModel {
  return findDrawerModel(DEFAULT_DRAWER_MODEL_KEY) ?? DRAWER_MODELS[0];
}

// Référence réellement posée sur ce tiroir : la sienne si elle existe encore, sinon celle par défaut.
export function resolveZoneDrawerModel(zone: { drawerModelId?: string }): DrawerModel {
  return findDrawerModel(zone.drawerModelId) ?? defaultDrawerModel();
}

// Profondeur de glissière à poser (mm) : la plus grande valeur du modèle qui tient dans la profondeur utile du
// meuble. Si aucune ne tient (meuble plus petit que la plus courte glissière du modèle), on se rabat sur la
// profondeur utile elle-même pour que le caisson ne dépasse jamais dans le fond.
export function resolveDrawerDepthMm(model: DrawerModel, usableDepthMm: number): number {
  const fitting = model.availableDepthsMm.filter((depth) => depth <= usableDepthMm + 0.5);
  if (fitting.length === 0) return Math.max(usableDepthMm, 0);
  return Math.max(...fitting);
}

// Longueurs annoncées dans les messages, en cm avec une décimale à la française (10,8 cm) : un compartiment se règle au
// millimètre, un arrondi au cm entier ferait lire « 11 cm » pour 10,5 cm comme pour 10,8 cm. `formatCmUp` arrondit au
// 0,1 cm SUPÉRIEUR : une valeur minimale annoncée n'est jamais en dessous de la vraie limite.
export const formatCm = (mm: number) => `${(Math.round(mm) / 10).toLocaleString('fr-FR')} cm`;
export const formatCmUp = (mm: number) => `${(Math.ceil(mm - 1e-9) / 10).toLocaleString('fr-FR')} cm`;

// Raison de griser cette référence dans le sélecteur : aucune de ses profondeurs ne tient dans le meuble actuel, ou le
// compartiment est trop bas pour ses parois (`zoneHeightMm`, quand on le connaît).
// Les profondeurs du catalogue sont celles des parois latérales du caisson, pas celles du tiroir entier : `usableDepthMm`
// est ce que le meuble laisse à ces parois (façade, fond et jeu déjà retranchés, voir drawerFacade.ts), et `overheadMm` ce
// qui a été retranché, pour annoncer la profondeur de MEUBLE minimale (parois + façade, fond et jeu).
export function drawerModelDisabledReason(
  model: DrawerModel,
  usableDepthMm: number,
  overheadMm = 0,
  zoneHeightMm?: number
): string | undefined {
  const shortestDepth = Math.min(...model.availableDepthsMm);
  if (shortestDepth > usableDepthMm + 0.5) {
    return `Profondeur du meuble insuffisante (min ${Math.ceil((shortestDepth + overheadMm) / 10)} cm)`;
  }
  if (zoneHeightMm !== undefined && model.minHeightMm > zoneHeightMm + 0.5) {
    return `Compartiment trop bas (min ${formatCmUp(model.minHeightMm)})`;
  }
  return undefined;
}

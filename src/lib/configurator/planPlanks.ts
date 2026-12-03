import { stringToPanelId, type Zone } from '@/components/configurator/ZoneEditor/types';
import { PANEL_THICKNESS_MM } from './constraints';
import { verticalPlankCount } from './zoneBounds';
import { horizontalGapAt } from './zoneStats';

// Planches cotées sur le plan 2D (épaisseur en mm) : les quatre côtés du meuble, les cloisons entre colonnes et les
// étagères entre niveaux. Mêmes planches, même épaisseur que celles que getZoneInteriorSizeMm déduit des cases :
// la somme des cotes du plan reste juste.

export const PLANK_THICKNESS_MM = PANEL_THICKNESS_MM;

export type PerimeterSide = 'left' | 'right' | 'top' | 'bottom';

const PERIMETER_SIDES: readonly string[] = ['left', 'right', 'top', 'bottom'];

// Nombre de planches entre l'enfant `index` et le suivant d'une division, chacune de PLANK_THICKNESS_MM : 2 pour la
// cloison double entre deux caissons (division verticale à la racine), 1 pour une cloison ou une étagère, 0 quand il
// n'y en a pas (deux tiroirs voisins coulissent sans planche entre eux, sauf si le client la garde)
export function separatorPlankCount(zone: Zone, index: number): 0 | 1 | 2 {
  if (zone.type === 'horizontal') return horizontalGapAt(zone, index, PLANK_THICKNESS_MM) > 0 ? 1 : 0;
  return verticalPlankCount(zone);
}

// Côtés du meuble dont une planche a été retirée avec l'outil 3D (« panel-left-0 », « panel-top-1 »…). Un côté
// en partie retiré n'est plus coté : mieux vaut ne rien afficher que coter une planche qui manque.
export function removedPerimeterSides(deletedPanelIds?: ReadonlySet<string>): Set<PerimeterSide> {
  const removed = new Set<PerimeterSide>();
  deletedPanelIds?.forEach((id) => {
    const panel = stringToPanelId(id);
    if (panel && PERIMETER_SIDES.includes(panel.type)) removed.add(panel.type as PerimeterSide);
  });
  return removed;
}

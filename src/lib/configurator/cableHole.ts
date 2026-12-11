// Passe-câble : un trou percé dans la plaque du fond du compartiment (« Trou dans le fond »). Même position que dans
// le fichier d'usinage du générateur (procedure_real.py, bloc « c » : rayon_trou, h_pos et a_back) : au milieu du
// compartiment en largeur, à 50 mm au-dessus de son bas, sur la face avant de la plaque du fond. Les changer là-bas aussi.

export const CABLE_HOLE_RADIUS_M = 0.03;
// Hauteur du centre du trou au-dessus du bas du compartiment
export const CABLE_HOLE_ABOVE_FLOOR_M = 0.05;

// Relief du trou, en z par rapport à la face avant de la plaque du fond (m, vers l'avant). Le disque noir reste à
// la surface : la plaque n'est dessinée que sur 4 mm, reculé davantage il passerait derrière elle et disparaîtrait.
// L'anneau est enfoncé de CABLE_HOLE_RIM_SINK_M dans la plaque pour que le trou paraisse creusé : il n'en ressort que
// du côté avant de son tube.
export const CABLE_HOLE_DISC_Z_M = 0.001;
export const CABLE_HOLE_RIM_TUBE_M = 0.005;
export const CABLE_HOLE_RIM_SINK_M = 0.005;
export const CABLE_HOLE_RIM_Z_M = 0.002 - CABLE_HOLE_RIM_SINK_M;

// Centre du trou dans la scène du meuble (mètres, centrée sur la profondeur, l'arrière vers -z).
// x, y, height : centre et hauteur utile du compartiment. depth : profondeur totale du meuble. backPanelThickness :
// distance du bord arrière réel du meuble à la face avant de la plaque du fond, c'est-à-dire la rainure où elle glisse
// plus son épaisseur : le trou n'est pas au bord arrière du meuble, mais sur la plaque, en retrait.
export function cableHoleCenter({
  x,
  y,
  height,
  depth,
  backPanelThickness,
}: {
  x: number;
  y: number;
  height: number;
  depth: number;
  backPanelThickness: number;
}): [number, number, number] {
  return [x, y - height / 2 + CABLE_HOLE_ABOVE_FLOOR_M, -depth / 2 + backPanelThickness];
}

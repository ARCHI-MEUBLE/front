// Appuis d'un bord arrondi (joue arrondie) quand le meuble est surélevé : le socle bois et les pieds métal du caisson
// s'arrêtent à la largeur intérieure, et la joue arrondie, posée à côté à la même hauteur, flottait. Calculs purs, en
// mètres, dans le repère de la scène : x vers la droite, z vers l'avant (mur du fond en -depth/2).

// Retrait du socle bois sous la face avant et arrière, comme celui du caisson (profondeur d - 2 cm)
export const ROUNDED_PLINTH_INSET = 0.01;
// Distance entre un pied métal et les bords qu'il longe, comme les pieds du caisson
export const ROUNDED_FOOT_INSET = 0.05;

export interface RoundedSide {
  // Bord extérieur (enveloppe déclarée du meuble) et bord intérieur (contre le caisson)
  outerX: number;
  innerX: number;
  // Profondeur du meuble et profondeur de l'arrondi
  furnitureDepth: number;
  roundDepth: number;
}

// Socle bois sous la joue : même profil que la joue, en retrait à l'avant et à l'arrière comme le socle du caisson
export function roundedPlinthProfile({ furnitureDepth, roundDepth }: RoundedSide) {
  return {
    wallZ: -furnitureDepth / 2 + ROUNDED_PLINTH_INSET,
    frontZ: furnitureDepth / 2 - ROUNDED_PLINTH_INSET,
    roundDepth: Math.max(0.001, roundDepth - ROUNDED_PLINTH_INSET),
  };
}

// Contour du plateau vu de dessus, points [x, z] : une seule pièce sur toute la largeur du meuble, bords arrondis
// compris. Côté mur, il est droit ; côté avant, ses angles suivent la courbe des joues arrondies (même centre). Quand
// il avance devant le caisson pour recouvrir les façades (overhangM), la courbe s'allonge d'autant pour finir sur son
// bord avant. Les joues s'arrêtent sous le plateau.
const WORKTOP_ARC_STEPS = 16;

export interface WorktopOutlineInput {
  // Largeur totale du meuble, bords arrondis compris
  declaredWidth: number;
  furnitureDepth: number;
  overhangM: number;
  // Bord arrondi de chaque côté (largeur et profondeur de l'arrondi, m) ; null : angle droit
  left: { width: number; depth: number } | null;
  right: { width: number; depth: number } | null;
}

export function worktopOutline({ declaredWidth, furnitureDepth, overhangM, left, right }: WorktopOutlineInput): [number, number][] {
  const wallZ = -furnitureDepth / 2;
  const frontZ = furnitureDepth / 2 + overhangM;
  // Angle avant d'un côté, parcouru du côté (x extérieur) vers le centre du meuble
  const corner = (outerX: number, rounded: { width: number; depth: number } | null): [number, number][] => {
    if (!rounded || rounded.width <= 0 || rounded.depth <= 0) return [[outerX, frontZ]];
    const towardCenter = outerX < 0 ? 1 : -1;
    const centerX = outerX + towardCenter * rounded.width;
    const centerZ = Math.max(wallZ, furnitureDepth / 2 - rounded.depth);
    const reach = frontZ - centerZ;
    const points: [number, number][] = [];
    for (let k = 0; k <= WORKTOP_ARC_STEPS; k++) {
      const angle = (Math.PI / 2) * (k / WORKTOP_ARC_STEPS);
      points.push([centerX - towardCenter * rounded.width * Math.cos(angle), centerZ + reach * Math.sin(angle)]);
    }
    return points;
  };
  const leftX = -declaredWidth / 2;
  const rightX = declaredWidth / 2;
  return [[leftX, wallZ], [rightX, wallZ], ...corner(rightX, right), ...corner(leftX, left).reverse()];
}

// Deux pieds métal sous la joue : un dans l'angle arrière extérieur, un sous l'arrondi (à 45°, ramené vers le centre
// de l'arrondi pour rester sous la courbe). Positions [x, z].
export function roundedFootPositions({ outerX, innerX, furnitureDepth, roundDepth }: RoundedSide): [number, number][] {
  const towardInner = innerX > outerX ? 1 : -1;
  const width = Math.abs(innerX - outerX);
  const inset = Math.min(ROUNDED_FOOT_INSET, width / 2);
  const back: [number, number] = [outerX + towardInner * inset, -furnitureDepth / 2 + ROUNDED_FOOT_INSET];
  const arcCenterZ = furnitureDepth / 2 - roundDepth;
  const front: [number, number] = [
    innerX - towardInner * Math.SQRT1_2 * Math.max(0, width - inset),
    arcCenterZ + Math.SQRT1_2 * Math.max(0, roundDepth - ROUNDED_FOOT_INSET),
  ];
  return [back, front];
}

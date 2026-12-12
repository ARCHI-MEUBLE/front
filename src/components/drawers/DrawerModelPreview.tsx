import { DRAWER_TUBE_SIZE_MM, DRAWER_WALL_THICKNESS_MM, type DrawerModel } from '@/lib/configurator/drawerModels';

interface DrawerModelPreviewProps {
  model: DrawerModel;
  className?: string;
}

const BOX_COLOR = '#9B9890';
const CAP_COLOR = '#6F6C63';
const FLOOR_COLOR = '#C9C2AE';

// Vignette d'une référence de tiroir : la photo catalogue recadrée (voir DRAWER_MODELS.imageUrl), sinon un dessin
// schématique de la paroi latérale du caisson à l'échelle de sa hauteur réelle (même repli que HandleModelPreview).
export function DrawerModelPreview({ model, className = '' }: DrawerModelPreviewProps) {
  if (model.imageUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- vignette recadrée, taille fixe
      <img src={model.imageUrl} alt={model.name} className={`h-full w-full object-cover ${className}`} loading="lazy" />
    );
  }

  // Hauteur dessinée : proportionnelle à la hauteur réelle (68,5 à 192 mm), entre 18 et 56 px
  const wallHeight = Math.max(18, Math.min(56, (model.sideHeightMm / 192) * 56));
  const floorY = 82;
  const wallX = 35;
  const wallWidth = 30;

  // Plaque basse (toujours la même) + plaque haute (ce qui distingue cap/cover/tube) ; 'solid' n'a qu'une
  // seule plaque, voir AnimatedDrawers.tsx (LOWER_PLATE_RATIO) pour la même logique côté 3D.
  const hasUpperPlate = model.topStyle === 'cap' || model.topStyle === 'cover' || model.topStyle === 'tube';
  const lowerHeight = hasUpperPlate ? wallHeight * 0.6 : wallHeight;
  const upperHeight = wallHeight - lowerHeight;
  const lowerPlate = <rect x={wallX} y={floorY - lowerHeight} width={wallWidth} height={lowerHeight} fill={BOX_COLOR} />;

  let upperPlate: React.ReactNode = null;
  if (model.topStyle === 'cap') {
    // Alu à l'avant et à l'arrière (sens de la profondeur), verre fumé au milieu - pas empilés en hauteur
    const edge = Math.max(2, wallWidth * 0.25);
    const glassWidth = Math.max(wallWidth - edge * 2, 1);
    upperPlate = (
      <>
        <rect x={wallX} y={floorY - wallHeight} width={edge} height={upperHeight} fill={CAP_COLOR} />
        <rect x={wallX + edge} y={floorY - wallHeight} width={glassWidth} height={upperHeight} fill="#54585E" opacity="0.55" />
        <rect x={wallX + edge + glassWidth} y={floorY - wallHeight} width={edge} height={upperHeight} fill={CAP_COLOR} />
      </>
    );
  } else if (model.topStyle === 'cover') {
    upperPlate = <rect x={wallX} y={floorY - wallHeight} width={wallWidth} height={upperHeight} fill={BOX_COLOR} />;
  } else if (model.topStyle === 'tube') {
    // Tube : moitié moins épais que la paroi et de la hauteur de son épaisseur réelle (voir DRAWER_TUBE_SIZE_MM), à l'échelle
    // de la hauteur dessinée ; collé du côté intérieur de la paroi (à droite sur ce dessin), comme dans la vue 3D
    const tubeWidth = (DRAWER_TUBE_SIZE_MM.width / DRAWER_WALL_THICKNESS_MM) * wallWidth;
    const tubeHeight = Math.min((DRAWER_TUBE_SIZE_MM.height / 192) * 56, upperHeight);
    upperPlate = <rect x={wallX + wallWidth - tubeWidth} y={floorY - wallHeight} width={tubeWidth} height={tubeHeight} fill={BOX_COLOR} stroke={CAP_COLOR} strokeWidth="1" />;
  }
  const wall = (
    <>
      {lowerPlate}
      {upperPlate}
    </>
  );

  return (
    <svg viewBox="0 0 100 100" className={`h-full w-full ${className}`} role="img" aria-label={model.name}>
      <rect x="0" y="0" width="100" height="100" fill="#F4F0E8" />
      <rect x="8" y="8" width="84" height="84" fill="#EAE3D6" stroke="black" strokeOpacity="0.08" />
      <rect x="20" y={floorY} width="60" height="4" fill={FLOOR_COLOR} />
      {wall}
    </svg>
  );
}

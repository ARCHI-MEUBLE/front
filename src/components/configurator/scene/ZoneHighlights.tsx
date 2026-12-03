import { useMemo } from 'react';
import { Line } from '@react-three/drei';
import type { Zone } from '@/components/configurator/ZoneEditor/types';
import { findZoneById } from '@/lib/configurator/zoneStats';
import { getZoneBox, type Box, type FurnitureLayout, type Vec3 } from '@/lib/configurator/zoneBounds';

// Hex et non jeton am-* : Three.js ne lit pas les variables CSS (navy de la palette). Les espaces ouverts
// gardent la même couleur : le bordeaux est réservé aux planches retirées (StructuralElements.tsx)
const SELECTED_COLOR = '#3B3E58';
// Repli quand la structure est trop proche du bleu marine ci-dessus (contraste insuffisant)
const SELECTED_COLOR_FALLBACK = '#FFFFFF';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const int = parseInt(full, 16) || 0;
  return [(int >> 16) & 255, (int >> 8) & 255, int & 255];
}

// Luminance relative WCAG : sert à estimer le contraste entre le contour de sélection et la structure
function relativeLuminance([r, g, b]: [number, number, number]): number {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const [lr, lg, lb] = [toLinear(r), toLinear(g), toLinear(b)];
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexToRgb(hexA));
  const lumB = relativeLuminance(hexToRgb(hexB));
  const [lighter, darker] = lumA > lumB ? [lumA, lumB] : [lumB, lumA];
  return (lighter + 0.05) / (darker + 0.05);
}

// Sous ce seuil, le bleu marine se fond trop dans une structure bleue : on bascule en blanc
const MIN_CONTRAST = 2.2;

// Les 12 arêtes d'un pavé centré sur l'origine, en segments de deux points
function boxEdges([sx, sy, sz]: Vec3): Vec3[] {
  const x = sx / 2;
  const y = sy / 2;
  const z = sz / 2;
  const edges: [Vec3, Vec3][] = [];
  for (const py of [-y, y]) {
    edges.push([[-x, py, -z], [x, py, -z]], [[x, py, -z], [x, py, z]], [[x, py, z], [-x, py, z]], [[-x, py, z], [-x, py, -z]]);
  }
  for (const px of [-x, x]) {
    for (const pz of [-z, z]) edges.push([[px, -y, pz], [px, y, pz]]);
  }
  return edges.flat();
}

interface OutlineProps {
  box: Box;
  color: string;
  // Voile coloré sur la zone (0 : aucun)
  tint: number;
  // « neighbor » : compartiment voisin de la sélection, que l'on peut y ajouter via son bouton « + »
  emphasis: 'selected' | 'hover' | 'neighbor';
}

// Contour épais et voile léger d'une zone. Le contour reste visible, plus discret, à travers un tiroir
// sorti ou une porte ouverte : la zone choisie ne « disparaît » jamais derrière une façade.
function ZoneOutline({ box, color, tint, emphasis }: OutlineProps) {
  const sx = box.size[0] + 0.006;
  const sy = box.size[1] + 0.006;
  const sz = box.size[2] + 0.006;
  const edges = useMemo(() => boxEdges([sx, sy, sz]), [sx, sy, sz]);
  const selected = emphasis === 'selected';
  // Pointillés : l'ajout possible se distingue d'un compartiment déjà choisi (trait plein)
  const dash = emphasis === 'neighbor' ? { dashed: true, dashSize: 0.04, gapSize: 0.03 } : {};
  // Diagonale sur la face avant, visible uniquement pour la sélection : distingue un casier choisi
  // d'un simple survol/voisin au premier coup d'œil, même quand une porte ou un tiroir le masque
  // (depthTest désactivé plus bas, comme le voile et le contour, pour rester visible à travers la façade)
  const diagonal = useMemo<Vec3[]>(() => [
    [-sx / 2, -sy / 2, sz / 2],
    [sx / 2, sy / 2, sz / 2],
  ], [sx, sy, sz]);

  return (
    <group position={box.center}>
      {tint > 0 && (
        <mesh raycast={() => null} renderOrder={20}>
          <boxGeometry args={[sx, sy, sz]} />
          <meshBasicMaterial color={color} transparent opacity={tint} depthWrite={false} depthTest={false} toneMapped={false} />
        </mesh>
      )}
      <Line
        points={edges}
        segments
        color={color}
        lineWidth={selected ? 2.6 : 1.8}
        transparent
        opacity={selected ? 1 : 0.85}
        depthTest={false}
        toneMapped={false}
        renderOrder={21}
        raycast={() => null}
        {...dash}
      />
      <Line
        points={edges}
        segments
        color={color}
        lineWidth={selected ? 2 : 1.4}
        transparent
        opacity={selected ? 0.35 : 0.22}
        depthTest={false}
        toneMapped={false}
        renderOrder={22}
        raycast={() => null}
      />
      {selected && (
        <Line
          points={diagonal}
          color={color}
          lineWidth={1.8}
          transparent
          opacity={0.8}
          depthTest={false}
          toneMapped={false}
          renderOrder={23}
          raycast={() => null}
        />
      )}
    </group>
  );
}

interface ZoneHighlightsProps {
  rootZone: Zone | null;
  layout: FurnitureLayout;
  selectedZoneIds: string[];
  neighborZoneIds?: string[];
  hoveredZoneId: string | null;
  // Faux : la zone choisie n'est soulignée que par son contour (choix des couleurs : le voile les fausserait)
  selectionTint: boolean;
  // Couleur hex de la structure : sert à basculer le contour en blanc si le marine s'y fond trop
  structureColor?: string | null;
}

export function ZoneHighlights({ rootZone, layout, selectedZoneIds, neighborZoneIds = [], hoveredZoneId, selectionTint, structureColor }: ZoneHighlightsProps) {
  if (!rootZone) return null;

  const highlightColor = structureColor && contrastRatio(SELECTED_COLOR, structureColor) < MIN_CONTRAST
    ? SELECTED_COLOR_FALLBACK
    : SELECTED_COLOR;

  const outlines: React.ReactNode[] = [];

  const add = (zoneId: string, emphasis: OutlineProps['emphasis']) => {
    const zone = findZoneById(rootZone, zoneId);
    const box = getZoneBox(rootZone, zoneId, layout);
    if (!zone || !box) return;

    const isGroup = zone.type !== 'leaf' && !!zone.children?.length;
    // Un groupe couvre beaucoup de place : son contour suffit, le voile reste très léger
    const baseTint = emphasis === 'selected' ? (selectionTint ? 0.28 : 0) : emphasis === 'neighbor' ? 0.08 : 0.12;
    outlines.push(
      <ZoneOutline
        key={`${emphasis}-${zoneId}`}
        box={box}
        color={highlightColor}
        tint={isGroup ? baseTint * 0.4 : baseTint}
        emphasis={emphasis}
      />
    );
  };

  selectedZoneIds.forEach((id) => add(id, 'selected'));
  neighborZoneIds.filter((id) => id !== hoveredZoneId).forEach((id) => add(id, 'neighbor'));
  if (hoveredZoneId && !selectedZoneIds.includes(hoveredZoneId)) add(hoveredZoneId, 'hover');

  return <group>{outlines}</group>;
}

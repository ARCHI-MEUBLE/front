import { useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { ScreenHtml } from './ScreenHtml';
import type { Zone } from '@/components/configurator/ZoneEditor/types';
import { getZoneBox, type FurnitureLayout } from '@/lib/configurator/zoneBounds';

// Sous cette taille à l'écran (px, plus petit côté de la case) le bouton ne tient plus dans la case : on le masque
const MIN_CELL_PX = 44;

const start = new THREE.Vector3();
const end = new THREE.Vector3();

type Variant = 'add' | 'remove';

const VARIANTS: Record<Variant, { glyph: string; label: string; className: string }> = {
  add: {
    glyph: '+',
    label: 'Ajouter ce compartiment à la sélection',
    className: 'bg-am-navy text-white ring-white',
  },
  // Inversé : le compartiment est déjà dans la sélection, le bouton l'en retire
  remove: {
    glyph: '−',
    label: 'Retirer ce compartiment de la sélection',
    className: 'bg-white text-am-navy ring-am-navy',
  },
};

interface ButtonProps {
  rootZone: Zone;
  zoneId: string;
  layout: FurnitureLayout;
  variant: Variant;
  onClick: (zoneId: string) => void;
}

function SelectionButton({ rootZone, zoneId, layout, variant, onClick }: ButtonProps) {
  const { glyph, label, className } = VARIANTS[variant];
  const box = useMemo(() => getZoneBox(rootZone, zoneId, layout), [rootZone, zoneId, layout]);
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const [fits, setFits] = useState(true);
  const fitsRef = useRef(true);

  // Taille de la case à l'écran : le bouton garde une taille fixe, il faut donc vérifier qu'il tient dedans
  useFrame(() => {
    if (!box) return;
    const [cx, cy] = box.center;
    const z = layout.depth / 2;
    const screenLength = (a: [number, number, number], b: [number, number, number]) => {
      start.set(...a).project(camera);
      end.set(...b).project(camera);
      return Math.hypot(((end.x - start.x) * size.width) / 2, ((end.y - start.y) * size.height) / 2);
    };
    const widthPx = screenLength([cx - box.size[0] / 2, cy, z], [cx + box.size[0] / 2, cy, z]);
    const heightPx = screenLength([cx, cy - box.size[1] / 2, z], [cx, cy + box.size[1] / 2, z]);
    const next = Math.min(widthPx, heightPx) >= MIN_CELL_PX;
    if (next !== fitsRef.current) {
      fitsRef.current = next;
      setFits(next);
    }
  });

  if (!box) return null;

  // Ce bouton vit dans le DOM, au-dessus du canvas : on arrête ces événements pour que le clic ne soit pas
  // aussi pris par la scène 3D (il resélectionnerait la case seule au lieu d'ajuster la sélection)
  const stop = (event: { stopPropagation: () => void }) => event.stopPropagation();

  return (
    <ScreenHtml
      position={[box.center[0], box.center[1], layout.depth / 2]}
      center
      // Sous les boutons de la page (z-20) mais au-dessus de la scène
      zIndexRange={[10, 0]}
    >
      {fits && (
        <button
          type="button"
          aria-label={label}
          title={label}
          onPointerDown={stop}
          onPointerUp={stop}
          onClick={(event) => {
            event.stopPropagation();
            onClick(zoneId);
          }}
          className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-lg font-semibold leading-none shadow-lg ring-2 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-4 ${className}`}
        >
          {glyph}
        </button>
      )}
    </ScreenHtml>
  );
}

interface SelectionButtonsProps {
  rootZone: Zone | null;
  layout: FurnitureLayout;
  // Compartiments voisins de la sélection : « + » pour les y ajouter
  neighborZoneIds: string[];
  onAdd?: (zoneId: string) => void;
  // Compartiments de la sélection que l'on peut en retirer : « − »
  removableZoneIds: string[];
  onRemove?: (zoneId: string) => void;
}

// Boutons posés au centre des compartiments de l'étape Portes : « + » sur les voisins de la sélection,
// « − » sur les compartiments choisis
export function SelectionButtons({ rootZone, layout, neighborZoneIds, onAdd, removableZoneIds, onRemove }: SelectionButtonsProps) {
  if (!rootZone) return null;
  return (
    <>
      {onAdd && neighborZoneIds.map((id) => (
        <SelectionButton key={`add-${id}`} rootZone={rootZone} zoneId={id} layout={layout} variant="add" onClick={onAdd} />
      ))}
      {onRemove && removableZoneIds.map((id) => (
        <SelectionButton key={`remove-${id}`} rootZone={rootZone} zoneId={id} layout={layout} variant="remove" onClick={onRemove} />
      ))}
    </>
  );
}

import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { applyGrainUVs } from './panelGeometry';
import { TexturedMaterial } from './TexturedMaterial';

interface WorktopPanelProps {
  // Contour vu de dessus, points [x, z] dans le repère de la scène (voir worktopOutline dans roundedBase.ts)
  outline: [number, number][];
  bottomY: number;
  thickness: number;
  hexColor: string;
  imageUrl?: string | null;
}

// Plateau de meuble : son contour extrudé sur son épaisseur, d'une seule pièce même quand ses angles avant suivent des
// bords arrondis. Le bois est posé comme sur les autres panneaux : fil dans la plus grande dimension, à l'échelle réelle.
export function WorktopPanel({ outline, bottomY, thickness, hexColor, imageUrl }: WorktopPanelProps) {
  const geometry = useMemo(() => {
    // Forme dans le plan (x, -z), extrudée vers +z puis couchée d'un quart de tour : elle monte vers +y et ses
    // points retombent sur leurs (x, z)
    const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)));
    const extruded = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
    extruded.rotateX(-Math.PI / 2);
    const xs = outline.map(([x]) => x);
    const zs = outline.map(([, z]) => z);
    const size: [number, number, number] = [Math.max(...xs) - Math.min(...xs), thickness, Math.max(...zs) - Math.min(...zs)];
    applyGrainUVs(extruded, size, 'length');
    return extruded;
  }, [outline, thickness]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <mesh geometry={geometry} position={[0, bottomY, 0]} castShadow receiveShadow>
      <TexturedMaterial hexColor={hexColor} imageUrl={imageUrl} realScale />
    </mesh>
  );
}

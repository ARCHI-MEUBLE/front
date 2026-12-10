import { useEffect, useMemo } from 'react';
import * as THREE from 'three';

// Sens du fil du bois sur un panneau :
// - 'length' : dans la longueur du panneau (dessus, étagères, montants, fond…) ; un panneau carré prend le fil vertical
// - 'vertical' : portes (battantes et coulissantes) et fond. Le fond est découpé par compartiment : dans la longueur,
//   un morceau bas et large prenait le fil horizontal à côté d'un morceau haut au fil vertical
//   (fond de dressing sous une penderie)
// - 'horizontal' : façades de tiroirs
export type Grain = 'length' | 'vertical' | 'horizontal';

// Longueur de bois (m) que couvre une image d'échantillon, dans le sens du fil. Le fil des images est horizontal.
// À l'échelle réelle, un même bois a le même grain sur une petite façade et sur un dessus de 2,80 m.
export const WOOD_TILE_M = 1.2;

type Axis = 0 | 1 | 2;

// Axe du fil : x pour 'horizontal', y pour 'vertical', le plus long du panneau pour 'length' (y à égalité)
export function grainAxis(size: readonly [number, number, number], grain: Grain): Axis {
  if (grain === 'vertical') return 1;
  if (grain === 'horizontal') return 0;
  const longest = Math.max(size[0], size[1], size[2]);
  if (size[1] >= longest - 1e-6) return 1;
  return size[0] >= size[2] ? 0 : 2;
}

// Coordonnées de texture en mètres : u suit le fil, v la travée. Sur les chants où le fil arrive de face
// (bois de bout), u suit le plus grand côté de la face.
export function applyGrainUVs(geometry: THREE.BufferGeometry, size: readonly [number, number, number], grain: Grain) {
  const axis = grainAxis(size, grain);
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const uv = geometry.getAttribute('uv');
  const p = [0, 0, 0];
  const n = [0, 0, 0];
  for (let i = 0; i < position.count; i++) {
    p[0] = position.getX(i); p[1] = position.getY(i); p[2] = position.getZ(i);
    n[0] = Math.abs(normal.getX(i)); n[1] = Math.abs(normal.getY(i)); n[2] = Math.abs(normal.getZ(i));
    const facing = (n[0] >= n[1] && n[0] >= n[2] ? 0 : n[1] >= n[2] ? 1 : 2) as Axis;
    const inPlane = ([0, 1, 2] as Axis[]).filter((a) => a !== facing);
    const uAxis = axis !== facing ? axis : size[inPlane[0]] >= size[inPlane[1]] ? inPlane[0] : inPlane[1];
    const vAxis = inPlane[0] === uAxis ? inPlane[1] : inPlane[0];
    uv.setXY(i, p[uAxis] / WOOD_TILE_M, p[vAxis] / WOOD_TILE_M);
  }
  uv.needsUpdate = true;
}

// Panneau (pavé) dont le bois est posé dans le bon sens et à l'échelle réelle. À associer à
// <TexturedMaterial realScale /> : la texture ne s'étire plus sur la face, elle se répète.
export function PanelGeometry({ args, grain = 'length' }: { args: [number, number, number]; grain?: Grain }) {
  const [w, h, d] = args;
  const geometry = useMemo(() => {
    const box = new THREE.BoxGeometry(w, h, d);
    applyGrainUVs(box, [w, h, d], grain);
    return box;
  }, [w, h, d, grain]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <primitive object={geometry} attach="geometry" />;
}

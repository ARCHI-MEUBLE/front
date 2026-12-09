import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { WOOD_TILE_M, applyGrainUVs, grainAxis } from './panelGeometry';

// Coordonnées de texture de la face dont la normale est `normal`
function faceUVs(size: [number, number, number], grain: 'length' | 'vertical' | 'horizontal', normal: [number, number, number]) {
  const box = new THREE.BoxGeometry(...size);
  applyGrainUVs(box, size, grain);
  const n = box.getAttribute('normal');
  const uv = box.getAttribute('uv');
  const out: [number, number][] = [];
  for (let i = 0; i < n.count; i++) {
    if (n.getX(i) === normal[0] && n.getY(i) === normal[1] && n.getZ(i) === normal[2]) out.push([uv.getX(i), uv.getY(i)]);
  }
  const span = (k: 0 | 1) => Math.max(...out.map((p) => p[k])) - Math.min(...out.map((p) => p[k]));
  return { u: span(0), v: span(1) };
}

describe('grainAxis', () => {
  it('follows the length of the panel', () => {
    expect(grainAxis([2.4, 0.019, 0.5], 'length')).toBe(0); // dessus, étagère : fil horizontal
    expect(grainAxis([0.019, 2.0, 0.5], 'length')).toBe(1); // montant : fil vertical
    expect(grainAxis([0.019, 0.3, 0.5], 'length')).toBe(2); // petite joue plus profonde que haute : fil en profondeur
  });

  it('takes the vertical grain when the panel is square', () => {
    expect(grainAxis([0.6, 0.6, 0.019], 'length')).toBe(1);
  });

  it('keeps doors vertical and drawer fronts horizontal, whatever their shape', () => {
    expect(grainAxis([0.6, 0.3, 0.018], 'vertical')).toBe(1);
    expect(grainAxis([0.4, 0.8, 0.02], 'horizontal')).toBe(0);
  });
});

describe('applyGrainUVs', () => {
  it('lays the grain along a shelf, at real scale', () => {
    // Fil de l'image = u ; une image couvre WOOD_TILE_M dans le sens du fil
    const top = faceUVs([2.4, 0.019, 0.5], 'length', [0, 1, 0]);
    expect(top.u).toBeCloseTo(2.4 / WOOD_TILE_M);
    expect(top.v).toBeCloseTo(0.5 / WOOD_TILE_M);
    const front = faceUVs([2.4, 0.019, 0.5], 'length', [0, 0, 1]);
    expect(front.u).toBeCloseTo(2.4 / WOOD_TILE_M);
  });

  it('runs the grain up a door', () => {
    const face = faceUVs([0.5, 1.8, 0.018], 'vertical', [0, 0, 1]);
    expect(face.u).toBeCloseTo(1.8 / WOOD_TILE_M);
    expect(face.v).toBeCloseTo(0.5 / WOOD_TILE_M);
  });

  it('gives the same grain size to a small and a large panel', () => {
    const small = faceUVs([0.4, 0.2, 0.02], 'horizontal', [0, 0, 1]);
    const large = faceUVs([1.2, 0.2, 0.02], 'horizontal', [0, 0, 1]);
    expect(large.u / small.u).toBeCloseTo(3);
  });
});

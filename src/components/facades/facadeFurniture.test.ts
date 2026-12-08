import { describe, expect, it } from 'vitest';
import type { HingeConfig } from '@/types/facade';
import { exampleFurniture, hingeLayout, rotateWithDoor } from './facadeFurniture';

const facade = (hinges: Partial<HingeConfig>) => ({
  width: 600,
  height: 800,
  depth: 19,
  hinges: { type: 'hole-with-applied-hinge', count: 2, direction: 'right', ...hinges } as HingeConfig,
});

describe('exampleFurniture', () => {
  it('puts an overlay facade in front of a cabinet of its own size', () => {
    const furniture = exampleFurniture(facade({}));
    expect(furniture.width).toBeCloseTo(0.6);
    expect(furniture.height).toBeCloseTo(0.8);
    expect(furniture.facades).toEqual([{ x: 0, mirrored: false }]);
    // Le caisson est entièrement derrière la façade
    expect(Math.max(...furniture.boards.map((board) => board.position[2] + board.size[2] / 2))).toBeLessThan(-0.0095);
  });

  it('frames an inset facade, flush with the front of the cabinet', () => {
    const furniture = exampleFurniture(facade({ type: 'hole-with-integrated-hinge' }));
    expect(furniture.width).toBeCloseTo(0.6 + 2 * 0.022);
    expect(furniture.bottom).toBeCloseTo(-(0.8 + 2 * 0.022) / 2);
    expect(Math.max(...furniture.boards.map((board) => board.position[2] + board.size[2] / 2))).toBeCloseTo(0.0095);
  });

  it('pairs twin doors on a central upright, the configured one keeping its hinges in the middle', () => {
    const right = exampleFurniture(facade({ type: 'hole-with-twin-hinge', direction: 'right' }));
    expect(right.width).toBeCloseTo(1.203);
    expect(right.boards).toHaveLength(6);
    expect(right.facades[0].x).toBeLessThan(0);
    expect(right.facades[1]).toEqual({ x: -right.facades[0].x, mirrored: true });

    const left = exampleFurniture(facade({ type: 'hole-with-twin-hinge', direction: 'left' }));
    expect(left.facades[0].x).toBeGreaterThan(0);
  });

  it('places the hinge plates on the inner face of the side panel or of the central upright', () => {
    expect(exampleFurniture(facade({})).hingeMountOffset).toBeCloseTo(0.3 - 0.019, 4);
    expect(exampleFurniture(facade({ type: 'hole-with-integrated-hinge' })).hingeMountOffset).toBeCloseTo(0.303, 4);
    const twin = exampleFurniture(facade({ type: 'hole-with-twin-hinge', direction: 'right' }));
    // Face gauche du montant central (centré sur 0), vue depuis le centre de la porte de gauche
    expect(twin.facades[0].x + twin.hingeMountOffset).toBeCloseTo(-0.019 / 2, 4);
  });

  it('shows a facade without hinges as an overlay door', () => {
    expect(exampleFurniture(facade({ type: 'no-hole-no-hinge' })).width).toBeCloseTo(0.6);
  });
});

describe('hingeLayout', () => {
  const overlay = exampleFurniture(facade({}));

  it('keeps the hinge inside the cabinet, behind the door, on the hinge side', () => {
    const right = hingeLayout(600, 19, 'right', overlay.hingeMountOffset);
    expect(right.side).toBe(1);
    expect(right.knuckle.x).toBeGreaterThan(0);
    expect(right.knuckle.x).toBeLessThan(overlay.hingeMountOffset);
    expect(right.knuckle.z).toBeLessThan(-0.0095);
    expect(right.plate.z).toBeLessThan(right.knuckle.z);

    const left = hingeLayout(600, 19, 'left', overlay.hingeMountOffset);
    expect(left.knuckle.x).toBeCloseTo(-right.knuckle.x);
  });

  it('moves the knuckle with the door, at a constant distance from its axis', () => {
    const layout = hingeLayout(600, 19, 'right', overlay.hingeMountOffset);
    const closed = rotateWithDoor(layout, layout.knuckle, 0);
    expect(closed.x).toBeCloseTo(layout.knuckle.x, 9);
    expect(closed.z).toBeCloseTo(layout.knuckle.z, 9);
    const distance = (point: { x: number; z: number }) => Math.hypot(point.x - layout.pivot.x, point.z - layout.pivot.z);
    const open = rotateWithDoor(layout, layout.knuckle, Math.PI * 0.39);
    expect(distance(open)).toBeCloseTo(distance(layout.knuckle));
    // Porte ouverte : l'articulation passe devant le meuble, toujours en deçà du flanc
    expect(open.z).toBeGreaterThan(0);
    expect(open.x).toBeLessThan(overlay.hingeMountOffset);
  });
});

import { describe, expect, it } from 'vitest';
import type { FacadeConfig } from '@/types/facade';
import { EMPTY_FACADE_SETTINGS, NO_HINGE } from './facadePricing';
import { HINGE_HOLES_NAME, hingeHolePositions, recommendedHingeCount, withHingeHoles } from './facadeHinges';

const config: FacadeConfig = {
  width: 600,
  height: 1000,
  depth: 19,
  material: { id: 1, name: 'Blanc', color_hex: '#fff', price_modifier: 0, price_per_m2: 0, is_active: true },
  hinges: { type: 'hole-with-applied-hinge', count: 3, direction: 'right' },
  drillings: [],
};

describe('recommendedHingeCount', () => {
  it('follows the height of the door', () => {
    expect(recommendedHingeCount(600)).toBe(2);
    expect(recommendedHingeCount(900)).toBe(2);
    expect(recommendedHingeCount(1200)).toBe(3);
    expect(recommendedHingeCount(1800)).toBe(4);
    expect(recommendedHingeCount(2300)).toBe(5);
  });
});

describe('hingeHolePositions', () => {
  it('puts the first and last holes at the margin and spreads the others', () => {
    const holes = hingeHolePositions(3, 'left', 1000, 150, 35);
    expect(holes.map((hole) => hole.y)).toEqual([15, 50, 85]);
    expect(holes.every((hole) => hole.x === 5 && hole.diameter === 35)).toBe(true);
  });

  it('keeps the holes in order on a door too short for the margin', () => {
    const ys = hingeHolePositions(2, 'right', 200, 150, 26).map((hole) => hole.y);
    expect(ys[0]).toBeLessThan(ys[1]);
    expect(ys[0]).toBeGreaterThan(0);
    expect(ys[1]).toBeLessThan(100);
  });
});

describe('withHingeHoles', () => {
  it('adds one hole per hinge on the hinge side, with the default margin and diameter', () => {
    const holes = withHingeHoles(config, EMPTY_FACADE_SETTINGS).drillings;
    expect(holes).toHaveLength(3);
    expect(holes.every((hole) => hole.typeName === HINGE_HOLES_NAME && hole.x === 95 && hole.diameter === 26)).toBe(true);
    expect(holes[0].y).toBe(15);
  });

  it('moves the holes when the height changes, and removes them without hinges', () => {
    const taller = withHingeHoles({ ...config, height: 1500 }, EMPTY_FACADE_SETTINGS).drillings;
    expect(taller[0].y).toBe(10);
    expect(withHingeHoles({ ...config, hinges: { ...config.hinges, type: NO_HINGE } }, EMPTY_FACADE_SETTINGS).drillings).toEqual([]);
  });

  it('keeps the other drillings', () => {
    const custom = { id: 'custom', type: 'circular', typeName: 'Passe-câble', drilling_type_id: 4, x: 50, y: 50, price: 5 };
    const drillings = withHingeHoles({ ...config, drillings: [custom] }, EMPTY_FACADE_SETTINGS).drillings;
    expect(drillings[0]).toBe(custom);
    expect(drillings).toHaveLength(4);
  });
});

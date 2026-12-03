import { describe, expect, it } from 'vitest';
import type { Zone } from '@/components/configurator/ZoneEditor/types';
import { PLANK_THICKNESS_MM, removedPerimeterSides, separatorPlankCount } from './planPlanks';
import { getZoneInteriorSizeMm } from './zoneBounds';

const leaf = (id: string, content: Zone['content'] = 'empty'): Zone => ({ id, type: 'leaf', content });

describe('separatorPlankCount', () => {
  it('has a double panel between caissons (vertical division at the root)', () => {
    const caissons: Zone = { id: 'root', type: 'vertical', children: [leaf('a'), leaf('b')] };
    expect(PLANK_THICKNESS_MM).toBe(19);
    expect(separatorPlankCount(caissons, 0)).toBe(2);
  });

  it('has a single panel for a partition inside a caisson and for a shelf', () => {
    const partition: Zone = { id: 'root-0', type: 'vertical', children: [leaf('a'), leaf('b')] };
    const shelves: Zone = { id: 'root', type: 'horizontal', children: [leaf('a'), leaf('b')] };
    expect(separatorPlankCount(partition, 0)).toBe(1);
    expect(separatorPlankCount(shelves, 0)).toBe(1);
  });

  it('has no plank between two neighbouring drawers, unless the customer keeps it', () => {
    const drawers: Zone = {
      id: 'root',
      type: 'horizontal',
      children: [leaf('a', 'drawer'), leaf('b', 'push_drawer'), leaf('c')],
    };
    expect(separatorPlankCount(drawers, 0)).toBe(0);
    // Entre un tiroir et un autre niveau, la planche reste
    expect(separatorPlankCount(drawers, 1)).toBe(1);
    expect(separatorPlankCount({ ...drawers, keepDividers: true }, 0)).toBe(1);
  });

  it('agrees with the thickness taken off the cells, so the dimensions still add up', () => {
    const width = 1500;
    const caissons: Zone = { id: 'root', type: 'vertical', children: [leaf('a'), leaf('b'), leaf('c')] };
    const nested: Zone = {
      id: 'root',
      type: 'vertical',
      splitRatio: 50,
      children: [leaf('a'), { id: 'g', type: 'vertical', children: [leaf('g0'), leaf('g1'), leaf('g2')] }],
    };
    const total = (root: Zone, ids: string[], separators: Array<[Zone, number]>) =>
      ids.reduce((sum, id) => sum + getZoneInteriorSizeMm(root, id, width, 730, false)!.width, 0) +
      2 * PLANK_THICKNESS_MM + // les deux côtés
      separators.reduce((sum, [zone, index]) => sum + separatorPlankCount(zone, index) * PLANK_THICKNESS_MM, 0);

    expect(total(caissons, ['a', 'b', 'c'], [[caissons, 0], [caissons, 1]])).toBeCloseTo(width, 6);

    const group = nested.children![1];
    expect(total(nested, ['a', 'g0', 'g1', 'g2'], [[nested, 0], [group, 0], [group, 1]])).toBeCloseTo(width, 6);
  });
});

describe('removedPerimeterSides', () => {
  it('lists the sides of the furniture whose panel was removed in 3D, and nothing else', () => {
    const removed = removedPerimeterSides(new Set(['panel-left-0', 'panel-top-1', 'panel-back-c1-', 'separator-h-h0-0']));
    expect([...removed].sort()).toEqual(['left', 'top']);
  });

  it('is empty without any removed panel', () => {
    expect(removedPerimeterSides(undefined).size).toBe(0);
    expect(removedPerimeterSides(new Set()).size).toBe(0);
  });
});

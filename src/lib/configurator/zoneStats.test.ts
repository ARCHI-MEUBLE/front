import { describe, expect, it } from 'vitest';
import {
  canKeepDividers,
  computeZoneStats,
  drawerPairs,
  findParentZone,
  getZoneFacade,
  getZoneSize,
  hasDividerBetween,
  horizontalGapAt,
  isPushContent,
  listLeafZones,
  totalHorizontalGap,
} from './zoneStats';
import type { Zone } from '@/components/configurator/ZoneEditor/types';

function leaf(id: string, extra: Partial<Zone> = {}): Zone {
  return { id, type: 'leaf', content: 'empty', ...extra };
}

describe('computeZoneStats', () => {
  it('counts a single empty zone as one compartment', () => {
    expect(computeZoneStats(leaf('root'))).toEqual({
      compartments: 1,
      doors: 0,
      drawers: 0,
      niches: 0,
      lights: 0,
      cableHoles: 0,
      movableShelves: 0,
      dressings: 0,
    });
  });

  it('counts doors, drawers and accessories across the tree', () => {
    const root: Zone = {
      id: 'root',
      type: 'vertical',
      children: [
        leaf('a', { content: 'door_double', hasLight: true }),
        {
          id: 'b',
          type: 'horizontal',
          children: [
            leaf('b-0', { content: 'drawer' }),
            leaf('b-1', { content: 'push_drawer', hasCableHole: true }),
            leaf('b-2', { content: 'shelf', hasDressing: true }),
          ],
        },
        leaf('c', { content: 'mirror_door' }),
      ],
    };

    expect(computeZoneStats(root)).toEqual({
      compartments: 5,
      doors: 3,
      drawers: 2,
      niches: 0,
      lights: 1,
      cableHoles: 1,
      movableShelves: 0,
      dressings: 1,
    });
  });

  it('counts the mobile shelves, never one that has no plank under it', () => {
    const root: Zone = {
      id: 'root',
      type: 'horizontal',
      children: [
        leaf('a', { movableShelfBelow: true }),
        leaf('b', { movableShelfBelow: true }),
        leaf('c', { movableShelfBelow: true }),
      ],
    };
    // La dernière zone n'a pas d'étagère dessous
    expect(computeZoneStats(root).movableShelves).toBe(2);

    const drawers: Zone = {
      id: 'root',
      type: 'horizontal',
      children: [leaf('d1', { content: 'drawer', movableShelfBelow: true }), leaf('d2', { content: 'drawer' })],
    };
    // Deux tiroirs empilés n'ont pas de planche entre eux ; gardée, elle ne peut pas devenir une tablette mobile : un
    // tiroir de chaque côté
    expect(computeZoneStats(drawers).movableShelves).toBe(0);
    expect(computeZoneStats({ ...drawers, keepDividers: true }).movableShelves).toBe(0);
  });

  it('counts a mobile shelf only between compartments that are empty or without back', () => {
    const shelf = (below: Zone): Zone => ({
      id: 'root',
      type: 'horizontal',
      children: [leaf('a', { movableShelfBelow: true }), below],
    });
    expect(computeZoneStats(shelf(leaf('b'))).movableShelves).toBe(1);
    expect(computeZoneStats(shelf(leaf('b', { noBack: true }))).movableShelves).toBe(1);
    expect(computeZoneStats(shelf(leaf('b', { content: 'drawer' }))).movableShelves).toBe(0);
    expect(computeZoneStats(shelf(leaf('b', { content: 'niche' }))).movableShelves).toBe(0);
  });

  it('counts a door laid over a group through doorContent', () => {
    const root: Zone = {
      id: 'root',
      type: 'vertical',
      doorContent: 'door_double',
      children: [leaf('a'), leaf('b')],
    };
    const stats = computeZoneStats(root);
    expect(stats.doors).toBe(2);
    expect(stats.compartments).toBe(2);
  });

  it('counts niches as compartments, not as doors or drawers', () => {
    const root: Zone = {
      id: 'root',
      type: 'vertical',
      children: [leaf('a', { content: 'niche', zoneColor: { colorId: 3, hex: '#223344' } }), leaf('b'), leaf('c', { content: 'niche' })],
    };
    const stats = computeZoneStats(root);
    expect(stats.niches).toBe(2);
    expect(stats.compartments).toBe(3);
    expect(stats.doors + stats.drawers).toBe(0);
  });

  it('ignores open spaces when counting compartments', () => {
    const root: Zone = {
      id: 'root',
      type: 'vertical',
      children: [leaf('a'), leaf('b', { isOpenSpace: true }), leaf('c')],
    };
    expect(computeZoneStats(root).compartments).toBe(2);
  });
});

describe('getZoneFacade', () => {
  it('returns the content of a leaf holding a door or drawer', () => {
    expect(getZoneFacade(leaf('a', { content: 'door' }))).toBe('door');
    expect(getZoneFacade(leaf('a', { content: 'drawer' }))).toBe('drawer');
  });

  it('returns undefined for empty zones and shelves', () => {
    expect(getZoneFacade(leaf('a'))).toBeUndefined();
    expect(getZoneFacade(leaf('a', { content: 'shelf' }))).toBeUndefined();
  });

  it('returns the doorContent of a group', () => {
    const group: Zone = { id: 'g', type: 'vertical', doorContent: 'door_double', children: [leaf('a'), leaf('b')] };
    expect(getZoneFacade(group)).toBe('door_double');
    expect(getZoneFacade({ ...group, doorContent: undefined })).toBeUndefined();
  });
});

describe('isPushContent', () => {
  it('flags façades without handle', () => {
    expect(isPushContent('push_door')).toBe(true);
    expect(isPushContent('push_drawer')).toBe(true);
    expect(isPushContent('door')).toBe(false);
    expect(isPushContent(undefined)).toBe(false);
  });
});

describe('listLeafZones', () => {
  it('lists leaves in reading order', () => {
    const root: Zone = {
      id: 'root',
      type: 'vertical',
      children: [
        leaf('a'),
        { id: 'b', type: 'horizontal', children: [leaf('b-0'), leaf('b-1')] },
        leaf('c'),
      ],
    };
    expect(listLeafZones(root).map((z) => z.id)).toEqual(['a', 'b-0', 'b-1', 'c']);
  });

  it('returns the root itself when it is a leaf', () => {
    expect(listLeafZones(leaf('root')).map((z) => z.id)).toEqual(['root']);
  });
});

describe('getZoneSize', () => {
  const root: Zone = {
    id: 'root',
    type: 'vertical',
    splitRatio: 25,
    children: [
      leaf('a'),
      { id: 'b', type: 'horizontal', splitRatios: [10, 30, 60], children: [leaf('b-0'), leaf('b-1'), leaf('b-2')] },
    ],
  };

  it('returns the full size for the root', () => {
    expect(getZoneSize(root, 'root', 1000, 800)).toEqual({ width: 1000, height: 800 });
  });

  it('splits the width across vertical children', () => {
    expect(getZoneSize(root, 'a', 1000, 800)).toEqual({ width: 250, height: 800 });
    expect(getZoneSize(root, 'b', 1000, 800)).toEqual({ width: 750, height: 800 });
  });

  it('splits the height across horizontal children inside a column', () => {
    expect(getZoneSize(root, 'b-1', 1000, 800)).toEqual({ width: 750, height: 240 });
  });

  it('returns null for an unknown zone', () => {
    expect(getZoneSize(root, 'nope', 1000, 800)).toBeNull();
  });
});

describe('findParentZone', () => {
  const root: Zone = {
    id: 'root',
    type: 'vertical',
    children: [leaf('a'), { id: 'g', type: 'horizontal', children: [leaf('b'), { id: 'h', type: 'vertical', children: [leaf('c')] }] }],
  };

  it('finds the direct parent at every depth', () => {
    expect(findParentZone(root, 'a')?.id).toBe('root');
    expect(findParentZone(root, 'g')?.id).toBe('root');
    expect(findParentZone(root, 'b')?.id).toBe('g');
    expect(findParentZone(root, 'c')?.id).toBe('h');
  });

  it('returns null for the root and for unknown ids', () => {
    expect(findParentZone(root, 'root')).toBeNull();
    expect(findParentZone(root, 'nope')).toBeNull();
  });
});

describe('planches entre tiroirs (drawerPairs / horizontalGapAt)', () => {
  const stack = (...contents: Zone['content'][]): Zone => ({
    id: 'root',
    type: 'horizontal',
    children: contents.map((content, i) => ({ id: `z${i}`, type: 'leaf', content })),
  });
  const gaps = (zone: Zone) => Array.from({ length: (zone.children?.length ?? 1) - 1 }, (_, i) => horizontalGapAt(zone, i, 19));

  it('retire la planche entre chaque paire de tiroirs voisins', () => {
    expect(gaps(stack('drawer', 'push_drawer', 'drawer'))).toEqual([0, 0]);
    expect(totalHorizontalGap(stack('drawer', 'drawer'), 19)).toBe(0);
  });

  it('garde la planche si un des deux niveaux n’est pas un tiroir', () => {
    expect(gaps(stack('drawer', 'empty'))).toEqual([19]);
    expect(gaps(stack('drawer', 'shelf'))).toEqual([19]);
    expect(totalHorizontalGap(stack('drawer', 'empty', 'drawer'), 19)).toBe(38);
  });

  it('décide limite par limite dans une pile mixte', () => {
    const mixed = stack('drawer', 'drawer', 'empty', 'drawer', 'drawer');
    expect(drawerPairs(mixed)).toEqual([true, false, false, true]);
    expect(gaps(mixed)).toEqual([0, 19, 19, 0]);
    expect(totalHorizontalGap(mixed, 19)).toBe(38);
  });

  it('garde toutes les planches quand le client le demande (keepDividers)', () => {
    const kept = { ...stack('drawer', 'drawer', 'drawer'), keepDividers: true };
    expect(gaps(kept)).toEqual([19, 19]);
    expect(hasDividerBetween(kept, 0)).toBe(true);
    expect(canKeepDividers(kept)).toBe(true);
  });

  it('ne propose l’option que s’il y a deux tiroirs voisins', () => {
    expect(canKeepDividers(stack('drawer', 'drawer'))).toBe(true);
    expect(canKeepDividers(stack('drawer', 'empty', 'drawer'))).toBe(false);
    expect(canKeepDividers(stack('drawer'))).toBe(false);
  });

  it('ne s’applique jamais aux colonnes ni à un tiroir seul', () => {
    const columns: Zone = { ...stack('drawer', 'drawer'), type: 'vertical' };
    expect(drawerPairs(columns)).toEqual([]);
    expect(canKeepDividers(columns)).toBe(false);
    expect(drawerPairs({ id: 'root', type: 'leaf', content: 'drawer' })).toEqual([]);
  });
});

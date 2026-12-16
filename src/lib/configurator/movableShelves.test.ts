import { describe, expect, it } from 'vitest';
import type { Zone } from '@/components/configurator/ZoneEditor/types';
import {
  SHELF_PIN_HOLE_OFFSET_M,
  SHELF_PIN_HOLE_SETBACK_M,
  countMovableShelves,
  isMovableDivider,
  isMovableShelf,
  movableShelfBlockReason,
  movableShelfBlocker,
  shelfPinHoles,
  shelvesAround,
  toggleMovableShelf,
} from './movableShelves';

const leaf = (id: string, extra: Partial<Zone> = {}): Zone => ({ id, type: 'leaf', content: 'empty', ...extra });
const levels = (id: string, children: Zone[]): Zone => ({ id, type: 'horizontal', children });
const columns = (id: string, children: Zone[]): Zone => ({ id, type: 'vertical', children });

describe('shelvesAround', () => {
  const stack = levels('root', [leaf('a'), leaf('b'), leaf('c')]);

  it('names the shelf by the zone above it', () => {
    expect(shelvesAround(stack, 'a')).toEqual({ above: null, below: { zoneId: 'a' } });
    expect(shelvesAround(stack, 'b')).toEqual({ above: { zoneId: 'a' }, below: { zoneId: 'b' } });
    expect(shelvesAround(stack, 'c')).toEqual({ above: { zoneId: 'b' }, below: null });
  });

  it('gives the same shelf from the compartment above and the one below', () => {
    expect(shelvesAround(stack, 'a').below).toEqual(shelvesAround(stack, 'b').above);
  });

  it('has no shelf around a single compartment', () => {
    expect(shelvesAround(leaf('root'), 'root')).toEqual({ above: null, below: null });
    expect(shelvesAround(stack, 'unknown')).toEqual({ above: null, below: null });
  });

  it('looks only at the shelves of its own column', () => {
    const root = columns('root', [levels('left', [leaf('l1'), leaf('l2')]), leaf('right')]);
    expect(shelvesAround(root, 'right')).toEqual({ above: null, below: null });
    expect(shelvesAround(root, 'l1')).toEqual({ above: null, below: { zoneId: 'l1' } });
  });

  it('takes the shelf of the whole level for a compartment split into columns', () => {
    const root = levels('root', [columns('level', [leaf('x'), leaf('y')]), leaf('z')]);
    expect(shelvesAround(root, 'x')).toEqual({ above: null, below: { zoneId: 'level' } });
    expect(shelvesAround(root, 'z')).toEqual({ above: { zoneId: 'level' }, below: null });
  });

  it('stops at the nearest shelf when levels are nested', () => {
    const root = levels('root', [leaf('top'), levels('group', [leaf('g1'), leaf('g2')])]);
    expect(shelvesAround(root, 'g1')).toEqual({ above: { zoneId: 'top' }, below: { zoneId: 'g1' } });
    // g2 touches the bottom of the furniture, g1 and g2 share one shelf
    expect(shelvesAround(root, 'g2')).toEqual({ above: { zoneId: 'g1' }, below: null });
  });

  it('has no shelf between two stacked drawers, which slide without a plank', () => {
    const root = levels('root', [leaf('d1', { content: 'drawer' }), leaf('d2', { content: 'drawer' }), leaf('e')]);
    expect(shelvesAround(root, 'd1')).toEqual({ above: null, below: null });
    expect(shelvesAround(root, 'd2')).toEqual({ above: null, below: { zoneId: 'd2' } });
    // La planche gardée à la demande du client est une étagère comme une autre
    expect(shelvesAround({ ...root, keepDividers: true }, 'd1').below).toEqual({ zoneId: 'd1' });
  });
});

describe('toggleMovableShelf', () => {
  const stack = () => levels('root', [leaf('a'), leaf('b'), leaf('c')]);

  it('makes one shelf mobile, then ordinary again, leaving the others alone', () => {
    const root = stack();
    const mobile = toggleMovableShelf(root, { zoneId: 'a' });
    expect(isMovableShelf(mobile, { zoneId: 'a' })).toBe(true);
    expect(isMovableShelf(mobile, { zoneId: 'b' })).toBe(false);
    expect(mobile.children![1]).toBe(root.children![1]);

    const back = toggleMovableShelf(mobile, { zoneId: 'a' });
    expect(back.children![0]).toEqual(leaf('a'));
    expect(back.children![0]).not.toHaveProperty('movableShelfBelow');
  });

  it('keeps the choice when the compartment above is split into levels of its own', () => {
    const mobile = toggleMovableShelf(stack(), { zoneId: 'a' });
    expect(mobile.children![0].movableShelfBelow).toBe(true);
  });
});

describe('movableShelfBlocker', () => {
  it('accepts an empty compartment, with or without its back, and a passe-câble', () => {
    expect(movableShelfBlocker(leaf('a'))).toBeNull();
    expect(movableShelfBlocker({ id: 'a', type: 'leaf' })).toBeNull();
    expect(movableShelfBlocker(leaf('a', { noBack: true }))).toBeNull();
    expect(movableShelfBlocker(leaf('a', { hasCableHole: true }))).toBeNull();
  });

  it('refuses a compartment that holds a drawer, a door, a niche, a sliding door or a rail', () => {
    for (const content of ['drawer', 'push_drawer', 'door', 'door_double', 'push_door', 'mirror_door', 'niche', 'sliding_door', 'dressing', 'shelf'] as const) {
      expect(movableShelfBlocker(leaf('a', { content }))).toBe('filled');
    }
    expect(movableShelfBlocker(leaf('a', { hasDressing: true }))).toBe('filled');
    expect(movableShelfBlocker(leaf('a', { hasLight: true }))).toBe('filled');
    // Une porte posée sur un compartiment vide
    expect(movableShelfBlocker(leaf('a', { doorContent: 'door' }))).toBe('filled');
  });

  it('refuses a compartment that is split into others', () => {
    expect(movableShelfBlocker(columns('a', [leaf('x'), leaf('y')]))).toBe('divided');
    expect(movableShelfBlocker(levels('a', [leaf('x'), leaf('y')]))).toBe('divided');
  });
});

describe('movableShelfBlockReason', () => {
  const root = (below: Zone, above: Zone = leaf('a')) => levels('root', [above, below]);

  it('has no reason between two empty compartments, from either side', () => {
    expect(movableShelfBlockReason(root(leaf('b')), { zoneId: 'a' }, 'b', 'above')).toBeUndefined();
    expect(movableShelfBlockReason(root(leaf('b')), { zoneId: 'a' }, 'a', 'below')).toBeUndefined();
    expect(movableShelfBlockReason(root(leaf('b', { noBack: true })), { zoneId: 'a' }, 'a', 'below')).toBeUndefined();
  });

  it('blames the compartment on the other side of the shelf, by its position', () => {
    const drawerAbove = root(leaf('b'), leaf('a', { content: 'drawer' }));
    expect(movableShelfBlockReason(drawerAbove, { zoneId: 'a' }, 'b', 'above')).toMatch(/le compartiment du dessus doit être vide ou sans fond/);
    const doorBelow = root(leaf('b', { content: 'door' }));
    expect(movableShelfBlockReason(doorBelow, { zoneId: 'a' }, 'a', 'below')).toMatch(/le compartiment du dessous doit être vide ou sans fond/);
  });

  it('blames the selected compartment when it is the one that is not free', () => {
    const niche = root(leaf('b', { content: 'niche' }));
    expect(movableShelfBlockReason(niche, { zoneId: 'a' }, 'b', 'above')).toMatch(/ce compartiment doit être vide/);
  });

  it('blames the whole level when the selected compartment sits in a level split into columns', () => {
    const split = levels('root', [columns('level', [leaf('x'), leaf('y')]), leaf('z')]);
    expect(movableShelfBlockReason(split, { zoneId: 'level' }, 'x', 'below')).toMatch(/le niveau de ce compartiment doit être vide/);
    expect(movableShelfBlockReason(split, { zoneId: 'level' }, 'z', 'above')).toMatch(/le compartiment du dessus doit être vide/);
  });

  it('has no reason for a shelf that does not exist', () => {
    expect(movableShelfBlockReason(root(leaf('b')), { zoneId: 'unknown' }, 'b', 'above')).toBeUndefined();
  });
});

describe('toggleMovableShelf between compartments that are not free', () => {
  it('does not make a shelf mobile next to a drawer, a door, a niche or a split compartment', () => {
    for (const next of [leaf('b', { content: 'drawer' }), leaf('b', { content: 'niche' }), leaf('b', { doorContent: 'door' }), columns('b', [leaf('x'), leaf('y')])]) {
      const stack = levels('root', [leaf('a'), next]);
      expect(toggleMovableShelf(stack, { zoneId: 'a' })).toBe(stack);
    }
    const drawerAbove = levels('root', [leaf('a', { content: 'drawer' }), leaf('b')]);
    expect(toggleMovableShelf(drawerAbove, { zoneId: 'a' })).toBe(drawerAbove);
  });

  it('still lets a choice be removed once the compartments are no longer free', () => {
    const stale = levels('root', [leaf('a', { movableShelfBelow: true }), leaf('b', { content: 'drawer' })]);
    expect(toggleMovableShelf(stale, { zoneId: 'a' }).children![0]).not.toHaveProperty('movableShelfBelow');
  });

  it('does nothing for a shelf that does not exist', () => {
    const stack = levels('root', [leaf('a'), leaf('b')]);
    expect(toggleMovableShelf(stack, { zoneId: 'b' })).toBe(stack);
  });
});

describe('isMovableDivider', () => {
  it('ignores a choice left on a shelf whose compartments are no longer free, and takes it back when they empty', () => {
    const choice = (below: Zone) => levels('root', [leaf('a', { movableShelfBelow: true }), below]);
    expect(isMovableDivider(choice(leaf('b')), 0)).toBe(true);
    expect(isMovableDivider(choice(leaf('b', { noBack: true })), 0)).toBe(true);
    expect(isMovableDivider(choice(leaf('b', { content: 'drawer' })), 0)).toBe(false);
    expect(isMovableDivider(levels('root', [leaf('a', { movableShelfBelow: true, content: 'door' }), leaf('b')]), 0)).toBe(false);
    expect(isMovableDivider(choice(columns('b', [leaf('x'), leaf('y')])), 0)).toBe(false);
  });

  it('is only true under a level that has a shelf below it', () => {
    const root = levels('root', [leaf('a', { movableShelfBelow: true }), leaf('b', { movableShelfBelow: true })]);
    expect(isMovableDivider(root, 0)).toBe(true);
    // Le dernier niveau n'a pas d'étagère dessous, même avec un choix resté sur lui
    expect(isMovableDivider(root, 1)).toBe(false);
    expect(isMovableDivider(root, 5)).toBe(false);
    expect(isMovableDivider(columns('root', [leaf('a', { movableShelfBelow: true }), leaf('b')]), 0)).toBe(false);
  });
});

describe('countMovableShelves', () => {
  it('counts the mobile shelves, whatever their column', () => {
    let root = columns('root', [levels('l', [leaf('a'), leaf('b'), leaf('c')]), levels('r', [leaf('d'), leaf('e')])]);
    expect(countMovableShelves(root)).toBe(0);
    root = toggleMovableShelf(root, { zoneId: 'a' });
    root = toggleMovableShelf(root, { zoneId: 'b' });
    root = toggleMovableShelf(root, { zoneId: 'd' });
    expect(countMovableShelves(root)).toBe(3);
  });

  it('ignores a choice that has no plank under it', () => {
    // La dernière zone n'a pas d'étagère dessous, et deux tiroirs empilés n'ont pas de planche
    const root = levels('root', [leaf('d1', { content: 'drawer', movableShelfBelow: true }), leaf('d2', { content: 'drawer' }), leaf('z', { movableShelfBelow: true })]);
    expect(countMovableShelves(root)).toBe(0);
  });
});

describe('shelfPinHoles', () => {
  const shelf = { x: 0.2, y: 0.5, z: -0.01, width: 0.6, thickness: 0.019, depth: 0.4 };
  const holes = shelfPinHoles(shelf);

  it('drills two rows of two holes on each side plate, eight in all', () => {
    expect(holes).toHaveLength(8);
    expect(holes.filter((hole) => hole.rotationY > 0)).toHaveLength(4);
    expect(holes.filter((hole) => hole.rotationY < 0)).toHaveLength(4);
  });

  it('puts the rows 5 mm above the top face and 5 mm below the bottom face of the shelf', () => {
    const heights = Array.from(new Set(holes.map((hole) => Number(hole.position[1].toFixed(6))))).sort((a, b) => a - b);
    expect(heights).toHaveLength(2);
    expect(heights[0]).toBeCloseTo(0.5 - 0.019 / 2 - SHELF_PIN_HOLE_OFFSET_M, 6);
    expect(heights[1]).toBeCloseTo(0.5 + 0.019 / 2 + SHELF_PIN_HOLE_OFFSET_M, 6);
    // Ni dans l'étagère, ni collés à elle
    expect(heights[0]).toBeLessThan(0.5 - 0.019 / 2);
    expect(heights[1]).toBeGreaterThan(0.5 + 0.019 / 2);
  });

  it('puts them on the inner face of the plates that hold the shelf, facing into the compartment', () => {
    const left = holes.filter((hole) => hole.rotationY > 0);
    const right = holes.filter((hole) => hole.rotationY < 0);
    left.forEach((hole) => expect(hole.position[0]).toBeCloseTo(0.2 - 0.3, 2));
    right.forEach((hole) => expect(hole.position[0]).toBeCloseTo(0.2 + 0.3, 2));
    expect(Math.max(...left.map((hole) => hole.position[0]))).toBeGreaterThan(0.2 - 0.3);
    expect(Math.min(...right.map((hole) => hole.position[0]))).toBeLessThan(0.2 + 0.3);
  });

  it('keeps the holes 37 mm from the front edge and from the back of the shelf', () => {
    const depths = Array.from(new Set(holes.map((hole) => Number(hole.position[2].toFixed(6))))).sort((a, b) => a - b);
    expect(depths).toHaveLength(2);
    expect(depths[0]).toBeCloseTo(-0.01 - 0.2 + SHELF_PIN_HOLE_SETBACK_M, 6);
    expect(depths[1]).toBeCloseTo(-0.01 + 0.2 - SHELF_PIN_HOLE_SETBACK_M, 6);
  });
});

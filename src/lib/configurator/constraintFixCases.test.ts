import { describe, expect, it } from 'vitest';
import type { Zone } from '@/components/configurator/ZoneEditor/types';
import { describeConstraintFix, fixConstraintIssues } from './constraintFix';
import { findConstraintIssues } from './constraints';

const leaf = (id: string, extra: Partial<Zone> = {}): Zone => ({ id, type: 'leaf', content: 'empty', ...extra });

// Meuble de la capture : 2000 mm dont un arrondi droit de 330 mm, soit 1670 mm à partager entre les colonnes
const ROUNDED = { width: 2000, height: 1080, depth: 330, usableWidth: 1670 };
const screenshotFurniture = (): Zone => ({
  id: 'root',
  type: 'vertical',
  splitRatios: [16.8, 16.8, 46.4, 20],
  children: [leaf('a', { content: 'door_double' }), leaf('b', { content: 'door_double' }), leaf('c'), leaf('d')],
});

describe('Corriger : mêmes dimensions que la vérification', () => {
  it('fixes the 26 cm double doors of a furniture with a rounded side', () => {
    const root = screenshotFurniture();
    expect(findConstraintIssues(root, ROUNDED).map((issue) => issue.message)).toEqual([
      'Double porte de 26 cm de large : Min 30 cm.',
      'Double porte de 26 cm de large : Min 30 cm.',
    ]);

    const fix = fixConstraintIssues(root, ROUNDED);

    expect(fix.root.children!.map((child) => child.content)).toEqual(['door', 'door', 'empty', 'empty']);
    expect(fix.changes).toEqual(['Double porte de 26 cm remplacée par une porte simple.']);
    expect(fix.remaining).toEqual([]);
    // La page revérifie avec les dimensions corrigées : plus rien à signaler
    expect(findConstraintIssues(fix.root, fix.dims)).toEqual([]);
  });

  it('keeps the width of the rounded sides when the overall width is brought back within limits', () => {
    const fix = fixConstraintIssues(leaf('root'), { width: 6200, height: 1000, depth: 400, usableWidth: 5870 });
    expect(fix.dims).toMatchObject({ width: 6000, usableWidth: 5670 });
  });

  it('widens the furniture when its rounded sides leave no room for a compartment', () => {
    // 80 cm dont deux arrondis de 33 cm : 14 cm à l'intérieur
    const dims = { width: 800, height: 1000, depth: 400, usableWidth: 140, roundedWidth: 660 };
    expect(findConstraintIssues(leaf('root'), dims)).toHaveLength(1);

    const fix = fixConstraintIssues(leaf('root'), dims);

    expect(fix.dims).toMatchObject({ width: 898, usableWidth: 238 });
    expect(fix.changes).toEqual(['Largeur portée à 90 cm : les bords arrondis laissent la place d\'un compartiment.']);
    expect(fix.remaining).toEqual([]);
  });
});

describe('Corriger : porte trop large sur un groupe de colonnes', () => {
  it('gives each column its own door instead of removing it', () => {
    const root: Zone = {
      id: 'root',
      type: 'vertical',
      doorContent: 'door',
      children: [leaf('a'), leaf('b', { content: 'dressing' }), leaf('c', { content: 'drawer' })],
    };
    const dims = { width: 1800, height: 2000, depth: 600 };
    expect(findConstraintIssues(root, dims).map((issue) => issue.message)).toEqual(['Porte de 176 cm de large : Max 60 cm : double porte.']);

    const fix = fixConstraintIssues(root, dims);

    expect(fix.remaining).toEqual([]);
    expect(fix.root.doorContent).toBeUndefined();
    expect(fix.root.children!.map((child) => child.content)).toEqual(['door', 'door', 'drawer']);
    // La penderie reste dans sa colonne, derrière la porte
    expect(fix.root.children![1].hasDressing).toBe(true);
    expect(fix.changes[0]).toBe('Porte de 176 cm de large remplacée par une porte par colonne.');
  });

  it('opens the doors of the right half to the right', () => {
    const root: Zone = { id: 'root', type: 'vertical', doorContent: 'push_door', children: ['a', 'b', 'c', 'd'].map((id) => leaf(id)) };
    const fix = fixConstraintIssues(root, { width: 2000, height: 1000, depth: 400 });

    expect(fix.remaining).toEqual([]);
    expect(fix.root.children!.map((child) => child.content)).toEqual(['push_door', 'push_door', 'push_door_right', 'push_door_right']);
  });

  it('puts the door on nested groups too, and leaves columns that already have a front', () => {
    const root: Zone = {
      id: 'root',
      type: 'vertical',
      doorContent: 'door_double',
      children: [
        { id: 'shelves', type: 'horizontal', children: [leaf('s1'), leaf('s2')] },
        leaf('drawer', { content: 'drawer' }),
        leaf('open'),
      ],
    };
    const fix = fixConstraintIssues(root, { width: 1500, height: 1200, depth: 450 });

    expect(fix.remaining).toEqual([]);
    expect(fix.root.children![0].doorContent).toBe('door_double');
    expect(fix.root.children![1].content).toBe('drawer');
    expect(fix.root.children![2].content).toBe('door_double');
  });
});

describe('Corriger : tiroirs trop peu profonds pour le montage', () => {
  const stack = (): Zone => ({ id: 'root', type: 'horizontal', children: [leaf('a', { content: 'drawer' }), leaf('b', { content: 'drawer' })] });
  // 310 mm : assez pour des tiroirs en applique (299 mm), pas en encastré (326 mm)
  const dims = { width: 1000, height: 800, depth: 310 };

  it('leaves the drawers alone when the furniture is deep enough for the mounting', () => {
    expect(findConstraintIssues(stack(), dims)).toEqual([]);
    expect(fixConstraintIssues(stack(), { ...dims, mountingStyle: 'applique' }).changes).toEqual([]);
  });

  it('removes them in flush mounting with the real minimum, and then finds nothing left to fix', () => {
    const flush = { ...dims, mountingStyle: 'encastre' as const };
    expect(findConstraintIssues(stack(), flush)).toHaveLength(2);

    const fix = fixConstraintIssues(stack(), flush);

    expect(fix.root.children!.map((child) => child.content)).toEqual(['empty', 'empty']);
    expect(fix.changes).toEqual(['Retiré : tiroir de 96 cm de large (profondeur min 33 cm).']);
    expect(fix.remaining).toEqual([]);
  });
});

describe('Corriger : tiroirs plus hauts que leur compartiment', () => {
  // 20 % de (H − 57) : tiroir de 120 mm pour H = 657, de 105 mm pour H = 582 ; le reste est vide
  const drawerOver = (extra: Partial<Zone> = {}): Zone => ({
    id: 'root',
    type: 'horizontal',
    splitRatio: 20,
    children: [leaf('a', { content: 'drawer', ...extra }), leaf('b')],
  });

  it('replaces the reference with the tallest one that fits, and keeps the drawer', () => {
    const dims = { width: 1000, height: 657, depth: 450 };
    expect(findConstraintIssues(drawerOver({ drawerModelId: 'K' }), dims)).toHaveLength(1);

    const fix = fixConstraintIssues(drawerOver({ drawerModelId: 'K' }), dims);

    expect(fix.root.children![0]).toMatchObject({ content: 'drawer', drawerModelId: 'M' });
    expect(fix.changes).toEqual(['Tiroir Merivox K remplacé par un Merivox M : compartiment de 12 cm de haut (min 14,6 cm).']);
    expect(fix.remaining).toEqual([]);
  });

  it('leaves a reference that fits alone', () => {
    const dims = { width: 1000, height: 657, depth: 450 };
    expect(fixConstraintIssues(drawerOver({ drawerModelId: 'M' }), dims).changes).toEqual([]);
  });

  it('removes the drawer when no reference fits both the depth and the height', () => {
    // 35 cm de profondeur : ni la N, ni la E Boxcover ; la M demande 10,8 cm et le compartiment en fait 10,5
    const dims = { width: 1000, height: 582, depth: 350 };
    const fix = fixConstraintIssues(drawerOver(), dims);

    expect(fix.root.children![0].content).toBe('empty');
    expect(fix.changes).toEqual(['Retiré : tiroir de 96 cm de large (hauteur min 10,8 cm).']);
    expect(fix.remaining).toEqual([]);
  });
});

describe('describeConstraintFix', () => {
  it('never shows « undefined »', () => {
    expect(describeConstraintFix([])).toBe('Meuble corrigé.');
    expect(describeConstraintFix(['Hauteur ramenée à 220 cm.'])).toBe('Meuble corrigé : Hauteur ramenée à 220 cm.');
    expect(describeConstraintFix(['A.', 'B.', 'C.'])).toBe('Meuble corrigé : A. (et 2 autres modifications)');
  });
});

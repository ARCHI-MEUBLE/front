import { describe, expect, it } from 'vitest';
import {
  DIMENSION_LIMITS,
  DRAWER_LIMITS,
  MIN_COMPARTMENT_HEIGHT_MM,
  MIN_COMPARTMENT_WIDTH_MM,
  clampDimension,
  facadeAvailability,
  findConstraintIssues,
  hangingRailAvailability,
  maxPartsFor,
  splitAvailability,
} from './constraints';
import { drawerMinFurnitureDepthMm } from './drawerFacade';
import type { Zone } from '@/components/configurator/ZoneEditor/types';

function leaf(id: string, extra: Partial<Zone> = {}): Zone {
  return { id, type: 'leaf', content: 'empty', ...extra };
}

describe('dimensions', () => {
  it('caps the height at 2.5 m and the width at 6 m', () => {
    expect(DIMENSION_LIMITS.height.max).toBe(2500);
    expect(DIMENSION_LIMITS.width.max).toBe(6000);
    expect(clampDimension('height', 2500)).toBe(2500);
    expect(clampDimension('height', 2700)).toBe(2500);
    expect(clampDimension('width', 6000)).toBe(6000);
    expect(clampDimension('width', 6500)).toBe(6000);
    expect(clampDimension('width', 3200)).toBe(3200);
    expect(clampDimension('depth', 50)).toBe(200);
  });
});

describe('splitting', () => {
  it('counts the 19 mm separators when computing how many parts fit', () => {
    // 4 casiers in 500 mm leave (500 - 3 × 19) / 4 = 110 mm each, 5 would leave 84 mm
    expect(maxPartsFor(500, MIN_COMPARTMENT_HEIGHT_MM)).toBe(4);
    expect(maxPartsFor(150, MIN_COMPARTMENT_HEIGHT_MM)).toBe(1);
  });

  it('is limited by the compartment size, not by a fixed count', () => {
    // Comme Pickawood : 1 220 mm de large → 5 colonnes de 20 cm au moins, pas 6
    expect(splitAvailability('vertical', 1220, 1580).maxParts).toBe(5);
    // 1 580 mm de haut → 13 casiers de 10 cm au moins
    expect(splitAvailability('horizontal', 400, 1580).maxParts).toBe(13);
    expect(MIN_COMPARTMENT_WIDTH_MM).toBe(200);
  });

  it('refuses shelves spanning more than 1 m', () => {
    const result = splitAvailability('horizontal', 2100, 1900);
    expect(result.maxParts).toBe(1);
    expect(result.reason).toMatch(/colonnes/);
    expect(splitAvailability('vertical', 2100, 1900).maxParts).toBe(9);
  });
});

describe('façades', () => {
  it('limits swinging door leaves to 60 cm', () => {
    expect(facadeAvailability('door', 600, 500).allowed).toBe(true);
    expect(facadeAvailability('door', 700, 500).allowed).toBe(false);
    expect(facadeAvailability('door_double', 1200, 500).allowed).toBe(true);
    expect(facadeAvailability('door_double', 1300, 500).allowed).toBe(false);
    expect(facadeAvailability('push_door_right', 100, 500).allowed).toBe(false);
  });

  it('limits drawers to their slides', () => {
    expect(facadeAvailability('drawer', 2100, 500).allowed).toBe(false);
    expect(facadeAvailability('push_drawer', 600, 500).allowed).toBe(true);
    expect(facadeAvailability('drawer', 600, 200).reason).toMatch(/Profondeur/);
  });

  it('allows empty compartments of any size', () => {
    expect(facadeAvailability('empty', 2800, 200).allowed).toBe(true);
  });
});

describe('profondeur minimale d’un tiroir', () => {
  // Plus courte glissière du catalogue (270 mm) + ce que prennent la façade (qui touche 1 mm derrière le bord avant en
  // applique), le fond (24 mm) et le jeu (4 mm) : 299 mm. En encastré, la façade recule de 27 mm de plus : 326 mm.
  it('se déduit du catalogue, de la façade, du fond et du montage, plus d’un 25 cm fixe', () => {
    expect(drawerMinFurnitureDepthMm('applique')).toBe(299);
    expect(drawerMinFurnitureDepthMm('encastre')).toBe(326);
    expect('minDepth' in DRAWER_LIMITS).toBe(false);
  });

  it('accepte pile cette profondeur, et refuse un millimètre de moins', () => {
    expect(facadeAvailability('drawer', 600, 299).allowed).toBe(true);
    expect(facadeAvailability('drawer', 600, 297).allowed).toBe(false);
    expect(facadeAvailability('drawer', 600, 326, {}, { mountingStyle: 'encastre' }).allowed).toBe(true);
    expect(facadeAvailability('drawer', 600, 324, {}, { mountingStyle: 'encastre' }).allowed).toBe(false);
  });

  it('annonce la bonne valeur, arrondie au cm supérieur (jamais sous la vraie limite)', () => {
    expect(facadeAvailability('drawer', 600, 280)).toEqual({ allowed: false, reason: 'Profondeur min 30 cm' });
    expect(facadeAvailability('push_drawer', 600, 280, {}, { mountingStyle: 'applique' }).reason).toBe('Profondeur min 30 cm');
    expect(facadeAvailability('drawer', 600, 300, {}, { mountingStyle: 'encastre' })).toEqual({ allowed: false, reason: 'Profondeur min 33 cm' });
  });

  it('ne retombe pas sur l’ancienne limite de 25 cm', () => {
    // Avant : un tiroir était permis dès 250 mm, alors que la plus courte glissière (270 mm) n'y tient pas
    expect(facadeAvailability('drawer', 600, 250).allowed).toBe(false);
    expect(facadeAvailability('drawer', 600, 260).allowed).toBe(false);
  });

  it('est levée par « Ignorer les limites physiques »', () => {
    expect(facadeAvailability('drawer', 600, 200, { ignoreRules: true }, { mountingStyle: 'encastre' }).allowed).toBe(true);
  });

  it('est signalée avec la bonne valeur, selon le montage', () => {
    const drawer = leaf('root', { content: 'drawer' });
    const dims = { width: 1000, height: 800, depth: 310 };
    // 310 mm : assez en applique (299), pas en encastré (326)
    expect(findConstraintIssues(drawer, dims)).toEqual([]);
    expect(findConstraintIssues(drawer, { ...dims, mountingStyle: 'applique' })).toEqual([]);
    expect(findConstraintIssues(drawer, { ...dims, mountingStyle: 'encastre' }).map((issue) => issue.message)).toEqual([
      'Tiroir de 96 cm de large : Profondeur min 33 cm.',
    ]);
    expect(findConstraintIssues(drawer, { ...dims, depth: 290 }).map((issue) => issue.message)).toEqual([
      'Tiroir de 96 cm de large : Profondeur min 30 cm.',
    ]);
  });

  it('ne concerne pas les portes', () => {
    expect(facadeAvailability('door', 500, 210, {}, { mountingStyle: 'encastre' }).allowed).toBe(true);
  });
});

describe('hauteur minimale d’un tiroir selon sa référence', () => {
  it('refuse un compartiment trop bas pour toutes les références qui tiennent dans la profondeur', () => {
    // Meuble de 40 cm : N (400 mm) n'y tient pas, la plus basse restante est la M (10,8 cm)
    expect(facadeAvailability('drawer', 600, 400, {}, { zoneHeightMm: 105 })).toEqual({ allowed: false, reason: 'Hauteur min 10,8 cm' });
    expect(facadeAvailability('drawer', 600, 400, {}, { zoneHeightMm: 108 }).allowed).toBe(true);
    // 0,5 mm de tolérance, comme les autres limites
    expect(facadeAvailability('drawer', 600, 400, {}, { zoneHeightMm: 107.5 }).allowed).toBe(true);
    expect(facadeAvailability('drawer', 600, 400, {}, { zoneHeightMm: 107.4 }).allowed).toBe(false);
  });

  it('laisse un compartiment de 10 cm quand la N (8,55 cm) peut y entrer, c’est-à-dire dans un meuble assez profond', () => {
    expect(facadeAvailability('drawer', 600, 450, {}, { zoneHeightMm: 100 }).allowed).toBe(true);
    // Même meuble en encastré : la N n'y tient plus (456 mm), la M non plus à cette hauteur
    expect(facadeAvailability('push_drawer', 600, 450, {}, { zoneHeightMm: 100, mountingStyle: 'encastre' }).reason).toBe('Hauteur min 10,8 cm');
  });

  it('ne contrôle la hauteur que si elle est connue, et la profondeur reste la première limite', () => {
    expect(facadeAvailability('drawer', 600, 400).allowed).toBe(true);
    expect(facadeAvailability('drawer', 600, 280, {}, { zoneHeightMm: 50 }).reason).toBe('Profondeur min 30 cm');
  });

  it('est levée par « Ignorer les limites physiques »', () => {
    expect(facadeAvailability('drawer', 600, 400, { ignoreRules: true }, { zoneHeightMm: 50 }).allowed).toBe(true);
  });

  it('ne concerne pas les portes', () => {
    expect(facadeAvailability('door', 500, 400, {}, { zoneHeightMm: 50 }).allowed).toBe(true);
  });

  // Un tiroir de 105 mm de haut : 20 % de (582 − 38 − 19), le reste est vide
  const lowDrawer = (extra: Partial<Zone> = {}): Zone => ({
    id: 'root',
    type: 'horizontal',
    splitRatio: 20,
    children: [leaf('a', { content: 'drawer', ...extra }), leaf('b')],
  });
  const dims = { width: 1000, height: 582, depth: 450 };

  it('signale un tiroir dont la référence est plus haute que son compartiment', () => {
    // Référence par défaut (M, 10,8 cm) dans 10,5 cm : la N y entrerait, mais ce n'est pas celle qui est posée
    expect(findConstraintIssues(lowDrawer(), dims).map((issue) => issue.message)).toEqual([
      'Tiroir Merivox M : compartiment de 10,5 cm de haut (min 10,8 cm).',
    ]);
    expect(findConstraintIssues(lowDrawer({ drawerModelId: 'N' }), dims)).toEqual([]);
    expect(findConstraintIssues(lowDrawer({ drawerModelId: 'K' }), dims).map((issue) => issue.message)).toEqual([
      'Tiroir Merivox K : compartiment de 10,5 cm de haut (min 14,6 cm).',
    ]);
  });

  it('annonce plutôt la limite du meuble quand aucune référence ne tient, sans la répéter', () => {
    expect(findConstraintIssues(lowDrawer(), { ...dims, depth: 350 }).map((issue) => issue.message)).toEqual([
      'Tiroir de 96 cm de large : Hauteur min 10,8 cm.',
    ]);
  });

  it('est levée par « Ignorer les limites physiques »', () => {
    expect(findConstraintIssues(lowDrawer({ drawerModelId: 'K' }), dims, { ignoreRules: true })).toEqual([]);
  });
});

describe('hanging rail', () => {
  it('needs enough height and depth', () => {
    expect(hangingRailAvailability(800, 1000, 550).allowed).toBe(true);
    expect(hangingRailAvailability(800, 600, 550).allowed).toBe(false);
    expect(hangingRailAvailability(800, 1000, 400).allowed).toBe(false);
  });
});

describe('findConstraintIssues', () => {
  it('accepts the catalogue models', () => {
    // Meuble TV Moderne : M1(2000,400,600) V2(T,T)
    const moderne: Zone = {
      id: 'root',
      type: 'vertical',
      children: [leaf('root-0', { content: 'drawer' }), leaf('root-1', { content: 'drawer' })],
    };
    expect(findConstraintIssues(moderne, { width: 2000, height: 600, depth: 400 })).toEqual([]);

    // Meuble TV Compact : M1(1200,350,650) V4(,,T,)
    const compact: Zone = {
      id: 'root',
      type: 'vertical',
      children: [leaf('a'), leaf('b'), leaf('c', { content: 'drawer' }), leaf('d')],
    };
    expect(findConstraintIssues(compact, { width: 1200, height: 650, depth: 350 })).toEqual([]);
  });

  it('reports the problems of an oversized configuration', () => {
    const tiny: Zone = { id: 'tiny', type: 'horizontal', children: Array.from({ length: 10 }, (_, i) => leaf(`t${i}`)) };
    const root: Zone = {
      id: 'root',
      type: 'horizontal',
      splitRatios: [45, 45, 10],
      children: [leaf('wide-drawer', { content: 'drawer' }), leaf('wide-door', { content: 'door' }), tiny],
    };
    const issues = findConstraintIssues(root, { width: 2100, height: 2600, depth: 390 });
    const kinds = issues.map((issue) => issue.kind);

    expect(kinds).toContain('dimensions');
    expect(issues.find((i) => i.zoneId === 'wide-drawer')?.kind).toBe('facade');
    expect(issues.find((i) => i.zoneId === 'wide-door')?.kind).toBe('facade');
    expect(issues.some((i) => i.zoneId === 'root' && /Étagères/.test(i.message))).toBe(true);
    // Les compartiments trop petits renvoient vers la division à annuler
    expect(issues.filter((i) => /Compartiment de/.test(i.message)).every((i) => i.zoneId === 'tiny')).toBe(true);
  });

  it('does not treat stacked drawers as shelves', () => {
    const root: Zone = {
      id: 'root',
      type: 'horizontal',
      children: [leaf('a', { content: 'drawer' }), leaf('b', { content: 'drawer' })],
    };
    expect(findConstraintIssues(root, { width: 1100, height: 600, depth: 500 })).toEqual([]);
  });

  describe('height of the plinth', () => {
    // Deux casiers superposés : ils tiennent (plus de 10 cm chacun) ou non selon ce que le socle prend de la hauteur
    const shelves: Zone = { id: 'root', type: 'horizontal', children: [leaf('top'), leaf('bottom')] };
    const dims = { width: 1000, height: 350, depth: 400, hasSocle: true };
    const tooSmall = (plinthMm?: number) =>
      findConstraintIssues(shelves, { ...dims, plinthMm }).filter((issue) => /Compartiment de/.test(issue.message));

    it('uses the height chosen for the wooden box', () => {
      // 350 - socle - 2 × 19 - 19 de séparation, partagés en deux : 106,5 mm à 80, 96,5 à 100, 71,5 à 150
      expect(tooSmall(80)).toEqual([]);
      expect(tooSmall(100)).toHaveLength(2);
      expect(tooSmall(150)).toHaveLength(2);
    });

    it('keeps 100 mm without a value, and nothing without a plinth', () => {
      expect(tooSmall(undefined)).toHaveLength(2);
      expect(findConstraintIssues(shelves, { ...dims, hasSocle: false, plinthMm: 150 })).toEqual([]);
    });

    it('deducts the worktop as well', () => {
      // Plateau seul : (350 - 19 - 2 × 19 - 19) / 2 = 137 mm par casier. Avec un socle de 80 mm en plus : 97 mm, trop peu
      expect(findConstraintIssues(shelves, { ...dims, hasSocle: false })).toEqual([]);
      expect(findConstraintIssues(shelves, { ...dims, hasSocle: false, hasWorktop: true })).toEqual([]);
      expect(findConstraintIssues(shelves, { ...dims, plinthMm: 80, hasWorktop: true })).toHaveLength(2);
    });
  });

  it('reports a hanging rail in a compartment that is too shallow', () => {
    const root = leaf('root', { hasDressing: true });
    const issues = findConstraintIssues(root, { width: 900, height: 1800, depth: 350 });
    expect(issues).toEqual([{ kind: 'accessory', zoneId: 'root', message: expect.stringMatching(/Penderie/) }]);
  });
});

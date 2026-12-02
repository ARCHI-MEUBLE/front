import { describe, expect, it } from 'vitest';
import type { Zone } from '@/components/configurator/ZoneEditor/types';
import { mixedRowRuns } from './generationRows';

const rows = (contents: Zone['content'][], extra: Partial<Zone> = {}): Zone => ({
  id: 'root',
  type: 'horizontal',
  children: contents.map((content, i) => ({ id: `z${i}`, type: 'leaf', content })),
  ...extra,
});

describe('mixedRowRuns', () => {
  it('ne découpe rien quand toute la division est une pile de tiroirs (HI direct)', () => {
    expect(mixedRowRuns(rows(['drawer', 'drawer', 'push_drawer']))).toBeNull();
  });

  it('ne découpe rien quand aucune paire de tiroirs ne se touche (planches partout)', () => {
    expect(mixedRowRuns(rows(['drawer', 'empty', 'drawer']))).toBeNull();
    expect(mixedRowRuns(rows(['shelf', 'shelf']))).toBeNull();
  });

  it('ne découpe rien quand le client garde les planches (keepDividers)', () => {
    expect(mixedRowRuns(rows(['drawer', 'drawer', 'empty'], { keepDividers: true }))).toBeNull();
  });

  it('regroupe les tiroirs voisins, du bas vers le haut comme le générateur', () => {
    // De haut en bas : tiroir, tiroir, vide, tiroir, tiroir
    const runs = mixedRowRuns(rows(['drawer', 'drawer', 'empty', 'drawer', 'drawer']));
    expect(runs).toEqual([
      { children: [4, 3], weight: 2, innerWeights: [1, 1] },
      { children: [2], weight: 1, innerWeights: [1] },
      { children: [1, 0], weight: 2, innerWeights: [1, 1] },
    ]);
  });

  it('additionne les proportions saisies pour le poids d’un bloc', () => {
    const zone = rows(['empty', 'drawer', 'drawer'], { splitRatios: [50, 20, 30] });
    expect(mixedRowRuns(zone)).toEqual([
      { children: [2, 1], weight: 500, innerWeights: [300, 200] },
      { children: [0], weight: 500, innerWeights: [500] },
    ]);
  });
});

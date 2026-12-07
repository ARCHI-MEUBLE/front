import { describe, expect, it } from 'vitest';
import type { Zone } from '@/components/configurator/ZoneEditor/types';
import { describeRemovedPanel, describeRemovedPanels } from './removedPanels';
import { listLeafZones } from './zoneStats';

// Deux colonnes : à gauche deux niveaux, dont le second coupé en deux colonnes ; à droite un compartiment
const ROOT: Zone = {
  id: 'root',
  type: 'vertical',
  children: [
    {
      id: 'l',
      type: 'horizontal',
      children: [
        { id: 'l0', type: 'leaf' },
        { id: 'l1', type: 'vertical', children: [{ id: 'l1a', type: 'leaf' }, { id: 'l1b', type: 'leaf' }] },
      ],
    },
    { id: 'r', type: 'leaf' },
  ],
};

const ctx = (root: Zone | null = ROOT) => ({
  root,
  leafNumbers: new Map(root ? listLeafZones(root).map((leaf, index) => [leaf.id, index + 1] as const) : []),
});

describe('describeRemovedPanel', () => {
  it('nomme les côtés, le dessus et le dessous', () => {
    expect(describeRemovedPanel('panel-left-0', ctx())).toBe('Côté gauche entier');
    expect(describeRemovedPanel('panel-right', ctx())).toBe('Côté droit entier');
    expect(describeRemovedPanel('panel-top-0', ctx())).toBe('Dessus entier');
    expect(describeRemovedPanel('panel-bottom-2', ctx())).toBe('Dessous (morceau 3 seulement)');
  });

  it('retrouve le compartiment d’un fond par ses indices de colonne et de niveau', () => {
    expect(describeRemovedPanel('panel-back-c0-r0', ctx())).toBe('Fond du compartiment 1');
    expect(describeRemovedPanel('panel-back-c0_1-r1', ctx())).toBe('Fond du compartiment 3');
    expect(describeRemovedPanel('panel-back-c1-r', ctx())).toBe('Fond du compartiment 4');
    expect(describeRemovedPanel('panel-back-c1-', ctx())).toBe('Fond du compartiment 4');
  });

  it('situe une cloison ou une étagère entre deux enfants de son groupe', () => {
    expect(describeRemovedPanel('separator-v-v0-0', ctx())).toBe('Cloison verticale entre les colonnes 1 et 2 du meuble entier');
    expect(describeRemovedPanel('separator-h-c0-h0-0', ctx())).toBe(
      'Séparation horizontale (étagère fixe) entre les niveaux 1 et 2 de la zone Colonne 1'
    );
    expect(describeRemovedPanel('separator-v-c0-r1-v0-0', ctx())).toBe(
      'Cloison verticale entre les colonnes 1 et 2 de la zone Colonne 1 › Niveau 2'
    );
    expect(describeRemovedPanel('separator-v-v0-1', ctx())).toBe(
      'Cloison verticale entre les colonnes 1 et 2 du meuble entier (morceau 2 seulement)'
    );
  });

  it('garde l’identifiant quand il ne correspond plus au découpage', () => {
    expect(describeRemovedPanel('panel-back-c5-r0', ctx())).toBe('Fond, morceau non retrouvé dans le découpage (panel-back-c5-r0)');
    expect(describeRemovedPanel('separator-h-h0-0', ctx())).toBe(
      'Séparation horizontale non retrouvée dans le découpage (separator-h-h0-0)'
    );
    expect(describeRemovedPanel('panel-xyz', ctx())).toBe('Panneau non identifié (panel-xyz)');
  });

  it('lit l’ancien identifiant du fond d’un meuble sans découpage', () => {
    const leaf: Zone = { id: 'root', type: 'leaf' };
    expect(describeRemovedPanel('panel-back-0-0', ctx(leaf))).toBe('Fond entier');
    expect(describeRemovedPanel('panel-back-c0-r0', ctx(leaf))).toBe('Fond du compartiment 1');
  });
});

describe('describeRemovedPanels', () => {
  it('ignore les doublons et les valeurs qui ne sont pas des identifiants', () => {
    expect(describeRemovedPanels(['panel-top-0', 'panel-top-0', 3, ''], ctx())).toEqual(['Dessus entier']);
    expect(describeRemovedPanels(null, ctx())).toEqual([]);
  });
});

import { describe, expect, it } from 'vitest';
import {
  DEFAULT_WORKTOP_JOINT,
  parseWorktopJoint,
  promptHasWorktop,
  topFacadeExtraHeightM,
  topRowFacadeFrontM,
  worktopColorChoice,
  worktopOverhangM,
  worktopPromptFlag,
} from './worktop';
import { parsePromptRootZone } from './promptZones';
import type { Zone } from '@/components/configurator/ZoneEditor/types';

describe('plateau de meuble dans le texte de génération', () => {
  it('writes W only when the worktop is chosen', () => {
    expect(worktopPromptFlag(true)).toBe('W');
    expect(worktopPromptFlag(false)).toBe('');
  });

  it('reads the worktop among the options, after the rounded edges', () => {
    expect(promptHasWorktop('M1(1500,500,730)WEbFS2V3(,,)')).toBe(true);
    expect(promptHasWorktop('M1(1500,500,730)Zg(60,60)Zd(80,40)WEbF')).toBe(true);
    expect(promptHasWorktop(' M1(1500, 500, 730) W EbF ')).toBe(true);
    expect(promptHasWorktop('M1(1500,500,730)EbFS2V3(,,)')).toBe(false);
    expect(promptHasWorktop('nothing')).toBe(false);
  });

  it('colours the worktop with the choice of the customer, else the admin default, else like the structure', () => {
    const oak = { id: 12, hex: '#B08850', image_url: '/oak.jpg' };
    const own = { colorId: 3, hex: '#1F2A44', imageUrl: null };
    expect(worktopColorChoice(own, oak)).toBe(own);
    expect(worktopColorChoice(undefined, oak)).toEqual({ colorId: 12, hex: '#B08850', imageUrl: '/oak.jpg' });
    expect(worktopColorChoice({ colorId: null, hex: null }, oak)).toEqual({ colorId: 12, hex: '#B08850', imageUrl: '/oak.jpg' });
    expect(worktopColorChoice(undefined, null)).toBeNull();
  });

  it('advances the worktop over the doors only when they are laid on the front and the overhang is chosen', () => {
    expect(worktopOverhangM('applique', 'overhang', 0.023)).toBe(0.023);
    expect(worktopOverhangM('applique', 'tall-doors', 0.023)).toBe(0);
    // Encastré : les portes sont dans le cadre, le plateau reste au nu du caisson
    expect(worktopOverhangM('encastre', 'overhang', 0.023)).toBe(0);
  });

  it('makes the top facades taller by the worktop thickness only when laid on the front and that joint is chosen', () => {
    expect(topFacadeExtraHeightM('applique', 'tall-doors', 0.019)).toBe(0.019);
    expect(topFacadeExtraHeightM('applique', 'overhang', 0.019)).toBe(0);
    expect(topFacadeExtraHeightM('encastre', 'tall-doors', 0.019)).toBe(0);
    // Sans plateau : rien à couvrir
    expect(topFacadeExtraHeightM('applique', 'tall-doors', 0)).toBe(0);
  });

  describe('face avant de la rangée du haut', () => {
    const DOOR = 0.023;
    const DRAWER = 0.019;
    const leaf = (id: string, content: Zone['content']): Zone => ({ id, type: 'leaf', content });
    const front = (root: Zone | null) => topRowFacadeFrontM(root, DOOR, DRAWER);

    it('follows the drawers when the top row has only drawers, the doors as soon as it has one', () => {
      expect(front(leaf('root', 'drawer'))).toBe(DRAWER);
      expect(front(leaf('root', 'push_drawer'))).toBe(DRAWER);
      expect(front(leaf('root', 'door'))).toBe(DOOR);
      const columns: Zone = { id: 'root', type: 'vertical', children: [leaf('a', 'drawer'), leaf('b', 'door_double')] };
      expect(front(columns)).toBe(DOOR);
    });

    it('looks only at the first compartment of a stack of shelves, the top one', () => {
      const stack = (top: Zone['content'], bottom: Zone['content']): Zone => ({
        id: 'root',
        type: 'horizontal',
        children: [leaf('top', top), leaf('bottom', bottom)],
      });
      expect(front(stack('drawer', 'door'))).toBe(DRAWER);
      expect(front(stack('door', 'drawer'))).toBe(DOOR);
    });

    it('takes a door laid over a group, and ignores sliding doors and empty compartments', () => {
      const group: Zone = { id: 'root', type: 'horizontal', doorContent: 'door', children: [leaf('a', 'drawer'), leaf('b', 'drawer')] };
      expect(front(group)).toBe(DOOR);
      expect(front(leaf('root', 'sliding_door'))).toBe(DOOR);
      expect(front(leaf('root', 'empty'))).toBe(DOOR);
      expect(front(null)).toBe(DOOR);
      const slidingAndDrawer: Zone = { id: 'root', type: 'vertical', children: [leaf('a', 'sliding_door'), leaf('b', 'drawer')] };
      expect(front(slidingAndDrawer)).toBe(DRAWER);
    });
  });

  it('reads the joint saved with a configuration, the overhang by default', () => {
    expect(parseWorktopJoint('tall-doors')).toBe('tall-doors');
    expect(parseWorktopJoint('overhang')).toBe('overhang');
    for (const value of [undefined, null, 'nope', 3, {}]) expect(parseWorktopJoint(value)).toBe(DEFAULT_WORKTOP_JOINT);
  });

  it('leaves the zone tree unchanged', () => {
    const plain = parsePromptRootZone('M1(1500,500,730)EbFS2V[30,70](T,)');
    expect(parsePromptRootZone('M1(1500,500,730)Zg(60,60)WEbFS2V[30,70](T,)')).toEqual(plain);
  });
});

import { describe, expect, it } from 'vitest';
import type { Zone } from '@/components/configurator/ZoneEditor/types';
import { DEFAULT_HANDLE_DEFAULTS } from './handles';
import { checkModelPrompt, parsePromptRootZone, parsePromptWholeDoor } from './promptZones';
import { buildFurniturePromptText, buildZonePrompt, type FurniturePromptInput } from './promptWriter';
import { getChildRatios } from './zoneStats';

const OPTIONS = { deletedPanelIds: new Set<string>(), handleModels: [], handleDefaults: DEFAULT_HANDLE_DEFAULTS };

function furniture(root: Zone, extra: Partial<FurniturePromptInput> = {}): FurniturePromptInput {
  return { ...OPTIONS, type: 'M1', width: 1800, depth: 600, height: 2000, socle: 'none', root, ...extra };
}

// Ce que le texte de génération sait porter d'une zone, pour comparer un meuble à sa relecture (les identifiants
// changent, les proportions sont arrondies à 0,1 %)
function portable(zone: Zone): unknown {
  const children = zone.children ?? [];
  return {
    type: zone.type,
    // Penderie et tringle seule s'écrivent toutes deux « D » et se dessinent pareil : relues comme une penderie
    content: zone.type === 'leaf' ? (zone.hasDressing && (zone.content ?? 'empty') === 'empty' ? 'dressing' : zone.content ?? 'empty') : undefined,
    doorContent: zone.doorContent,
    hasDressing: (zone.hasDressing && zone.content !== undefined && zone.content !== 'empty' && zone.content !== 'dressing') || undefined,
    hasCableHole: zone.hasCableHole || undefined,
    nicheOffset: zone.nicheOffset || undefined,
    handleOrientation: zone.handleOrientation,
    handleType: zone.handleType,
    handleHidden: zone.handleHidden || undefined,
    keepDividers: zone.keepDividers || undefined,
    ratios: children.length > 1 ? getChildRatios(zone).map((ratio) => Math.round(ratio * 10) / 10) : undefined,
    children: children.length ? children.map(portable) : undefined,
  };
}

function roundTrip(root: Zone) {
  const text = buildFurniturePromptText(furniture(root));
  return { text, read: parsePromptRootZone(text) };
}

// Meuble qui utilise tout ce que le configurateur sait mettre dans une case ou un groupe
const EVERYTHING: Zone = {
  id: 'root',
  type: 'vertical',
  splitRatios: [27.5, 27.5, 45],
  children: [
    {
      id: 'a',
      type: 'horizontal',
      splitRatios: [48, 26, 26],
      children: [
        { id: 'a0', type: 'leaf', content: 'door', handleOrientation: 'vertical' },
        { id: 'a1', type: 'leaf', content: 'niche', nicheOffset: -20, hasCableHole: true },
        { id: 'a2', type: 'leaf', content: 'drawer', handleOrientation: 'horizontal' },
      ],
    },
    {
      id: 'b',
      type: 'horizontal',
      doorContent: 'door_right',
      handleOrientation: 'vertical',
      splitRatio: 62.6,
      children: [
        { id: 'b0', type: 'leaf', content: 'empty', hasDressing: true },
        { id: 'b1', type: 'leaf', content: 'push_drawer' },
      ],
    },
    {
      id: 'c',
      type: 'horizontal',
      splitRatios: [44, 6, 6, 44],
      children: [
        { id: 'c0', type: 'leaf', content: 'sliding_door', hasDressing: true },
        { id: 'c1', type: 'leaf', content: 'drawer', handleHidden: true },
        { id: 'c2', type: 'leaf', content: 'drawer' },
        { id: 'c3', type: 'leaf', content: 'dressing' },
      ],
    },
  ],
};

describe('buildFurniturePromptText', () => {
  it('writes the same options everywhere, in the order the generator expects', () => {
    const text = buildFurniturePromptText(
      furniture({ id: 'root', type: 'leaf', content: 'empty' }, { roundedLeft: { width: 60, depth: 60 }, socle: 'wood' })
    );
    expect(text).toBe('M1(1800,600,2000)Zg(60,60)EbFS2');
  });

  it('writes the worktop (W) before the rounded edges, which go under it, and the height of the wood box (S2(height))', () => {
    const root: Zone = { id: 'root', type: 'leaf', content: 'empty' };
    const text = buildFurniturePromptText(
      furniture(root, { roundedLeft: { width: 60, depth: 60 }, worktop: true, socle: 'wood', socleHeight: 120 })
    );
    expect(text).toBe('M1(1800,600,2000)WZg(60,60)EbFS2(120)');
    expect(buildFurniturePromptText(furniture(root, { socle: 'wood', socleHeight: 100 }))).toBe('M1(1800,600,2000)EbFS2(100)');
    // Pieds métal : toujours « S », sans hauteur
    expect(buildFurniturePromptText(furniture(root, { socle: 'metal', socleHeight: 150 }))).toBe('M1(1800,600,2000)EbFS');
    expect(buildFurniturePromptText(furniture(root, { socle: 'none', socleHeight: 150 }))).toBe('M1(1800,600,2000)EbF');
  });

  it('reads the structure back the same with a worktop and a wood box height in the options', () => {
    const root: Zone = {
      id: 'root',
      type: 'vertical',
      children: [
        { id: 'a', type: 'leaf', content: 'drawer' },
        { id: 'b', type: 'leaf', content: 'empty' },
      ],
    };
    const plain = buildFurniturePromptText(furniture(root));
    const equipped = buildFurniturePromptText(furniture(root, { worktop: true, socle: 'wood', socleHeight: 150, doorType: 'double' }));
    expect(equipped).toContain('WEbFS2(150)P2');
    expect(portable(parsePromptRootZone(equipped))).toEqual(portable(parsePromptRootZone(plain)));
    expect(parsePromptWholeDoor(equipped)).toEqual({ doorType: 'double', doorSide: 'left' });
  });

  it('always writes the sides and the top (E), which the generator otherwise never builds', () => {
    expect(buildFurniturePromptText(furniture({ id: 'root', type: 'leaf' }))).toContain('EbF');
  });

  it('keeps the type of the model, but writes M1 for the generator, which reads M2 to M5 as other shapes', () => {
    const root: Zone = { id: 'root', type: 'leaf' };
    expect(buildFurniturePromptText(furniture(root, { type: 'M2' }))).toMatch(/^M2\(1800,600,2000\)/);
    expect(buildFurniturePromptText(furniture(root, { type: 'M2', forGenerator: true }))).toMatch(/^M1\(1800,600,2000\)/);
    expect(buildFurniturePromptText(furniture(root, { type: '42' }))).toMatch(/^M1\(/);
  });

  it('writes the door of the whole furniture only when no compartment has its own door', () => {
    const plain: Zone = { id: 'root', type: 'vertical', children: [{ id: 'a', type: 'leaf' }, { id: 'b', type: 'leaf' }] };
    const text = buildFurniturePromptText(furniture(plain, { doorType: 'single', doorSide: 'right' }));
    expect(text).toBe('M1(1800,600,2000)EbFPdV2(,)');
    expect(parsePromptWholeDoor(text)).toEqual({ doorType: 'single', doorSide: 'right' });

    const withDoor: Zone = { ...plain, children: [{ id: 'a', type: 'leaf', content: 'mirror_door' }, { id: 'b', type: 'leaf' }] };
    expect(buildFurniturePromptText(furniture(withDoor, { doorType: 'double' }))).toBe('M1(1800,600,2000)EbFV2(Pm,)');
  });

  it('no longer loses a door covering the whole division tree', () => {
    const root: Zone = { id: 'root', type: 'vertical', doorContent: 'door', children: [{ id: 'a', type: 'leaf' }, { id: 'b', type: 'leaf' }] };
    expect(buildFurniturePromptText(furniture(root))).toBe('M1(1800,600,2000)EbFPg(V2(,))');
    expect(parsePromptRootZone('M1(1800,600,2000)EbFPg(V2(,))')).toMatchObject({ type: 'vertical', doorContent: 'door' });
  });

  it('writes proportions to 0.1 %, not to 1 % (10 mm on a 2 m furniture)', () => {
    const root: Zone = { id: 'root', type: 'vertical', splitRatio: 37.4, children: [{ id: 'a', type: 'leaf' }, { id: 'b', type: 'leaf' }] };
    expect(buildZonePrompt(root, OPTIONS)).toBe('V[374,626](,)');
  });

  it('writes a division without any remaining board as VI / HI', () => {
    const root: Zone = { id: 'root', type: 'vertical', children: [{ id: 'a', type: 'leaf' }, { id: 'b', type: 'leaf' }] };
    expect(buildZonePrompt(root, { ...OPTIONS, deletedPanelIds: new Set(['separator-v-v0-0']) })).toBe('VI2(,)');
  });

  it('produces a prompt the model check accepts', () => {
    expect(checkModelPrompt(buildFurniturePromptText(furniture(EVERYTHING)))).toEqual([]);
  });
});

describe('aller-retour : écrire puis relire un meuble', () => {
  it('retrouve tout ce que le texte porte, case par case', () => {
    const { text, read } = roundTrip(EVERYTHING);
    expect(text).toBe(
      'M1(1800,600,2000)EbFV[275,275,450](H[260,260,480](T2,n(-20)c,Pg1),Pd1(H[374,626](To,D)),H[440,120,440](D,HI[60,60](T,T0),PcD))'
    );
    expect(portable(read)).toEqual(portable(EVERYTHING));
  });

  it('garde la planche entre deux tiroirs quand le client la demande', () => {
    const root: Zone = {
      id: 'root',
      type: 'horizontal',
      keepDividers: true,
      children: [
        { id: 'a', type: 'leaf', content: 'drawer' },
        { id: 'b', type: 'leaf', content: 'drawer' },
      ],
    };
    const { text, read } = roundTrip(root);
    expect(text).toContain('H2(T,T)');
    expect(read.keepDividers).toBe(true);
    // Sans ce choix, les deux tiroirs sont sans planche, et la relecture aussi
    const plain = roundTrip({ ...root, keepDividers: undefined });
    expect(plain.text).toContain('HI2(T,T)');
    expect(plain.read.keepDividers).toBeUndefined();
  });

  it('retrouve une porte sur un seul compartiment du meuble entier', () => {
    for (const content of ['door', 'door_right', 'door_double', 'sliding_door', 'mirror_door', 'push_door'] as const) {
      const root: Zone = { id: 'root', type: 'vertical', children: [{ id: 'a', type: 'leaf', content }, { id: 'b', type: 'leaf' }] };
      expect(roundTrip(root).read.children![0].content, content).toBe(content);
    }
  });
});

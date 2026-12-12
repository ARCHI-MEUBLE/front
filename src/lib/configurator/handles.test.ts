import { describe, expect, it } from 'vitest';
import type { Zone } from '@/components/configurator/ZoneEditor/types';
import {
  canRemoveHandle,
  clearZoneHandles,
  DEFAULT_HANDLE_DEFAULTS,
  firstFlushModel,
  handleFacadeKind,
  handlePromptCode,
  isFlushHandle,
  listHandleFacades,
  parseHandleDefaults,
  resolveZoneHandle,
  setKindHidden,
  setZoneHandle,
  shapeHasOrientation,
  summarizeHandles,
  withFurnitureHandles,
  zoneHandleFromPromptCode,
  type HandleModel,
} from './handles';

const BAR: HandleModel = { id: 1, name: 'Barre ronde noire', shape: 'bar', finish_hex: '#1C1C1C', length_mm: 160, image_url: null, position: 1 };
const BRASS: HandleModel = { id: 2, name: 'Barre plate laiton', shape: 'flat_bar', finish_hex: '#B08D57', length_mm: 192, image_url: null, position: 2 };
const KNOB: HandleModel = { id: 3, name: 'Bouton', shape: 'knob', finish_hex: '#C9CCCF', length_mm: null, image_url: null, position: 3 };
const MODELS = [BAR, BRASS, KNOB];

const leaf = (id: string, extra: Partial<Zone> = {}): Zone => ({ id, type: 'leaf', ...extra });

// Une porte de groupe sur deux étagères, un tiroir, une porte push et une niche
const furniture = (): Zone => ({
  id: 'root',
  type: 'vertical',
  children: [
    { id: 'group', type: 'horizontal', doorContent: 'door', children: [leaf('a', { content: 'shelf' }), leaf('b', { content: 'shelf' })] },
    leaf('drawer', { content: 'drawer' }),
    leaf('push', { content: 'push_door' }),
    leaf('niche', { content: 'niche' }),
    leaf('double', { content: 'door_double' }),
  ],
});

describe('handleFacadeKind', () => {
  it('finds doors (leaf or group) and drawers, never push fronts or niches', () => {
    expect(handleFacadeKind(leaf('x', { content: 'door' }))).toBe('door');
    expect(handleFacadeKind(leaf('x', { content: 'mirror_door_right' }))).toBe('door');
    expect(handleFacadeKind(leaf('x', { content: 'drawer' }))).toBe('drawer');
    expect(handleFacadeKind(leaf('x', { content: 'push_drawer' }))).toBeNull();
    expect(handleFacadeKind(leaf('x', { content: 'push_door' }))).toBeNull();
    expect(handleFacadeKind(leaf('x', { content: 'niche' }))).toBeNull();
    expect(handleFacadeKind({ id: 'g', type: 'vertical', doorContent: 'door_right', children: [] })).toBe('door');
    expect(handleFacadeKind({ id: 'g', type: 'vertical', doorContent: 'push_door', children: [] })).toBeNull();
  });

  it('lists every front with a handle', () => {
    expect(listHandleFacades(furniture()).map((f) => `${f.zone.id}:${f.kind}`)).toEqual(['group:door', 'drawer:drawer', 'double:door']);
  });
});

describe('resolveZoneHandle', () => {
  it('follows the furniture choice: model and orientation by front type', () => {
    const defaults = { modelId: 2, doorOrientation: 'horizontal' as const, drawerOrientation: 'vertical' as const };
    expect(resolveZoneHandle(leaf('d', { content: 'door' }), 'door', MODELS, defaults)).toEqual({
      model: BRASS,
      legacyType: null,
      orientation: 'horizontal',
      customized: false,
    });
    expect(resolveZoneHandle(leaf('t', { content: 'drawer' }), 'drawer', MODELS, defaults).orientation).toBe('vertical');
  });

  it('uses the first model when none (or a removed one) is chosen', () => {
    expect(resolveZoneHandle(leaf('d', { content: 'door' }), 'door', MODELS, DEFAULT_HANDLE_DEFAULTS).model).toBe(BAR);
    expect(resolveZoneHandle(leaf('d', { content: 'door' }), 'door', MODELS, { ...DEFAULT_HANDLE_DEFAULTS, modelId: 99 }).model).toBe(BAR);
    expect(resolveZoneHandle(leaf('d', { content: 'door' }), 'door', [], DEFAULT_HANDLE_DEFAULTS).model).toBeNull();
  });

  it('lets a front override the model, the orientation, or both', () => {
    const zone = leaf('d', { content: 'door', handleModelId: 3, handleOrientation: 'horizontal' });
    expect(resolveZoneHandle(zone, 'door', MODELS, DEFAULT_HANDLE_DEFAULTS)).toEqual({
      model: KNOB,
      legacyType: null,
      orientation: 'horizontal',
      customized: true,
    });
    const onlyOrientation = leaf('d', { content: 'door', handleOrientation: 'horizontal' });
    expect(resolveZoneHandle(onlyOrientation, 'door', MODELS, { ...DEFAULT_HANDLE_DEFAULTS, modelId: 2 }).model).toBe(BRASS);
  });

  it('keeps the legacy look of a front saved before handle models', () => {
    expect(resolveZoneHandle(leaf('d', { content: 'door', handleType: 'horizontal_bar' }), 'door', MODELS, DEFAULT_HANDLE_DEFAULTS)).toEqual({
      model: null,
      legacyType: 'horizontal_bar',
      orientation: 'horizontal',
      customized: true,
    });
  });
});

describe('prompt code', () => {
  it('is only written for fronts with their own choice, as before', () => {
    expect(handlePromptCode(leaf('d', { content: 'door' }), 'door', MODELS, DEFAULT_HANDLE_DEFAULTS)).toBe('');
    expect(handlePromptCode(leaf('d', { content: 'door', handleOrientation: 'vertical' }), 'door', MODELS, DEFAULT_HANDLE_DEFAULTS)).toBe('1');
    expect(handlePromptCode(leaf('d', { content: 'drawer', handleModelId: 2, handleOrientation: 'horizontal' }), 'drawer', MODELS, DEFAULT_HANDLE_DEFAULTS)).toBe('2');
    expect(handlePromptCode(leaf('d', { content: 'door', handleModelId: 3 }), 'door', MODELS, DEFAULT_HANDLE_DEFAULTS)).toBe('3');
    expect(handlePromptCode(leaf('d', { content: 'door', handleType: 'recessed' }), 'door', MODELS, DEFAULT_HANDLE_DEFAULTS)).toBe('4');
  });

  it('reads the codes back', () => {
    expect(zoneHandleFromPromptCode('1')).toEqual({ handleOrientation: 'vertical' });
    expect(zoneHandleFromPromptCode('2')).toEqual({ handleOrientation: 'horizontal' });
    expect(zoneHandleFromPromptCode('3')).toEqual({ handleType: 'knob' });
    expect(zoneHandleFromPromptCode('4')).toEqual({ handleType: 'recessed' });
    expect(zoneHandleFromPromptCode('7')).toEqual({});
  });
});

describe('shapes', () => {
  const RECESSED: HandleModel = { id: 4, name: 'Encastrée', shape: 'recessed', finish_hex: '#B08D57', length_mm: null, image_url: null, position: 4 };
  const CUP: HandleModel = { id: 5, name: 'Cuvette', shape: 'cup', finish_hex: '#C9CCCF', length_mm: 92, image_url: null, position: 5 };
  const LEATHER: HandleModel = { id: 6, name: 'Cuir', shape: 'leather', finish_hex: '#A9703F', length_mm: 224, image_url: null, position: 6 };

  it('gives a direction to every shape but the knob and the round recessed pull', () => {
    expect(['bar', 'flat_bar', 'profile', 'cup', 'leather'].every((shape) => shapeHasOrientation(shape as HandleModel['shape']))).toBe(true);
    expect(shapeHasOrientation('knob')).toBe(false);
    expect(shapeHasOrientation('recessed')).toBe(false);
  });

  it('counts cups, round recessed pulls and the HEXXA profile as recessed, never a profile that sticks out', () => {
    const hexxa: HandleModel = { id: 7, name: 'HEXXA blanc, longueur 1100', shape: 'profile', finish_hex: '#E8E8E8', length_mm: 1100, image_url: null, position: 7 };
    const alu: HandleModel = { id: 8, name: 'Profil aluminium', shape: 'profile', finish_hex: '#C9CCCF', length_mm: 200, image_url: null, position: 8 };
    expect([RECESSED, CUP, hexxa].every(isFlushHandle)).toBe(true);
    expect([alu, LEATHER, BAR, KNOB, null].some(isFlushHandle)).toBe(false);
    expect(isFlushHandle({ ...BAR, name: 'Barre hexxa' })).toBe(false);
  });

  it('puts the round recessed pull on a sliding door by default, even after a cup or HEXXA in the catalogue', () => {
    const hexxa: HandleModel = { id: 7, name: 'HEXXA blanc, longueur 200', shape: 'profile', finish_hex: '#E8E8E8', length_mm: 200, image_url: null, position: 7 };
    const sliding = leaf('s', { content: 'sliding_door' });
    expect(firstFlushModel([BAR, hexxa, CUP, RECESSED])).toBe(RECESSED);
    expect(firstFlushModel([BAR, hexxa, CUP])).toBe(hexxa);
    expect(firstFlushModel([BAR, KNOB])).toBeNull();
    expect(resolveZoneHandle(sliding, 'door', [BAR, hexxa, CUP, RECESSED], { ...DEFAULT_HANDLE_DEFAULTS, modelId: 1 }).model).toBe(RECESSED);
    // Un choix encastré du meuble reste prioritaire
    expect(resolveZoneHandle(sliding, 'door', [BAR, hexxa, CUP, RECESSED], { ...DEFAULT_HANDLE_DEFAULTS, modelId: 5 }).model).toBe(CUP);
  });

  it('writes the recessed code for a recessed model and a directional code for the others', () => {
    const own = (modelId: number) => leaf('d', { content: 'door', handleModelId: modelId });
    const models = [RECESSED, CUP, LEATHER];
    expect(handlePromptCode(own(4), 'door', models, DEFAULT_HANDLE_DEFAULTS)).toBe('4');
    expect(handlePromptCode(own(5), 'door', models, DEFAULT_HANDLE_DEFAULTS)).toBe('1');
    expect(handlePromptCode(own(6), 'door', models, DEFAULT_HANDLE_DEFAULTS)).toBe('1');
  });
});

describe('parseHandleDefaults', () => {
  it('keeps valid values and drops the rest', () => {
    expect(parseHandleDefaults({ modelId: 4, doorOrientation: 'horizontal', drawerOrientation: 'vertical' })).toEqual({
      modelId: 4,
      doorOrientation: 'horizontal',
      drawerOrientation: 'vertical',
    });
    expect(parseHandleDefaults({ modelId: '4', doorOrientation: 'diagonal' })).toEqual(DEFAULT_HANDLE_DEFAULTS);
    expect(parseHandleDefaults(null)).toEqual(DEFAULT_HANDLE_DEFAULTS);
    expect(parseHandleDefaults({ modelId: -1 })).toEqual(DEFAULT_HANDLE_DEFAULTS);
  });
});

describe('withFurnitureHandles', () => {
  it('brings the handles back on a furniture where they were all removed', () => {
    const removed = { ...DEFAULT_HANDLE_DEFAULTS, noHandles: true };
    const drawer = leaf('t', { content: 'drawer' });
    expect(resolveZoneHandle(drawer, 'drawer', MODELS, { ...removed, modelId: 2 }).model).toBeNull();

    const chosen = { ...withFurnitureHandles(removed), modelId: 2 };
    expect(chosen).not.toHaveProperty('noHandles');
    expect(resolveZoneHandle(drawer, 'drawer', MODELS, chosen).model).toBe(BRASS);
  });

  it('leaves defaults that still have their handles untouched', () => {
    const defaults = { ...DEFAULT_HANDLE_DEFAULTS, modelId: 2 };
    expect(withFurnitureHandles(defaults)).toBe(defaults);
  });
});

describe('editing', () => {
  it('sets and resets the handle of one front, dropping the legacy type', () => {
    const root = furniture();
    root.children![1] = leaf('drawer', { content: 'drawer', handleType: 'knob' });
    const set = setZoneHandle(root, 'drawer', { modelId: 2, orientation: 'vertical' });
    expect(set.children![1]).toEqual(leaf('drawer', { content: 'drawer', handleModelId: 2, handleOrientation: 'vertical' }));
    expect(set.children![0]).toBe(root.children![0]);
    expect(setZoneHandle(set, 'drawer', null).children![1]).toEqual(leaf('drawer', { content: 'drawer' }));
  });

  it('clears own choices on the targeted fronts only', () => {
    let root = furniture();
    root = setZoneHandle(root, 'group', { modelId: 3, orientation: 'horizontal' });
    root = setZoneHandle(root, 'drawer', { modelId: 2, orientation: 'vertical' });
    const doorsReset = clearZoneHandles(root, ['orientation'], 'door');
    expect(doorsReset.children![0]).toMatchObject({ handleModelId: 3 });
    expect(doorsReset.children![0].handleOrientation).toBeUndefined();
    expect(doorsReset.children![1]).toMatchObject({ handleModelId: 2, handleOrientation: 'vertical' });
    const allModels = clearZoneHandles(root, ['model']);
    expect(listHandleFacades(allModels).some((f) => f.zone.handleModelId !== undefined)).toBe(false);
  });
});

describe('summarizeHandles', () => {
  it('names the models used, with orientation and counts when mixed', () => {
    const defaults = { modelId: 1, doorOrientation: 'vertical' as const, drawerOrientation: 'horizontal' as const };
    expect(summarizeHandles(leaf('d', { content: 'door' }), MODELS, defaults)).toBe('Barre ronde noire (verticale)');
    expect(summarizeHandles(furniture(), MODELS, defaults)).toBe('Barre ronde noire (verticale) ×2, Barre ronde noire (horizontale) ×1');
    const knobbed = setZoneHandle(leaf('d', { content: 'door' }), 'd', { modelId: 3, orientation: null });
    expect(summarizeHandles(knobbed, MODELS, defaults)).toBe('Bouton');
    expect(summarizeHandles(leaf('x', { content: 'push_door' }), MODELS, defaults)).toBeNull();
  });
});

describe('push latch system and sliding doors', () => {
  const POUSSOIR_FLUSH: HandleModel = { id: 9, name: 'Cuvette ronde', shape: 'recessed', finish_hex: '#C9CCCF', length_mm: null, image_url: null, position: 9 };
  const models = [BAR, POUSSOIR_FLUSH];
  const noHandles = { ...DEFAULT_HANDLE_DEFAULTS, noHandles: true };
  const sliding = () => leaf('s', { content: 'sliding_door' });
  const mixed = (): Zone => ({
    id: 'root',
    type: 'vertical',
    children: [leaf('door', { content: 'door' }), leaf('s', { content: 'sliding_door' }), leaf('drawer', { content: 'drawer' })],
  });

  it('refuses to remove the handle of a sliding door only', () => {
    expect(canRemoveHandle(sliding())).toBe(false);
    expect(canRemoveHandle(leaf('d', { content: 'door' }))).toBe(true);
    expect(canRemoveHandle(leaf('t', { content: 'drawer' }))).toBe(true);
    expect(canRemoveHandle({ id: 'g', type: 'vertical', doorContent: 'sliding_door', children: [] })).toBe(false);
  });

  it('keeps the recessed handle of a sliding door when the whole furniture goes handle-free', () => {
    const resolved = resolveZoneHandle(sliding(), 'door', models, noHandles);
    expect(resolved.hidden).toBeUndefined();
    expect(resolved.model).toBe(POUSSOIR_FLUSH);
    // Les autres façades, elles, perdent la leur
    expect(resolveZoneHandle(leaf('d', { content: 'door' }), 'door', models, noHandles).hidden).toBe(true);
    expect(resolveZoneHandle(leaf('t', { content: 'drawer' }), 'drawer', models, noHandles).hidden).toBe(true);
  });

  it('ignores a removal left on a door that is now a sliding door', () => {
    const resolved = resolveZoneHandle(leaf('s', { content: 'sliding_door', handleHidden: true }), 'door', models, DEFAULT_HANDLE_DEFAULTS);
    expect(resolved.hidden).toBeUndefined();
    expect(resolved.model).toBe(POUSSOIR_FLUSH);
  });

  it('does not write the removal on a sliding door', () => {
    const root = mixed();
    expect(setZoneHandle(root, 's', { modelId: null, orientation: null, hidden: true })).toBe(root);
    // Une porte ordinaire, elle, le prend
    expect(setZoneHandle(root, 'door', { modelId: null, orientation: null, hidden: true }).children![0].handleHidden).toBe(true);
  });

  it('removes the handle of every door but the sliding ones', () => {
    const root = setKindHidden(mixed(), 'door', true);
    expect(root.children![0].handleHidden).toBe(true);
    expect(root.children![1].handleHidden).toBeUndefined();
    expect(setKindHidden(mixed(), 'drawer', true).children![2].handleHidden).toBe(true);
  });

  it('names the system in the summary, never for a sliding door', () => {
    expect(summarizeHandles(leaf('d', { content: 'door' }), models, noHandles)).toBe('Système push lâche');
    expect(summarizeHandles(sliding(), models, noHandles)).toBe('Cuvette ronde');
  });
});

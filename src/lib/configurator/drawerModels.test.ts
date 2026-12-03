import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DRAWER_MODEL_KEY,
  DRAWER_MODELS,
  defaultDrawerModel,
  drawerModelDisabledReason,
  isDrawerModelKey,
  resolveDrawerDepthMm,
  resolveZoneDrawerModel,
} from './drawerModels';

const byKey = (key: string) => DRAWER_MODELS.find((model) => model.key === key)!;

describe('isDrawerModelKey', () => {
  it('accepts only known catalogue keys', () => {
    expect(isDrawerModelKey('M')).toBe(true);
    expect(isDrawerModelKey('E_TUBE')).toBe(true);
    expect(isDrawerModelKey('Z')).toBe(false);
    expect(isDrawerModelKey(undefined)).toBe(false);
  });
});

describe('resolveZoneDrawerModel', () => {
  it('falls back to the default (M) when the zone has no reference, or it is unknown', () => {
    expect(resolveZoneDrawerModel({}).key).toBe(DEFAULT_DRAWER_MODEL_KEY);
    expect(resolveZoneDrawerModel({ drawerModelId: 'not-a-reference' }).key).toBe(DEFAULT_DRAWER_MODEL_KEY);
  });

  it('keeps the zone own reference when it still exists in the catalogue', () => {
    expect(resolveZoneDrawerModel({ drawerModelId: 'K' }).key).toBe('K');
  });
});

describe('resolveDrawerDepthMm', () => {
  it('picks the largest available slide that fits the usable depth', () => {
    const k = byKey('K'); // 300..600
    expect(resolveDrawerDepthMm(k, 520)).toBe(500);
    expect(resolveDrawerDepthMm(k, 600)).toBe(600);
    expect(resolveDrawerDepthMm(k, 601)).toBe(600);
  });

  it('falls back to the usable depth itself when nothing fits, so the box never pokes through the back', () => {
    const n = byKey('N'); // 400..550 only
    expect(resolveDrawerDepthMm(n, 380)).toBe(380);
  });
});

describe('drawerModelDisabledReason', () => {
  it('is undefined once the shortest slide of the model fits', () => {
    const n = byKey('N'); // shortest 400
    expect(drawerModelDisabledReason(n, 400)).toBeUndefined();
    expect(drawerModelDisabledReason(n, 550)).toBeUndefined();
  });

  it('flags a model whose shortest slide does not fit the furniture', () => {
    const n = byKey('N'); // shortest 400
    expect(drawerModelDisabledReason(n, 350)).toMatch(/profondeur/i);
  });

  it('M never gets disabled: it covers the full depth range', () => {
    const m = defaultDrawerModel();
    expect(drawerModelDisabledReason(m, 270)).toBeUndefined();
  });
});

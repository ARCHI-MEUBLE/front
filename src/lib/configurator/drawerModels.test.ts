import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DRAWER_MODEL_KEY,
  DRAWER_MODELS,
  DRAWER_TUBE_SIZE_MM,
  DRAWER_WALL_THICKNESS_MM,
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

  it('announces the minimum FURNITURE depth: the side walls plus the facade, back panel and clearance', () => {
    const n = byKey('N'); // shortest 400
    expect(drawerModelDisabledReason(n, 350)).toContain('min 40 cm');
    // applique : 400 + 29 mm = 429 mm, arrondi au cm supérieur ; encastré : 400 + 56 mm = 456 mm
    expect(drawerModelDisabledReason(n, 350, 29)).toContain('min 43 cm');
    expect(drawerModelDisabledReason(n, 350, 56)).toContain('min 46 cm');
  });

  it('M never gets disabled: it covers the full depth range', () => {
    const m = defaultDrawerModel();
    expect(drawerModelDisabledReason(m, 270)).toBeUndefined();
  });
});

describe('tube des références E Tube', () => {
  it('fait la moitié de l’épaisseur de la paroi latérale, et cette épaisseur en hauteur (14 × 28 mm)', () => {
    expect(DRAWER_TUBE_SIZE_MM.width).toBe(DRAWER_WALL_THICKNESS_MM / 2);
    expect(DRAWER_TUBE_SIZE_MM.height).toBe(DRAWER_WALL_THICKNESS_MM);
    expect(DRAWER_TUBE_SIZE_MM).toEqual({ width: 14, height: 28 });
  });

  it('tient dans la hauteur de paroi d’une référence E, au-dessus de la plaque basse (celle de la M)', () => {
    const tube = byKey('E_TUBE');
    expect(tube.topStyle).toBe('tube');
    expect(tube.sideHeightMm - byKey('M').sideHeightMm).toBeGreaterThanOrEqual(DRAWER_TUBE_SIZE_MM.height);
  });

  it('n’existe que sur E Tube', () => {
    expect(DRAWER_MODELS.filter((model) => model.topStyle === 'tube').map((model) => model.key)).toEqual(['E_TUBE']);
  });
});

describe('hauteur minimale du compartiment', () => {
  it('est fixée par référence : N 85,5 mm, M 108 mm, K 146 mm, les trois E 209 mm', () => {
    expect(DRAWER_MODELS.map((model) => [model.key, model.minHeightMm])).toEqual([
      ['N', 85.5],
      ['M', 108],
      ['K', 146],
      ['E_TUBE', 209],
      ['E_BOXCAP', 209],
      ['E_BOXCOVER', 209],
    ]);
  });

  it('laisse toujours la place des parois', () => {
    for (const model of DRAWER_MODELS) expect(model.minHeightMm).toBeGreaterThan(model.sideHeightMm);
  });

  it('grise une référence trop haute pour le compartiment, avec la hauteur minimale au 0,1 cm supérieur', () => {
    expect(drawerModelDisabledReason(byKey('M'), 600, 0, 100)).toBe('Compartiment trop bas (min 10,8 cm)');
    expect(drawerModelDisabledReason(byKey('N'), 600, 0, 80)).toBe('Compartiment trop bas (min 8,6 cm)');
    expect(drawerModelDisabledReason(byKey('E_TUBE'), 600, 0, 150)).toBe('Compartiment trop bas (min 20,9 cm)');
  });

  it('tolère 0,5 mm, comme les autres limites, et ignore une hauteur inconnue', () => {
    expect(drawerModelDisabledReason(byKey('M'), 600, 0, 108)).toBeUndefined();
    expect(drawerModelDisabledReason(byKey('M'), 600, 0, 107.5)).toBeUndefined();
    expect(drawerModelDisabledReason(byKey('M'), 600, 0, 107.4)).toBeDefined();
    expect(drawerModelDisabledReason(byKey('K'), 600)).toBeUndefined();
  });

  it('annonce la profondeur d’abord, quand les deux manquent', () => {
    expect(drawerModelDisabledReason(byKey('N'), 350, 29, 50)).toMatch(/Profondeur du meuble insuffisante \(min 43 cm\)/);
  });
});

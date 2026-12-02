import { describe, expect, it } from 'vitest';
import type { FacadeMaterial } from '@/types/facade';
import { facadeColorGroups, facadeColorLabel, isSameFacadeColor } from './facadeColors';

const colour = (id: number, material?: string): FacadeMaterial => ({
  id,
  sample_color_id: id,
  name: `Teinte ${id}`,
  material,
  color_hex: '#000000',
  price_per_m2: 95,
});

describe('facadeColorGroups', () => {
  it('groups the sample colours by material, in the samples order, with readable labels', () => {
    const groups = facadeColorGroups([colour(1, 'Agglomere'), colour(2, 'MDF + revetement (melamine)'), colour(3, 'agglomere ')]);
    expect(groups.map((group) => group.label)).toEqual(['Aggloméré', 'MDF + revêtement (mélaminé)']);
    expect(groups[0].colors.map((color) => color.id)).toEqual([1, 3]);
  });

  it('keeps colours without a material together', () => {
    expect(facadeColorGroups([colour(1), colour(2)])).toEqual([{ key: '', label: 'Autres', colors: [colour(1), colour(2)] }]);
  });
});

describe('isSameFacadeColor', () => {
  it('compares sample colours by reference and legacy materials by id', () => {
    expect(isSameFacadeColor(colour(4), { ...colour(4), name: 'Autre nom' })).toBe(true);
    expect(isSameFacadeColor(colour(4), { ...colour(5), id: 4 })).toBe(false);
    const legacy = { id: 4, name: 'Chêne', color_hex: '#fff', price_per_m2: 150 };
    expect(isSameFacadeColor(legacy, { ...legacy })).toBe(true);
    expect(isSameFacadeColor(legacy, colour(4))).toBe(false);
  });
});

describe('facadeColorLabel', () => {
  it('names the colour and its material', () => {
    expect(facadeColorLabel({ name: 'Chene naturel', material: 'Plaque bois' })).toBe('Chêne naturel · Plaqué bois');
    expect(facadeColorLabel({ name: 'Chêne' })).toBe('Chêne');
  });
});

import { describe, expect, it } from 'vitest';
import {
  PLINTH_DEFAULT_HEIGHT_MM,
  PLINTH_HEIGHTS_MM,
  parsePlinthHeight,
  plinthHeightMm,
  promptWoodPlinth,
  socleCode,
  stripSocleCode,
} from './plinth';

describe('plinth heights', () => {
  it('offers the four heights, the default being the original 100 mm', () => {
    expect([...PLINTH_HEIGHTS_MM]).toEqual([80, 100, 120, 150]);
    expect(PLINTH_DEFAULT_HEIGHT_MM).toBe(100);
  });

  it('reads a saved height, anything else giving the default', () => {
    expect(parsePlinthHeight(120)).toBe(120);
    expect(parsePlinthHeight('150')).toBe(150);
    for (const value of [undefined, null, '', 'abc', 90, 0, -80, 200, NaN, {}, [80]]) {
      expect(parsePlinthHeight(value)).toBe(100);
    }
  });

  it('gives the wood box its chosen height, and the metal feet the original one', () => {
    expect(plinthHeightMm('wood', 80)).toBe(80);
    expect(plinthHeightMm('wood', undefined)).toBe(100);
    expect(plinthHeightMm('metal', 150)).toBe(100);
  });
});

describe('generation code of the base', () => {
  it('writes S for metal feet, S2(height) for a wood box, nothing without a base', () => {
    expect(socleCode('metal', 150)).toBe('S');
    expect(socleCode('wood', 120)).toBe('S2(120)');
    expect(socleCode('wood', 'nope')).toBe('S2(100)');
    expect(socleCode('none', 120)).toBe('');
    expect(socleCode(undefined, 120)).toBe('');
  });

  it('reads the wood box back, a bare S2 meaning 100 mm like before the height was chosen', () => {
    expect(promptWoodPlinth('M1(900,500,730)EbFS2(120)V2(,)')).toBe(120);
    expect(promptWoodPlinth('M1(900,500,730)EbFS2V2(,)')).toBe(100);
    expect(promptWoodPlinth('M1(900, 500, 730) EbF S2 (150)')).toBe(150);
    // Hauteur inconnue : celle d'origine
    expect(promptWoodPlinth('M1(900,500,730)EbFS2(95)')).toBe(100);
    expect(promptWoodPlinth('M1(900,500,730)EbFS')).toBeNull();
    expect(promptWoodPlinth('M1(900,500,730)EbF')).toBeNull();
  });

  it('removes the code of the base, height included, from the options', () => {
    expect(stripSocleCode('WEbFS2(120)')).toBe('WEbF');
    expect(stripSocleCode('EbFS2')).toBe('EbF');
    expect(stripSocleCode('EbFS')).toBe('EbF');
    expect(stripSocleCode('Zg(60,60)EbF')).toBe('Zg(60,60)EbF');
  });

  it('stays readable after a round trip', () => {
    for (const height of PLINTH_HEIGHTS_MM) {
      const prompt = `M1(900,500,730)EbF${socleCode('wood', height)}V2(,)`;
      expect(promptWoodPlinth(prompt)).toBe(height);
    }
  });
});

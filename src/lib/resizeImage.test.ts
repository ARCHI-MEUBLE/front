import { describe, expect, it } from 'vitest';
import { needsResize, targetSize } from './resizeImage';

describe('resizeImage', () => {
  it('keeps the proportions and never enlarges a small image', () => {
    expect(targetSize(4000, 3000)).toEqual({ width: 2000, height: 1500 });
    expect(targetSize(3000, 6000)).toEqual({ width: 1000, height: 2000 });
    expect(targetSize(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it('only touches photos that are too heavy or too large for the 4.5 MB proxy', () => {
    expect(needsResize({ size: 500_000 }, 1200, 800)).toBe(false);
    expect(needsResize({ size: 4_000_000 }, 1200, 800)).toBe(true);
    expect(needsResize({ size: 900_000 }, 4000, 3000)).toBe(true);
  });
});

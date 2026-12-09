import { describe, expect, it } from 'vitest';
import { LED_COLORS, LED_DEFAULT_COLOR, LED_LIT_SIZE_M, LED_SENSOR_SIZE_M, LED_SIZE_M, LED_SIZE_MM, parseLedColor } from './zoneLight';

describe('parseLedColor', () => {
  it('keeps white and black', () => {
    expect(LED_COLORS).toEqual(['white', 'black']);
    expect(parseLedColor('white')).toBe('white');
    expect(parseLedColor('black')).toBe('black');
  });

  it('gives white to anything else: no value, or a value that nothing guarantees in a saved configuration', () => {
    expect(LED_DEFAULT_COLOR).toBe('white');
    for (const value of [undefined, null, '', 'Black', 'red', 0, {}]) {
      expect(parseLedColor(value), String(value)).toBe('white');
    }
  });
});

describe('LED spot size', () => {
  it('is the 88 × 67 mm, 17 mm thick product', () => {
    expect(LED_SIZE_MM).toEqual({ width: 88, depth: 67, height: 17 });
    expect(LED_SIZE_M.width).toBeCloseTo(0.088, 6);
    expect(LED_SIZE_M.depth).toBeCloseTo(0.067, 6);
    expect(LED_SIZE_M.height).toBeCloseTo(0.017, 6);
  });

  it('holds the rectangle of light and the sensor side by side inside the housing', () => {
    const half = LED_SIZE_M.width / 2;
    const litLeft = LED_LIT_SIZE_M.offsetX - LED_LIT_SIZE_M.width / 2;
    const litRight = LED_LIT_SIZE_M.offsetX + LED_LIT_SIZE_M.width / 2;
    const sensorLeft = LED_SENSOR_SIZE_M.offsetX - LED_SENSOR_SIZE_M.width / 2;
    const sensorRight = LED_SENSOR_SIZE_M.offsetX + LED_SENSOR_SIZE_M.width / 2;
    expect(litLeft).toBeGreaterThan(-half);
    expect(sensorRight).toBeLessThanOrEqual(half + 1e-9);
    // Le détecteur est à droite du rectangle de lumière, sans le recouvrir
    expect(sensorLeft).toBeGreaterThan(litRight);
    expect(LED_LIT_SIZE_M.depth).toBeLessThan(LED_SIZE_M.depth);
  });
});

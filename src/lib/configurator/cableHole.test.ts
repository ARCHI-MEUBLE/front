import { describe, expect, it } from 'vitest';
import {
  CABLE_HOLE_ABOVE_FLOOR_M,
  CABLE_HOLE_DISC_Z_M,
  CABLE_HOLE_RADIUS_M,
  CABLE_HOLE_RIM_SINK_M,
  CABLE_HOLE_RIM_TUBE_M,
  CABLE_HOLE_RIM_Z_M,
  cableHoleCenter,
} from './cableHole';

// Fond dans une rainure de 20 mm, dessiné sur 4 mm : sa face avant est à 24 mm du bord arrière du meuble
const BACK_PANEL_THICKNESS = 0.024;

describe('cableHoleCenter', () => {
  it('sits on the front face of the back panel, not at the rear edge of the furniture', () => {
    const [, , z] = cableHoleCenter({ x: 0, y: 0, height: 0.4, depth: 0.5, backPanelThickness: BACK_PANEL_THICKNESS });
    const rearEdge = -0.5 / 2;
    expect(z).toBeCloseTo(rearEdge + 0.024, 6);
    expect(z).toBeGreaterThan(rearEdge);
  });

  it('follows the depth of the furniture', () => {
    const deep = cableHoleCenter({ x: 0, y: 0, height: 0.4, depth: 0.8, backPanelThickness: BACK_PANEL_THICKNESS });
    const shallow = cableHoleCenter({ x: 0, y: 0, height: 0.4, depth: 0.3, backPanelThickness: BACK_PANEL_THICKNESS });
    expect(deep[2]).toBeCloseTo(-0.4 + 0.024, 6);
    expect(shallow[2]).toBeCloseTo(-0.15 + 0.024, 6);
  });

  it('is 50 mm above the bottom of the compartment, centred across its width', () => {
    // Compartiment de 400 mm de haut centré à 1 m du sol : son bas est à 0,8 m
    const [x, y] = cableHoleCenter({ x: 0.3, y: 1, height: 0.4, depth: 0.5, backPanelThickness: BACK_PANEL_THICKNESS });
    expect(x).toBe(0.3);
    expect(y).toBeCloseTo(0.8 + CABLE_HOLE_ABOVE_FLOOR_M, 6);
  });

  it('stays inside the smallest compartment the configurator allows (100 mm)', () => {
    const [, y] = cableHoleCenter({ x: 0, y: 0.05, height: 0.1, depth: 0.5, backPanelThickness: BACK_PANEL_THICKNESS });
    expect(y - CABLE_HOLE_RADIUS_M).toBeGreaterThanOrEqual(0);
    expect(y + CABLE_HOLE_RADIUS_M).toBeLessThanOrEqual(0.1);
  });
});

describe('relief of the hole', () => {
  // La plaque du fond est dessinée sur 4 mm : tout ce qui est plus loin que 4 mm derrière sa face est caché
  const PANEL_DRAWN_MM = 0.004;

  it('sinks the rim 5 mm deeper than before, so the hole looks dug rather than bulging', () => {
    expect(CABLE_HOLE_RIM_SINK_M).toBe(0.005);
    expect(CABLE_HOLE_RIM_Z_M).toBeCloseTo(0.002 - 0.005, 6);
    // Il ne dépasse plus que de 2 mm devant la plaque, contre 7 mm avant
    expect(CABLE_HOLE_RIM_Z_M + CABLE_HOLE_RIM_TUBE_M).toBeCloseTo(0.002, 6);
  });

  it('keeps the black disc and a visible rim in front of the plate, never hidden behind it', () => {
    expect(CABLE_HOLE_DISC_Z_M).toBeGreaterThan(0);
    expect(CABLE_HOLE_DISC_Z_M).toBeLessThan(PANEL_DRAWN_MM);
    expect(CABLE_HOLE_RIM_Z_M + CABLE_HOLE_RIM_TUBE_M).toBeGreaterThan(CABLE_HOLE_DISC_Z_M);
  });
});

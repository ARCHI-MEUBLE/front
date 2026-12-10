import { describe, expect, it } from 'vitest';
import { PANEL_THICKNESS_MM, facadeAvailability, findConstraintIssues, hangingRailAvailability, splitAvailability } from './constraints';
import { checkModelPrompt } from './promptZones';
import type { Zone } from '@/components/configurator/ZoneEditor/types';

// Choix admin « Ignorer les limites physiques »
const IGNORE = { ignoreRules: true };

function leaf(id: string, extra: Partial<Zone> = {}): Zone {
  return { id, type: 'leaf', content: 'empty', ...extra };
}

describe('ignoreRules (admin)', () => {
  it('allows doors, drawers and hanging rails of any size', () => {
    expect(facadeAvailability('door', 900, 500).allowed).toBe(false);
    expect(facadeAvailability('door', 900, 500, IGNORE)).toEqual({ allowed: true });
    expect(facadeAvailability('drawer', 1500, 200, IGNORE).allowed).toBe(true);
    expect(facadeAvailability('sliding_door', 300, 300, IGNORE).allowed).toBe(true);
    expect(hangingRailAvailability(1500, 500, 300).allowed).toBe(false);
    expect(hangingRailAvailability(1500, 500, 300, IGNORE).allowed).toBe(true);
  });

  it('lets shelves span more than 1 m, still counting the minimum compartment height', () => {
    expect(splitAvailability('horizontal', 2100, 1900).maxParts).toBe(1);
    expect(splitAvailability('horizontal', 2100, 1900, PANEL_THICKNESS_MM, IGNORE).maxParts).toBe(
      splitAvailability('horizontal', 400, 1900).maxParts
    );
  });

  it('does not block the lifted rules, but keeps the furniture dimensions and the minimum compartment size', () => {
    const wideDoor: Zone = {
      id: 'root',
      type: 'horizontal',
      children: [leaf('a', { content: 'door' }), leaf('b', { content: 'dressing' })],
    };
    const dims = { width: 1400, height: 1200, depth: 400 };
    expect(findConstraintIssues(wideDoor, dims).length).toBeGreaterThan(0);
    expect(findConstraintIssues(wideDoor, dims, IGNORE)).toEqual([]);

    const tooBig = findConstraintIssues(leaf('root'), { width: 6000, height: 1200, depth: 400 }, IGNORE);
    expect(tooBig.map((issue) => issue.kind)).toEqual(['dimensions']);

    const narrow: Zone = { id: 'root', type: 'vertical', splitRatio: 95, children: [leaf('a'), leaf('b')] };
    const narrowIssues = findConstraintIssues(narrow, { width: 1000, height: 1200, depth: 400 }, IGNORE);
    expect(narrowIssues.map((issue) => issue.kind)).toEqual(['division']);
  });

  it('applies to a model prompt typed in the admin', () => {
    const prompt = 'M1(1400,400,1200)EFH2(F,F)';
    expect(checkModelPrompt(prompt).length).toBeGreaterThan(0);
    expect(checkModelPrompt(prompt, IGNORE)).toEqual([]);
  });
});

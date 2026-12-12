import { describe, expect, it } from 'vitest';
import type { Zone } from '@/components/configurator/ZoneEditor/types';
import { MAX_UNJOINTED_SPAN_MM, PANEL_MAX_LENGTH_MM, findConstraintIssues, topPanelJoints } from './constraints';
import { fixConstraintIssues } from './constraintFix';

const leaf = (id: string): Zone => ({ id, type: 'leaf', content: 'empty' });
const columns = (ratios: number[]): Zone => ({
  id: 'root',
  type: 'vertical',
  splitRatios: ratios,
  children: ratios.map((_, i) => leaf(`c${i}`)),
});

describe('topPanelJoints', () => {
  it('needs no joint while one panel covers the top', () => {
    expect(topPanelJoints(leaf('root'), 2800)).toEqual([]);
  });

  it('joins the top above the separator nearest the middle', () => {
    const joints = topPanelJoints(columns([25, 25, 25, 25]), 4000);
    expect(joints).toHaveLength(1);
    expect(joints![0]).toBeCloseTo(2000, 0);
  });

  it('keeps every piece within a panel', () => {
    const width = 5000;
    const joints = topPanelJoints(columns([20, 20, 20, 20, 20]), width)!;
    const cuts = [0, ...joints, width];
    for (let i = 1; i < cuts.length; i++) expect(cuts[i] - cuts[i - 1]).toBeLessThanOrEqual(PANEL_MAX_LENGTH_MM);
  });

  it('joins the top twice when the furniture is wider than two panels', () => {
    const width = 6000;
    const joints = topPanelJoints(columns([20, 20, 20, 20, 20]), width)!;
    expect(joints).toHaveLength(2);
    const cuts = [0, ...joints, width];
    for (let i = 1; i < cuts.length; i++) expect(cuts[i] - cuts[i - 1]).toBeLessThanOrEqual(PANEL_MAX_LENGTH_MM);
  });

  it('returns null when a part without separator is longer than a panel', () => {
    expect(topPanelJoints(leaf('root'), 3500)).toBeNull();
    expect(topPanelJoints(columns([90, 10]), 4000)).toBeNull();
  });
});

describe('furniture wider than a panel', () => {
  it('reports a part without separator wider than a panel', () => {
    const issues = findConstraintIssues(leaf('root'), { width: 3500, height: 800, depth: 400 });
    expect(issues.map((issue) => issue.message).join(' ')).toContain('sans séparation');
  });

  it('is fixed by dividing it into columns, after which the top can be joined', () => {
    const fix = fixConstraintIssues(leaf('root'), { width: 4500, height: 800, depth: 400 });
    expect(fix.remaining).toEqual([]);
    expect(fix.root.type).toBe('vertical');
    expect(topPanelJoints(fix.root, 4500)).not.toBeNull();
  });

  it('accepts columns that each fit in a panel', () => {
    expect(findConstraintIssues(columns([50, 50]), { width: 4000, height: 800, depth: 400 })).toEqual([]);
    expect(MAX_UNJOINTED_SPAN_MM).toBeLessThan(PANEL_MAX_LENGTH_MM);
  });
});

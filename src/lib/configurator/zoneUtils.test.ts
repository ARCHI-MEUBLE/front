import { describe, expect, it } from 'vitest';
import { normalizeZoneSplitRatios } from './zoneUtils';
import type { Zone } from '@/components/configurator/ZoneEditor';

function leaf(id: string): Zone {
    return { id, type: 'leaf' } as Zone;
}

describe('normalizeZoneSplitRatios', () => {
    it('leaves ratios that already sum to 100 unchanged', () => {
        const zone = { id: 'root', type: 'vertical', splitRatios: [50, 50], children: [leaf('a'), leaf('b')] } as Zone;
        const result = normalizeZoneSplitRatios(zone);
        expect(result.splitRatios).toEqual([50, 50]);
    });

    it('rescales the ratios to 100 while keeping their proportions', () => {
        const zone = { id: 'root', type: 'vertical', splitRatios: [30, 30], children: [leaf('a'), leaf('b')] } as Zone;
        const result = normalizeZoneSplitRatios(zone);
        expect(result.splitRatios!.reduce((a, b) => a + b, 0)).toBe(100);
        expect(result.splitRatios).toEqual([50, 50]);
    });

    it('never makes a share negative when the weights add up to more than 100', () => {
        // Poids écrits sur 1000 par le configurateur : avant, la dernière part devenait -580 % (un casier de -11,6 m)
        const zone = { id: 'root', type: 'horizontal', splitRatios: [112, 568, 320], children: [leaf('a'), leaf('b'), leaf('c')] } as Zone;
        const ratios = normalizeZoneSplitRatios(zone).splitRatios!;
        expect(ratios[0]).toBeCloseTo(11.2);
        expect(ratios[1]).toBeCloseTo(56.8);
        expect(ratios[2]).toBeCloseTo(32);
    });

    it('falls back to equal shares when a ratio is zero, negative or unreadable', () => {
        const zone = { id: 'root', type: 'vertical', splitRatios: [112, 568, -580], children: [leaf('a'), leaf('b'), leaf('c')] } as Zone;
        expect(normalizeZoneSplitRatios(zone).splitRatios).toEqual([100 / 3, 100 / 3, 100 / 3]);
    });

    it('brings a two-way split back between 0 and 100', () => {
        const zone = { id: 'root', type: 'horizontal', splitRatio: 691, children: [leaf('a'), leaf('b')] } as Zone;
        expect(normalizeZoneSplitRatios(zone).splitRatio).toBe(50);
        const kept = { id: 'root', type: 'horizontal', splitRatio: 30, children: [leaf('a'), leaf('b')] } as Zone;
        expect(normalizeZoneSplitRatios(kept).splitRatio).toBe(30);
    });

    it('keeps splitRatio in step with a two-entry splitRatios', () => {
        const zone = { id: 'root', type: 'vertical', splitRatio: 309, splitRatios: [309, 691], children: [leaf('a'), leaf('b')] } as Zone;
        const result = normalizeZoneSplitRatios(zone);
        expect(result.splitRatios![0]).toBeCloseTo(30.9);
        expect(result.splitRatio).toBeCloseTo(30.9);
    });

    it('recurses into children', () => {
        const child = { id: 'child', type: 'vertical', splitRatios: [40, 40], children: [leaf('a'), leaf('b')] } as Zone;
        const zone = { id: 'root', type: 'horizontal', children: [child] } as Zone;
        const result = normalizeZoneSplitRatios(zone);
        expect(result.children![0].splitRatios!.reduce((a, b) => a + b, 0)).toBe(100);
    });

    it('leaves a zone without splitRatios untouched', () => {
        const zone = leaf('a');
        expect(normalizeZoneSplitRatios(zone)).toEqual(zone);
    });
});

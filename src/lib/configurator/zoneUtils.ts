import { Zone } from '@/components/configurator/ZoneEditor';
import { weightsToPercentages } from './promptZones';

const equalShares = (count: number) => Array.from({ length: count }, () => 100 / count);

// Remet les proportions de chaque division sur 100 en gardant leurs rapports, comme le générateur Python (qui divise
// par la somme). Une proportion nulle, négative ou illisible repart sur des parts égales. Reporter l'écart sur la
// dernière part, comme avant, la rendait négative dès que les poids dépassaient 100 ([112,568,320] → -580 %).
export function normalizeZoneSplitRatios(zone: Zone): Zone {
  const normalizedZone = { ...zone };

  const ratios = zone.splitRatios;
  if (ratios && ratios.length > 0) {
    const sum = ratios.reduce((a, b) => a + b, 0);
    const valid = ratios.every((ratio) => Number.isFinite(ratio) && ratio > 0);
    if (!valid || Math.abs(sum - 100) > 1e-6) {
      const fixed = weightsToPercentages(ratios, ratios.length) ?? equalShares(ratios.length);
      normalizedZone.splitRatios = fixed;
      // Deux enfants : splitRatio suit splitRatios (voir zoneResize)
      if (zone.splitRatio !== undefined && fixed.length === 2) normalizedZone.splitRatio = fixed[0];
    }
  }

  // Part du premier de deux enfants : strictement entre 0 et 100, sinon moitié-moitié
  const split = normalizedZone.splitRatio;
  if (split !== undefined && !(Number.isFinite(split) && split > 0 && split < 100)) {
    normalizedZone.splitRatio = 50;
  }

  if (normalizedZone.children) {
    normalizedZone.children = normalizedZone.children.map(normalizeZoneSplitRatios);
  }

  return normalizedZone;
}

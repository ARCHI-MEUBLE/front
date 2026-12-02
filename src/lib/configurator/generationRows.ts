import type { Zone } from '@/components/configurator/ZoneEditor/types';
import { getChildRatios, hasDividerBetween } from './zoneStats';

// Un bloc de niveaux consécutifs d'une division horizontale, sans planche entre eux (des tiroirs voisins)
export interface GeneratorRun {
  // Indices des niveaux dans `zone.children` (de haut en bas), rangés du bas vers le haut comme le fait le générateur
  children: number[];
  // Part du bloc dans la division, et part de chacun de ses niveaux dans le bloc (proportions entières du générateur)
  weight: number;
  innerWeights: number[];
}

function hasExplicitRatios(zone: Zone): boolean {
  const count = zone.children?.length ?? 0;
  return zone.splitRatios?.length === count || (count === 2 && zone.splitRatio !== undefined);
}

// Le générateur Python (procedure_real.py) pose les planches partout dans une division (`H`) ou nulle part (`HI`).
// Quand seuls certains niveaux sont des tiroirs voisins, on les regroupe en sous-division sans planche (`HI`) dans une
// division qui garde ses planches (`H`) : les proportions du bloc sont la somme de celles de ses niveaux, et la
// hauteur utile reste la même qu'à l'écran (mêmes planches retirées). Renvoie null quand ce découpage est inutile :
// division sans tiroirs voisins (planches partout) ou composée uniquement de tiroirs (aucune planche, `HI` direct).
export function mixedRowRuns(zone: Zone): GeneratorRun[] | null {
  const children = zone.children ?? [];
  if (zone.type !== 'horizontal' || children.length < 2) return null;

  const runs: number[][] = [];
  let current = [0];
  for (let index = 1; index < children.length; index++) {
    if (hasDividerBetween(zone, index - 1)) {
      runs.push(current);
      current = [index];
    } else {
      current.push(index);
    }
  }
  runs.push(current);

  if (runs.length === 1 || runs.every((run) => run.length === 1)) return null;

  // Proportions saisies (en %) à 0,1 % près ; sans proportions saisies, tous les niveaux pèsent pareil
  const explicit = hasExplicitRatios(zone);
  const ratios = getChildRatios(zone);
  const scale = explicit ? 10 : 1;
  const share = (index: number) => (explicit ? ratios[index] : 1) * scale;

  return runs.reverse().map((run) => {
    const bottomUp = [...run].reverse();
    return {
      children: bottomUp,
      weight: Math.max(1, Math.round(bottomUp.reduce((sum, index) => sum + share(index), 0))),
      innerWeights: bottomUp.map((index) => Math.max(1, Math.round(share(index)))),
    };
  });
}

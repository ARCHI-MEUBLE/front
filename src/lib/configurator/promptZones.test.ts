import { describe, expect, it } from 'vitest';
import type { Zone } from '@/components/configurator/ZoneEditor/types';
import { mixedRowRuns } from './generationRows';
import { checkModelPrompt, parsePromptRootZone, parsePromptWholeDoor, weightsToPercentages } from './promptZones';
import { getChildRatios } from './zoneStats';

// Prompts des modèles du catalogue (serveur de dev, décembre 2026)
const CATALOGUE = [
  'M1(2000,550,2000)bFS2V[39,22,39](H[320,568,112](HI[106,106,108](T,T,T),D,),H6(,,,,,),H[16,16,56,11](,,D,))',
  'M1(2600,450,800)bFV5(,T,,T,)',
  'M1(1600,400,700)EFbV2(,)',
  'M1(2000,500,900)EFbV3(H3(T,T,T),,H3(T,T,T))',
  ' M1(1400,450,850)EFbV2(H2(T,T),)',
  ' M1(2200,450,750)EFbV4(,T,T,)',
  ' M1(1800,450,800)EFbV3(T,,T)',
  'M1(600,500,1800)bFH[235,179,587](,HI[91,88](T,T),D)',
  'M1(1500,630,2000)bFV[66,34](H[309,691](HI[189,120](To,To),P2D),H[307,693](HI[187,120](To,To),Pg(H[33,33,33](,,))))',
  'M1(2800,600,2000)bFS2V[20,20,20,20,20](Pg(H[20,20,20,20,20](,,,,)),H[20,60,20](T,D,),H[20,60,20](T,D,),H[20,60,20](T2,D,),Pd(H[20,20,20,20,20](,,,,)))',
  'M1(1960,600,1960)bFS2V[46,27,27](P21(H[23,55,22](,D,)),Pd(H[25,25,25,25](,,,)),H4(,,,))',
  'M1(2800,500,2100)bFS2V[13,26,36,26](H[17,17,17,17,17,17](,,,,,),H[17,17,17,17,17,17](To,,V[50,50](,),,,),H[16,51,16,16](V[50,50](To,To),,,),H[17,17,17,17,17,17](To,V[50,50](,),V[50,50](,),,,))',
  'M1(1400,450,500)bFV[71,29](H[50,50](T2,V[43,28,28](T,c,c)),Pd1(H[50,50](,)))',
  'M1(1800,450,500)EFbV3(T,,T)',
  'M1(1500,350,1200)EFbV3(H3(,,),H3(,,),H3(,,))',
  'M1(2800,500,2100)bFS2V[33,33,33](H[27,18,18,18,18](P2(V[50,50](H[50,50](,),H[50,50](,))),,,,),H[27,18,18,18,18](P2(V[50,50](H[50,50](,),H[50,50](,))),,,,),H[27,18,18,18,18](P2(V[50,50](H[50,50](,),H[50,50](,))),,,,))',
  'M1(1850,400,1930)bFV[26,15,24,35](H[32,21,10,16,21](Po,,,,),H[32,21,10,16,21](Po,,,,),H[32,21,10,16,21](Po,,,,),H[32,21,10,16,21](P2,,,,))',
  'M1(2400,350,2200)bFV[17,17,17,17,17,17](H[25,7,17,17,17,17](,,,,,),H[25,25,25,25](,,,),H[29,7,14,17,17,17](,,,,,),H[18,20,12,25,25](,,,,),H[25,25,17,17,17](,,,,),H[18,20,12,25,25](,,,,))',
  'M1(900,320,2030)bFV2(H[21,9,20,9,20,20](,To,,To,,Po),H[21,9,20,9,20,20](Po,,Po,,Po,))',
  'M1(2100,360,1940)bFV3(H[37,16,16,16,16](P2(H[57,43](,)),,,,),H[37,16,16,16,16](P2(H[57,43](,)),,,,),H[37,16,16,16,16](P2(H[57,43](,)),,,,))',
  'M1(2500,450,500)bFS2V[20,20,20,20,20](Po,H[50,50](,),H[50,50](c,c),H[50,50](,),Po)',
  'M1(2000,400,700)Zg(200,200)Zd(200,200)bFS2V[33,33,33](Po(H[50,50](,)),Po(H[50,50](,)),Po(H[50,50](,)))',
  'M1(2400,450,1000)bFV[25,25,25,25](Po,H[25,50,25](To,Po,To),Po,H[25,50,25](To,Po,To))',
];

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

function divisions(zone: Zone): Zone[] {
  const children = zone.children ?? [];
  return children.length ? [zone, ...children.flatMap(divisions)] : [];
}

describe('weightsToPercentages', () => {
  it('reads bracket numbers as relative weights, like the Python generator', () => {
    expect(weightsToPercentages([39, 22, 39], 3)).toEqual([39, 22, 39]);
    const scaled = weightsToPercentages([320, 568, 112], 3)!;
    expect(scaled[0]).toBeCloseTo(32);
    expect(scaled[1]).toBeCloseTo(56.8);
    expect(scaled[2]).toBeCloseTo(11.2);
  });

  it('gives up (equal shares) on a wrong count or a weight that is not above 0', () => {
    expect(weightsToPercentages([50, 50], 3)).toBeUndefined();
    expect(weightsToPercentages([50, 0, 50], 3)).toBeUndefined();
    expect(weightsToPercentages([50, -10, 60], 3)).toBeUndefined();
    expect(weightsToPercentages([50, NaN], 2)).toBeUndefined();
  });
});

describe('parsePromptRootZone', () => {
  it('keeps every compartment inside the furniture (shares above 0 adding up to 100)', () => {
    for (const prompt of CATALOGUE) {
      for (const division of divisions(parsePromptRootZone(prompt))) {
        const ratios = getChildRatios(division);
        // 100 % : porte de groupe autour d'une seule division (« Pg(H[33,33,33](,,)) »)
        expect(ratios.every((ratio) => ratio > 0 && ratio <= 100), prompt).toBe(true);
        expect(sum(ratios), prompt).toBeCloseTo(100);
      }
    }
  });

  it('reads the dressing of model 26 at its real height instead of 10 m', () => {
    const root = parsePromptRootZone(CATALOGUE[0]);
    expect(getChildRatios(root)).toEqual([39, 22, 39]);

    // Colonne de gauche, de haut en bas : vide, penderie, puis la pile de trois tiroirs remise à plat
    const left = root.children![0];
    expect(left.type).toBe('horizontal');
    expect(left.children!.map((zone) => zone.content)).toEqual(['empty', 'dressing', 'drawer', 'drawer', 'drawer']);
    const ratios = getChildRatios(left);
    expect(ratios[0]).toBeCloseTo(11.2);
    expect(ratios[1]).toBeCloseTo(56.8);
    expect(sum(ratios.slice(2))).toBeCloseTo(32);
    expect(new Set(left.children!.map((zone) => zone.id)).size).toBe(5);
  });

  it('rewrites a drawer group as the configurator generated it', () => {
    const root = parsePromptRootZone(CATALOGUE[7]);
    expect(root.children!.map((zone) => zone.content)).toEqual(['dressing', 'drawer', 'drawer', 'empty']);
    // Mêmes blocs ; les poids d'origine font 1001 et reviennent sur 1000, à une unité près
    const runs = mixedRowRuns(root)!;
    expect(runs.map((run) => run.children)).toEqual([[3], [2, 1], [0]]);
    const written = [235, 179, 587];
    const inner = [[235], [91, 88], [587]];
    runs.forEach((run, index) => {
      expect(Math.abs(run.weight - written[index])).toBeLessThanOrEqual(1);
      run.innerWeights.forEach((weight, drawer) => expect(Math.abs(weight - inner[index][drawer])).toBeLessThanOrEqual(1));
    });
  });

  it('keeps a division without weights on equal shares', () => {
    const root = parsePromptRootZone(CATALOGUE[3]);
    expect(root.type).toBe('vertical');
    expect(root.splitRatio).toBeUndefined();
    expect(root.splitRatios).toBeUndefined();
    expect(root.children![0].children!.map((zone) => zone.content)).toEqual(['drawer', 'drawer', 'drawer']);
  });

  it('reads a single door on the whole furniture as one empty compartment', () => {
    expect(parsePromptRootZone('M1(1000,400,2000)bFP2')).toEqual({ id: 'root', type: 'leaf', content: 'empty' });
  });
});

describe('checkModelPrompt', () => {
  it('accepts the prompts of the catalogue', () => {
    for (const prompt of CATALOGUE) {
      expect(checkModelPrompt(prompt), prompt).toEqual([]);
    }
  });

  it('rejects a prompt without its dimensions', () => {
    expect(checkModelPrompt('bFV2(,)')).toEqual(['Le prompt doit commencer par M1(largeur,profondeur,hauteur), en millimètres.']);
  });

  it('rejects unbalanced brackets', () => {
    expect(checkModelPrompt('M1(1000,400,2000)bFV2(H2(,),')).toEqual(['Parenthèses ou crochets mal fermés.']);
  });

  it('rejects weights that do not match the compartments', () => {
    expect(checkModelPrompt('M1(1000,400,2000)bFV[50,50](,,)')).toContain('« V[50,50] » : 2 proportions pour 3 compartiments.');
    expect(checkModelPrompt('M1(1000,400,2000)bFV3(,)')).toContain('« V3 » annonce 3 compartiments mais en contient 2.');
  });

  it('rejects decimal or zero weights, which the generator cannot read', () => {
    expect(checkModelPrompt('M1(1000,400,2000)bFV[33.5,66.5](,)')).toContain(
      '« V[33.5,66.5] » : les proportions doivent être des nombres entiers supérieurs à 0.'
    );
    expect(checkModelPrompt('M1(1000,400,2000)bFV[0,100](,)')).toContain(
      '« V[0,100] » : les proportions doivent être des nombres entiers supérieurs à 0.'
    );
  });

  it('reads the plinth and the worktop of the options, as the configurator counts them', () => {
    // Deux casiers dans 350 mm : 106,5 mm chacun sur un caisson bois de 80 mm, 71,5 mm sur 150 mm
    expect(checkModelPrompt('M1(1000,400,350)bFS2(80)H2(,)')).toEqual([]);
    expect(checkModelPrompt('M1(1000,400,350)bFS2(150)H2(,)')).toContain('Compartiment de 7 cm de haut (min 10 cm).');
    // « S2 » nu : 100 mm ; « S » : pieds métal de 100 mm
    expect(checkModelPrompt('M1(1000,400,350)bFS2H2(,)')).toContain('Compartiment de 10 cm de haut (min 10 cm).');
    expect(checkModelPrompt('M1(1000,400,350)bFSH2(,)')).toContain('Compartiment de 10 cm de haut (min 10 cm).');
    expect(checkModelPrompt('M1(1000,400,350)bFH2(,)')).toEqual([]);
    // Le plateau « W » prend 19 mm de plus : 350 - 80 - 19 - 38 - 19 = 194, soit 97 mm par casier
    expect(checkModelPrompt('M1(1000,400,350)bFWS2(80)H2(,)')).toContain('Compartiment de 10 cm de haut (min 10 cm).');
  });

  it('rejects the length mode, which the configurator cannot show', () => {
    expect(checkModelPrompt('M1(1000,400,2000)bFHL[500,1400](,)')[0]).toMatch(/mode longueur/);
  });

  it('applies the manufacturing limits of the configurator', () => {
    // Dix colonnes de 6 cm (intérieur) dans un meuble de 1 m
    expect(checkModelPrompt('M1(1000,400,2000)bFV10(,,,,,,,,,)')).toContain('Compartiment de 6 cm de large (min 20 cm).');
    expect(checkModelPrompt('M1(6200,400,2000)bFV2(,)')).toContain('Largeur supérieure à 6 m.');
    // Au-delà d'une plaque, chaque partie sans séparation tient dans une plaque : le dessus se raccorde au-dessus d'une séparation
    expect(checkModelPrompt('M1(3200,400,2000)bFV2(,)')).toEqual([]);
    expect(checkModelPrompt('M1(3200,400,2000)bF')).toEqual(
      expect.arrayContaining([expect.stringContaining('sans séparation')])
    );
  });
});

describe('parsePromptRootZone : portes de case', () => {
  const leaf = (prompt: string) => parsePromptRootZone(prompt);

  it('reads a sliding door in front of a hanging rail without losing the door', () => {
    const root = leaf('M1(1800,600,2000)Zd(60,60)EbFV[28,28,45](H[26,26,48](T2,,Pg1),H[26,26,48](T2,,Pd1),PcD)');
    const [left, middle, right] = root.children!;
    expect(right).toEqual({ id: 'root-2', type: 'leaf', content: 'sliding_door', hasDressing: true });
    // Les autres colonnes restent lues comme avant : de haut en bas, porte en haut, tiroir en bas
    expect(left.children!.map((zone) => zone.content)).toEqual(['door', 'empty', 'drawer']);
    expect(middle.children!.map((zone) => zone.content)).toEqual(['door_right', 'empty', 'drawer']);
    expect(left.children![0].handleOrientation).toBe('vertical');
  });

  it('reads a door in front of a rail, a drawer or a niche', () => {
    const [double, door, niche] = leaf('M1(1500,600,2000)EbFV3(P2D,PgT,Pdn(-20)c)').children!;
    expect(double).toMatchObject({ content: 'door_double', hasDressing: true });
    expect(door).toMatchObject({ content: 'drawer', doorContent: 'door' });
    expect(niche).toMatchObject({ content: 'niche', doorContent: 'door_right', nicheOffset: -20, hasCableHole: true });
  });

  it('keeps a rail alone as a wardrobe, and reads niches and cable holes', () => {
    const [rail, niche, hole] = leaf('M1(1500,600,2000)EbFV3(D,n,c)').children!;
    expect(rail.content).toBe('dressing');
    expect(niche).toEqual({ id: 'root-1', type: 'leaf', content: 'niche' });
    expect(hole).toMatchObject({ content: 'empty', hasCableHole: true });
  });

  it('reads a sliding, glass or push door on the whole furniture as a compartment, not as a hinged door', () => {
    expect(leaf('M1(1800,600,2000)EbFPcD')).toMatchObject({ type: 'leaf', content: 'sliding_door', hasDressing: true });
    expect(leaf('M1(1800,600,2000)Zd(60,60)EbFS2Pc')).toMatchObject({ type: 'leaf', content: 'sliding_door' });
    expect(leaf('M1(1800,600,2000)EbFPm')).toMatchObject({ type: 'leaf', content: 'mirror_door' });
    const group = leaf('M1(1800,600,2000)EbFPc(V2(,))');
    expect(group).toMatchObject({ type: 'vertical', doorContent: 'sliding_door' });
    expect(group.children).toHaveLength(2);
  });

  it('still reads a hinged door on the whole furniture as one empty compartment', () => {
    expect(leaf('M1(1000,400,2000)bFSP2')).toEqual({ id: 'root', type: 'leaf', content: 'empty' });
    expect(leaf('M1(1000,400,2000)EbFPdV2(,)')).toMatchObject({ type: 'vertical' });
  });
});

describe('parsePromptWholeDoor', () => {
  it('reads the hinged door written in the options, even after rounded edges', () => {
    expect(parsePromptWholeDoor('M1(1000,400,2000)bFSP2')).toEqual({ doorType: 'double', doorSide: 'left' });
    expect(parsePromptWholeDoor('M1(1000,400,2000)Zd(60,60)EbFPdV2(,)')).toEqual({ doorType: 'single', doorSide: 'right' });
    expect(parsePromptWholeDoor('M1(1000,400,2000)EbFPg')).toEqual({ doorType: 'single', doorSide: 'left' });
  });

  it('never takes a sliding, glass, push or compartment door for a door on the whole furniture', () => {
    for (const prompt of [
      'M1(1800,600,2000)EbFPcD',
      'M1(1800,600,2000)EbFPm',
      'M1(1800,600,2000)EbFPo',
      'M1(1800,600,2000)EbFPc(V2(,))',
      'M1(1800,600,2000)EbFPd(V2(,))',
      'M1(1800,600,2000)EbFPg1',
      'M1(1800,600,2000)Zd(60,60)EbFV[28,28,45](H[26,26,48](T2,,Pg1),H[26,26,48](T2,,Pd1),PcD)',
    ]) {
      expect(parsePromptWholeDoor(prompt).doorType, prompt).toBe('none');
    }
  });
});

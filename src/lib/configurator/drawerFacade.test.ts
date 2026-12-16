import { describe, expect, it } from 'vitest';
import {
  BACK_PANEL_THICKNESS_M,
  DRAWER_BOX_LIFT_M,
  DRAWER_BACK_CLEARANCE_M,
  DRAWER_FACADE_FRONT_OFFSET_M,
  DRAWER_FACADE_THICKNESS_M,
  DRAWER_JOINT_M,
  ENCASTRE_MOUNTING_OFFSET_M,
  SHORTEST_DRAWER_SLIDE_MM,
  drawerBoxBottomM,
  drawerBoxUsableDepthM,
  drawerBoxUsableDepthMm,
  drawerDepthOverheadMm,
  drawerFacadeHeightM,
  drawerMinFurnitureDepthMm,
  drawerMinZoneHeightMm,
  furnitureUsableDepthMm,
  tallestDrawerModelFitting,
} from './drawerFacade';
import { DRAWER_MODELS, resolveDrawerDepthMm } from './drawerModels';
import { horizontalGapAt } from './zoneStats';
import type { Zone } from '@/components/configurator/ZoneEditor/types';

const BOARD_M = 0.019;
const mm = (meters: number) => Math.round(meters * 10000) / 10;

// Deux tiroirs superposés comme les pose ThreeCanvas : leur limite commune est à y = 0 (le haut du tiroir du bas), séparée
// d'une planche de BOARD_M ou non (horizontalGapAt, même règle que la scène). En applique, chaque façade recouvre la moitié de
// la planche ; en encastré, aucune. Renvoie le bord bas de la façade du haut et le bord haut de celle du bas.
function facadeEdges(mounting: 'applique' | 'encastre', keepDividers: boolean) {
  const zone: Zone = {
    id: 'root',
    type: 'horizontal',
    keepDividers,
    children: [
      { id: 'a', type: 'leaf', content: 'drawer' },
      { id: 'b', type: 'leaf', content: 'drawer' },
    ],
  };
  const board = horizontalGapAt(zone, 0, BOARD_M);
  const zoneHeight = 0.2;
  const overlap = mounting === 'encastre' ? 0 : board / 2;

  // Tiroir du haut : sa zone va de `board` à `board + zoneHeight`, sa façade déborde de `overlap` vers le bas seulement
  // (la façade est décalée de la moitié de cet écart, comme doorYOffset dans la scène)
  const upperHeight = drawerFacadeHeightM(zoneHeight, 0, overlap);
  const upperCenter = board + zoneHeight / 2 - overlap / 2;
  // Tiroir du bas : sa zone va de `-zoneHeight` à 0, sa façade déborde de `overlap` vers le haut seulement
  const lowerHeight = drawerFacadeHeightM(zoneHeight, overlap, 0);
  const lowerCenter = -zoneHeight / 2 + overlap / 2;

  return {
    upperFacadeBottom: upperCenter - upperHeight / 2,
    lowerFacadeTop: lowerCenter + lowerHeight / 2,
  };
}

describe('drawerFacadeHeightM', () => {
  it('retire le joint de la hauteur du compartiment, en applique comme en encastré', () => {
    expect(drawerFacadeHeightM(0.2)).toBeCloseTo(0.2 - DRAWER_JOINT_M, 6);
    expect(DRAWER_JOINT_M).toBe(0.003);
  });

  it('ajoute les recouvrements du cadre et la hauteur gagnée sur le plateau', () => {
    expect(drawerFacadeHeightM(0.2, 0.019, 0.0095, 0.03)).toBeCloseTo(0.2 - DRAWER_JOINT_M + 0.019 + 0.0095 + 0.03, 6);
  });
});

describe('joint entre deux tiroirs superposés', () => {
  it.each([
    ['applique', false],
    ['applique', true],
    ['encastre', false],
    ['encastre', true],
  ] as const)('%s, planche gardée : %s', (mounting, keep) => {
    const { upperFacadeBottom, lowerFacadeTop } = facadeEdges(mounting, keep);
    const joint = upperFacadeBottom - lowerFacadeTop;
    // Sans planche (deux tiroirs voisins), le joint entre les façades est exactement DRAWER_JOINT_M, en encastré aussi : avant,
    // il valait 0 et les deux façades se confondaient
    if (mounting === 'encastre' && keep) {
      // Avec planche en encastré, les façades sont dans l'ouverture : la planche (19 mm) les sépare, plus le joint
      expect(mm(joint)).toBeCloseTo(mm(BOARD_M + DRAWER_JOINT_M), 1);
    } else {
      expect(mm(joint)).toBeCloseTo(mm(DRAWER_JOINT_M), 1);
    }
  });
});

describe('drawerBoxBottomM', () => {
  const sideHeight = 0.091; // référence M
  const roomy = 0.3; // un compartiment bien assez haut : seules les bornes de la façade comptent

  // Un tiroir du milieu : ses deux côtés touchent une planche (recouverte de moitié en applique) ou un autre tiroir.
  // Renvoie la distance entre le bas du caisson et le bas de la façade, et celle entre le bas du caisson et le compartiment
  const middle = (mounting: 'applique' | 'encastre', board: boolean, zoneHeight = roomy) => {
    const overlap = mounting === 'applique' && board ? BOARD_M / 2 : 0;
    const facade = drawerFacadeHeightM(zoneHeight, overlap, overlap);
    const bottom = drawerBoxBottomM(zoneHeight, 0, 0, facade, sideHeight);
    return { aboveFacade: bottom + facade / 2, aboveZone: bottom + zoneHeight / 2 };
  };

  it('décale le caisson de 20 mm au-dessus du bas de la façade, dans les quatre cas', () => {
    expect(DRAWER_BOX_LIFT_M).toBe(0.02);
    expect(middle('applique', true).aboveFacade).toBeCloseTo(0.02, 6);
    expect(middle('applique', false).aboveFacade).toBeCloseTo(0.02, 6);
    expect(middle('encastre', true).aboveFacade).toBeCloseTo(0.02, 6);
    expect(middle('encastre', false).aboveFacade).toBeCloseTo(0.02, 6);
  });

  it('en applique avec planche, la façade descend de 8 mm sous la planche : le caisson est donc 12 mm au-dessus d’elle', () => {
    expect(middle('applique', true).aboveZone).toBeCloseTo(0.012, 6);
    // En encastré ou sans planche dessous, la façade s'arrête 1,5 mm au-dessus : 21,5 mm
    expect(middle('encastre', false).aboveZone).toBeCloseTo(0.0215, 6);
  });

  it('tiroir du bas en applique : 20 mm aussi, soit 2,5 mm au-dessus de la planche du bas du meuble', () => {
    // La façade du bas recouvre toute la planche du bas du meuble (19 mm) : elle descend de 17,5 mm sous elle
    const facade = drawerFacadeHeightM(roomy, BOARD_M / 2, BOARD_M);
    const doorYOffset = (BOARD_M / 2 - BOARD_M) / 2;
    const zoneBottom = -roomy / 2 - doorYOffset;
    const bottom = drawerBoxBottomM(roomy, doorYOffset, 0, facade, sideHeight);
    expect(bottom + facade / 2).toBeCloseTo(0.02, 6);
    expect(bottom - zoneBottom).toBeCloseTo(0.0025, 6);
  });

  it('ne descend jamais sous la vraie planche du bas, même sous une façade qui la recouvre de très loin', () => {
    const facade = drawerFacadeHeightM(roomy, 0, 0.05);
    const doorYOffset = -0.05 / 2;
    const zoneBottom = -roomy / 2 - doorYOffset;
    expect(drawerBoxBottomM(roomy, doorYOffset, 0, facade, sideHeight)).toBeCloseTo(zoneBottom, 6);
  });

  it('ne dépasse jamais du compartiment : à la hauteur minimale (parois + 17 mm) il ne remonte que de 17 mm', () => {
    const zoneHeight = sideHeight + 0.017;
    const { aboveFacade, aboveZone } = middle('encastre', false, zoneHeight);
    expect(aboveZone).toBeCloseTo(0.017, 6);
    // Haut des parois pile au haut du compartiment, donc moins de 20 mm au-dessus du bas de la façade
    expect(aboveZone + sideHeight).toBeCloseTo(zoneHeight, 6);
    expect(aboveFacade).toBeLessThan(0.02);
    // Un compartiment un peu plus haut redonne les 20 mm
    expect(middle('encastre', false, zoneHeight + 0.01).aboveFacade).toBeCloseTo(0.02, 6);
  });

  it('suit la façade quand elle monte plus haut pour couvrir le côté d’un plateau', () => {
    const extra = 0.03;
    const facade = drawerFacadeHeightM(roomy, 0, 0, extra);
    // En encastré la façade n'a pas de recouvrement mais gagne de la hauteur vers le haut : son bas reste à 1,5 mm de la planche
    const bottom = drawerBoxBottomM(roomy, 0, extra, facade, sideHeight);
    expect(bottom + facade / 2).toBeCloseTo(DRAWER_BOX_LIFT_M, 6);
  });
});

describe('profondeur utile du meuble', () => {
  it('va de l’avant du meuble au début de la plaque du fond : la rainure de 20 mm et le fond de 4 mm en moins', () => {
    expect(furnitureUsableDepthMm(500)).toBe(476);
    expect(furnitureUsableDepthMm(800)).toBe(776);
  });

  it('est celle que la scène 3D laisse aux étagères, devant le fond', () => {
    expect(furnitureUsableDepthMm(500)).toBe(Math.round(500 - BACK_PANEL_THICKNESS_M * 1000));
  });

  it('ne passe jamais sous zéro', () => {
    expect(furnitureUsableDepthMm(10)).toBe(0);
  });
});

describe('profondeur des parois du caisson', () => {
  it('compte la façade, le fond et le jeu : le caisson commence à l’arrière de la façade', () => {
    // Applique : façade (20 mm) centrée à 9 mm devant le bord avant, son arrière est 1 mm derrière ce bord ;
    // puis le fond (24 mm : 20 de rainure + 4 dessinés) et 4 mm de jeu
    expect(drawerDepthOverheadMm('applique')).toBeCloseTo(29, 6);
    // Encastré : la façade recule en plus de 27 mm dans l'ouverture
    expect(drawerDepthOverheadMm('encastre')).toBeCloseTo(56, 6);
    expect(drawerDepthOverheadMm()).toBeCloseTo(29, 6);
  });

  it('retire cette place de la profondeur du meuble, jamais plus que le meuble n’en a', () => {
    expect(drawerBoxUsableDepthMm(500, 'applique')).toBeCloseTo(471, 6);
    expect(drawerBoxUsableDepthMm(500, 'encastre')).toBeCloseTo(444, 6);
    expect(drawerBoxUsableDepthMm(20, 'encastre')).toBe(0);
  });

  it('suit le recul de la façade derrière une porte coulissante', () => {
    const sliding = 0.03;
    expect(drawerBoxUsableDepthM(0.5, 0, sliding)).toBeCloseTo(drawerBoxUsableDepthM(0.5, 0) - sliding, 9);
    expect(drawerBoxUsableDepthM(0.5, ENCASTRE_MOUNTING_OFFSET_M)).toBeCloseTo(0.444, 9);
  });

  it('le bout avant des parois est exactement l’arrière de la façade', () => {
    // La scène pose la façade centrée à DRAWER_FACADE_FRONT_OFFSET_M devant le bord ; le caisson démarre à
    // - DRAWER_FACADE_THICKNESS_M / 2 de ce centre (voir AnimatedDrawers)
    expect(DRAWER_FACADE_FRONT_OFFSET_M - DRAWER_FACADE_THICKNESS_M / 2).toBeCloseTo(-0.001, 9);
  });

  // L'arrière du caisson, mesuré depuis le bord avant du meuble (négatif vers le fond), ne dépasse jamais le fond ni son jeu :
  // quel que soit le meuble, le montage et la référence, glissière du catalogue ou repli compris
  it.each(['applique', 'encastre'] as const)('la glissière retenue ne traverse jamais le fond du meuble (%s)', (mounting) => {
    const mountingOffset = mounting === 'encastre' ? ENCASTRE_MOUNTING_OFFSET_M : 0;
    const boxFrontFromFront = mountingOffset + DRAWER_FACADE_FRONT_OFFSET_M - DRAWER_FACADE_THICKNESS_M / 2;
    for (const model of DRAWER_MODELS) {
      for (let furnitureDepthMm = 250; furnitureDepthMm <= 900; furnitureDepthMm += 5) {
        const usableMm = drawerBoxUsableDepthMm(furnitureDepthMm, mounting);
        const wallLengthM = resolveDrawerDepthMm(model, usableMm) / 1000;
        const rearFromFront = boxFrontFromFront - wallLengthM;
        const backLimit = -furnitureDepthMm / 1000 + BACK_PANEL_THICKNESS_M + DRAWER_BACK_CLEARANCE_M;
        expect(rearFromFront).toBeGreaterThanOrEqual(backLimit - 1e-9);
      }
    }
  });

  it('une glissière du catalogue tombe pile quand le meuble a la profondeur minimale annoncée', () => {
    // 450 mm de parois : meuble de 479 mm en applique, 506 mm en encastré. Un millimètre de moins, et on descend d'un cran.
    const m = DRAWER_MODELS.find((model) => model.key === 'M')!;
    expect(resolveDrawerDepthMm(m, drawerBoxUsableDepthMm(479, 'applique'))).toBe(450);
    expect(resolveDrawerDepthMm(m, drawerBoxUsableDepthMm(478, 'applique'))).toBe(400);
    expect(resolveDrawerDepthMm(m, drawerBoxUsableDepthMm(506, 'encastre'))).toBe(450);
    expect(resolveDrawerDepthMm(m, drawerBoxUsableDepthMm(505, 'encastre'))).toBe(400);
  });
});

describe('profondeur minimale du meuble pour un tiroir', () => {
  it('est la plus courte glissière du catalogue, plus la façade, son retrait, le fond et le jeu', () => {
    expect(SHORTEST_DRAWER_SLIDE_MM).toBe(270);
    expect(drawerMinFurnitureDepthMm('applique')).toBe(299);
    expect(drawerMinFurnitureDepthMm('encastre')).toBe(326);
    expect(drawerMinFurnitureDepthMm()).toBe(299);
    expect(drawerMinFurnitureDepthMm('encastre') - drawerMinFurnitureDepthMm('applique')).toBe(27);
  });

  it.each(['applique', 'encastre'] as const)('est exactement la profondeur où la plus courte glissière tient (%s)', (mounting) => {
    const min = drawerMinFurnitureDepthMm(mounting);
    const m = DRAWER_MODELS.find((model) => model.key === 'M')!;
    // Au minimum : une vraie glissière du catalogue (270 mm). Un millimètre de moins : plus aucune, le tiroir se
    // rabattrait sur une longueur sur mesure qui n'existe pas
    expect(resolveDrawerDepthMm(m, drawerBoxUsableDepthMm(min, mounting))).toBe(270);
    expect(resolveDrawerDepthMm(m, drawerBoxUsableDepthMm(min - 1, mounting))).toBe(269);
  });

  it('laisse une référence plus longue demander davantage, grisée dans le sélecteur', () => {
    const n = DRAWER_MODELS.find((model) => model.key === 'N')!;
    expect(Math.min(...n.availableDepthsMm)).toBe(400);
    // N (400 mm) tient à partir de 429 mm en applique, 456 mm en encastré
    expect(resolveDrawerDepthMm(n, drawerBoxUsableDepthMm(429, 'applique'))).toBe(400);
    expect(resolveDrawerDepthMm(n, drawerBoxUsableDepthMm(456, 'encastre'))).toBe(400);
    expect(resolveDrawerDepthMm(n, drawerBoxUsableDepthMm(428, 'applique'))).toBe(399);
  });
});

describe('hauteur minimale selon la référence et la profondeur du meuble', () => {
  it('prend la plus basse des références qui tiennent dans la profondeur', () => {
    // 400 mm de profondeur (371 mm pour les parois en applique) : ni la N (400 mm) ni la E Boxcover (450 mm) n'y tiennent
    expect(drawerMinZoneHeightMm(400, 'applique')).toBe(108);
    // 450 mm : la N y tient (421 mm), et c'est la plus basse
    expect(drawerMinZoneHeightMm(450, 'applique')).toBe(85.5);
    // Même meuble en encastré : 394 mm pour les parois, la N n'y tient plus
    expect(drawerMinZoneHeightMm(450, 'encastre')).toBe(108);
    expect(drawerMinZoneHeightMm(299, 'applique')).toBe(108);
  });

  it('n’existe pas quand aucune référence ne tient dans la profondeur', () => {
    expect(drawerMinZoneHeightMm(298, 'applique')).toBeNull();
    expect(drawerMinZoneHeightMm(325, 'encastre')).toBeNull();
  });

  it('garde, quand le compartiment est trop bas, la plus haute référence qui tient', () => {
    expect(tallestDrawerModelFitting(450, 120, 'applique')?.key).toBe('M');
    // La M demande 10,8 cm : à 10 cm il ne reste que la N
    expect(tallestDrawerModelFitting(450, 100, 'applique')?.key).toBe('N');
    expect(tallestDrawerModelFitting(450, 90, 'applique')?.key).toBe('N');
    expect(tallestDrawerModelFitting(450, 150, 'applique')?.key).toBe('K');
    expect(tallestDrawerModelFitting(450, 215, 'applique')?.sideHeightMm).toBe(192);
    // Pas de N dans un meuble de 400 mm : un compartiment de 9 cm n'accueille rien
    expect(tallestDrawerModelFitting(400, 90, 'applique')).toBeNull();
  });
});

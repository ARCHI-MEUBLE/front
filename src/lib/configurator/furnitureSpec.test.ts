import { describe, expect, it } from 'vitest';
import type { Zone } from '@/components/configurator/ZoneEditor/types';
import { buildFurnitureSpec } from './furnitureSpec';
import type { HandleModel } from './handles';

const FLAT: HandleModel = {
  id: 7,
  name: 'FLAT chromé, entraxe 128',
  shape: 'flat_bar',
  finish_hex: '#D9DCDF',
  length_mm: 143,
  center_distance_mm: 128,
  image_url: null,
  position: 1,
};
const KNOB: HandleModel = { ...FLAT, id: 9, name: 'Bouton chromé', shape: 'knob', length_mm: null, center_distance_mm: null, position: 2 };

// 3 colonnes : deux tiroirs superposés, une porte éclairée, une niche en retrait avec un bouton… sur rien (niche)
const ROOT: Zone = {
  id: 'root',
  type: 'vertical',
  children: [
    {
      id: 'c0',
      type: 'horizontal',
      children: [
        { id: 'c0-0', type: 'leaf', content: 'drawer' },
        { id: 'c0-1', type: 'leaf', content: 'drawer', handleModelId: 9 },
      ],
    },
    { id: 'c1', type: 'leaf', content: 'door', hasLight: true, zoneColor: { colorId: 3, hex: '#1F2A44' } },
    { id: 'c2', type: 'leaf', content: 'niche', nicheOffset: -20, hasCableHole: true },
  ],
};

const CONFIG = {
  dimensions: { width: 1700, depth: 500, height: 730 },
  styling: { materialKey: 'agglomere', materialLabel: 'Agglomere', color: '#D8C7A1', colorLabel: 'Chene naturel', colorId: 1, socle: 'metal' },
  features: { mountingStyle: 'applique', installation: true, roundedLeft: false, roundedRight: false },
  advancedZones: ROOT,
  handles: { modelId: 7, doorOrientation: 'vertical', drawerOrientation: 'horizontal' },
  useMultiColor: true,
  componentColors: {
    structure: { colorId: 1, hex: '#D8C7A1' },
    doors: { colorId: null, hex: null },
    drawers: { colorId: 3, hex: '#1F2A44' },
    shelves: { colorId: null, hex: null },
    back: { colorId: null, hex: null },
    base: { colorId: null, hex: null },
  },
  deletedPanelIds: ['panel-back-c2-'],
};

const COLORS = new Map([
  [1, 'Chêne naturel'],
  [3, 'Bleu nuit'],
]);

function spec(configData: unknown = CONFIG) {
  return buildFurnitureSpec({
    configData,
    name: 'Meuble TV salon',
    orderNumber: 'CMD-2026-0042',
    configurationId: 42,
    quantity: 1,
    unitPrice: '1060.00',
    prompt: 'M1(1700,500,730)EbFSV3(H2(T,T2),P,N)',
    handleModels: [FLAT, KNOB],
    colorNames: COLORS,
  });
}

describe('buildFurnitureSpec', () => {
  it('gives the outer dimensions, base, mounting, material and colours in plain words', () => {
    const text = spec();
    expect(text).toContain('FICHE TECHNIQUE — Meuble TV salon');
    expect(text).toContain('Commande CMD-2026-0042 · configuration n° 42 · quantité 1 · prix unitaire 1 060 €');
    expect(text).toContain('- Largeur : 1700 mm');
    expect(text).toContain('- Profondeur : 500 mm');
    expect(text).toContain('- Hauteur totale : 730 mm, socle compris');
    expect(text).toContain('- Socle : pieds métal de 100 mm de haut');
    expect(text).toContain('en applique');
    expect(text).toContain('- Matière : Aggloméré');
    expect(text).toContain('- Couleur principale : Chêne naturel (#D8C7A1)');
    expect(text).toContain('- Façades de tiroirs : Bleu nuit (#1F2A44)');
    expect(text).toContain('- Portes : couleur principale');
    expect(text).toContain('- Panneaux retirés par le client (à ne pas fabriquer) :\n  - Fond du compartiment 4');
    expect(text).toContain('- Pose et montage chez le client : compris');
    expect(text).toContain('M1(1700,500,730)EbFSV3(H2(T,T2),P,N)');
  });

  it('gives the height chosen for a wood box, and counts it in the compartments', () => {
    const wood = (socleHeight?: number) => spec({ ...CONFIG, styling: { ...CONFIG.styling, socle: 'wood', socleHeight } });
    expect(wood(120)).toContain('- Socle : caisson bois (plinthe) de 120 mm de haut');
    // 730 - 120 (caisson bois) - 2 × 19 = 572 de haut intérieur
    expect(wood(120)).toContain('572 mm de haut (intérieur)');
    expect(wood(80)).toContain('- Socle : caisson bois (plinthe) de 80 mm de haut');
    // Meubles d'avant le réglage, ou valeur illisible : 100 mm comme alors
    expect(wood(undefined)).toContain('- Socle : caisson bois (plinthe) de 100 mm de haut');
    expect(wood(95)).toContain('- Socle : caisson bois (plinthe) de 100 mm de haut');
    // Les pieds métal restent à 100 mm, quelle que soit la hauteur enregistrée
    const metal = spec({ ...CONFIG, styling: { ...CONFIG.styling, socle: 'metal', socleHeight: 150 } });
    expect(metal).toContain('- Socle : pieds métal de 100 mm de haut');
    expect(metal).toContain('592 mm de haut (intérieur)');
  });

  it('describes the worktop, counted in the total height like the base', () => {
    const text = spec({ ...CONFIG, features: { ...CONFIG.features, worktop: true } });
    expect(text).toContain('- Hauteur totale : 730 mm, socle et plateau compris');
    expect(text).toContain("- Plateau : planche de 19 mm d'une seule pièce, posée sur le dessus du caisson");
    // Les compartiments perdent l'épaisseur du plateau : 730 - 100 (socle) - 2 × 19, puis - 19
    expect(spec()).toContain('592 mm de haut (intérieur)');
    expect(text).toContain('573 mm de haut (intérieur)');
    expect(text).toContain('- Couleur du plateau : celle de la structure');
    // En applique (ce meuble) : le plateau avance sur les portes, ou elles montent le couvrir
    expect(text).toContain("- Jonction du plateau : il avance jusqu'à la face avant des portes et des tiroirs du haut");
    expect(spec({ ...CONFIG, features: { ...CONFIG.features, worktop: true, worktopJoint: 'tall-doors' } })).toContain(
      "les portes et tiroirs du haut montent jusqu'au dessus du plateau"
    );
    // En encastré, le plateau est au nu du caisson : aucune jonction à décrire
    expect(spec({ ...CONFIG, features: { ...CONFIG.features, worktop: true, mountingStyle: 'encastre' } })).not.toContain('Jonction du plateau');
    expect(spec()).not.toContain('- Plateau');
    expect(spec()).not.toContain('Couleur du plateau');
  });

  it('puts the worktop over the rounded sides, its front corners cut like them', () => {
    const rounded = { roundedLeft: true, roundedLeftWidth: 80, roundedLeftDepth: 120 };
    const text = spec({ ...CONFIG, features: { ...CONFIG.features, ...rounded, worktop: true } });
    expect(text).toContain('posée sur le caisson et les bords arrondis, sur toute la largeur et la profondeur du meuble');
    expect(text).toContain('ses angles avant arrondis suivent la courbe des bords arrondis');
    expect(text).toContain('- Bords avant arrondis : gauche 80 mm de large × 120 mm de profondeur (compris dans la largeur, sous le plateau)');
    expect(spec({ ...CONFIG, features: { ...CONFIG.features, ...rounded } })).toContain('(compris dans la largeur)');
  });

  it('gives the own colour and material of the worktop, even on a furniture of a single colour', () => {
    const text = buildFurnitureSpec({
      configData: {
        ...CONFIG,
        useMultiColor: false,
        features: { ...CONFIG.features, worktop: true },
        componentColors: { ...CONFIG.componentColors, worktop: { colorId: 3, hex: '#1F2A44' } },
      },
      colorNames: COLORS,
      colorMaterials: new Map([
        [1, 'Agglomere'],
        [3, 'Plaque bois'],
      ]),
    });
    expect(text).toContain('- Couleur du plateau : Bleu nuit (#1F2A44), en Plaqué bois');
    expect(text).toMatch(/Plaqué bois : .*plateau/);
  });

  it('gives the material of a part or a facade whose colour comes from another material', () => {
    const text = buildFurnitureSpec({
      configData: CONFIG,
      colorNames: COLORS,
      colorMaterials: new Map([
        [1, 'Agglomere'],
        [3, 'MDF + revetement (melamine)'],
      ]),
    });
    // Le meuble mélange deux matières : la fiche les nomme toutes, pas seulement la principale
    expect(text).toContain('- Matières (2 dans ce meuble) : Aggloméré (matière principale), MDF + revêtement (mélaminé)');
    expect(text).not.toContain('- Matière : ');
    expect(text).toContain('- Façades de tiroirs : Bleu nuit (#1F2A44), en MDF + revêtement (mélaminé)');
    expect(text).toContain('couleur propre : Bleu nuit (#1F2A44), en MDF + revêtement (mélaminé)');
    // Même matière que le meuble : rien à préciser
    expect(text).not.toContain('Chêne naturel (#D8C7A1), en');
  });

  it('takes the material of the main colour over the saved label', () => {
    const text = buildFurnitureSpec({
      configData: { ...CONFIG, styling: { ...CONFIG.styling, materialLabel: 'Plaque bois', materialKey: 'plaque_bois' } },
      colorNames: COLORS,
      colorMaterials: new Map([[1, 'Agglomere']]),
    });
    expect(text).toContain('- Matière : Aggloméré');
  });

  it('lists the handles of the furniture and the own choice of a facade', () => {
    const text = spec();
    expect(text).toContain('- Modèle pour tout le meuble : FLAT chromé, entraxe 128 (Barre plate, longueur 143 mm, entraxe des vis 128 mm, finition #D9DCDF)');
    expect(text).toContain('- Sens de pose : verticale sur les portes, horizontale sur les tiroirs');
    expect(text).toContain('- Façades à poignée : 1 porte, 2 tiroirs');
    expect(text).toContain('poignée propre : Bouton chromé (Bouton, finition #D9DCDF)');
  });

  it('states the direction of the wood grain: along the length, vertical on doors, horizontal on drawer fronts', () => {
    const lines = spec().split('\n');
    const start = lines.indexOf('SENS DU BOIS');
    expect(start).toBeGreaterThan(-1);
    expect(lines[start + 1]).toContain('fibres dans la plus grande dimension de chaque panneau');
    expect(lines[start + 2]).toContain('Portes (battantes et coulissantes) : fibres à la verticale');
    expect(lines[start + 3]).toContain("Façades de tiroir : fibres à l'horizontale");
  });

  it('describes the division tree with interior sizes, numbered like the plan', () => {
    const text = spec();
    // 1700 - 2 × 19 = 1662 de large ; 730 - 100 (socle) - 2 × 19 = 592 de haut
    expect(text).toContain(
      '- Meuble entier : 1662 mm de large × 592 mm de haut (intérieur) ; 3 colonnes côte à côte, de gauche à droite ; proportions 33,3 % / 33,3 % / 33,3 %'
    );
    // (1662 - 2 × 2 × 19) / 3 = 529 ; 592 / 2 = 296 (pas de planche entre deux tiroirs empilés)
    expect(text).toContain('  - Colonne 1 : 529 mm de large × 592 mm de haut (intérieur) ; 2 niveaux superposés, de haut en bas ; proportions 50 % / 50 %');
    expect(text).toContain('    - Niveau 1 · compartiment 1 : Tiroir ; 529 mm de large × 296 mm de haut (intérieur)');
    expect(text).toContain('    - Niveau 2 · compartiment 2 : Tiroir ;');
    expect(text).toContain(
      "  - Colonne 2 · compartiment 3 : Porte Gauche ; 529 mm de large × 592 mm de haut (intérieur) ; éclairage LED (spot plat 88 × 67 mm, 17 mm d'épaisseur, boîtier blanc) ; couleur propre : Bleu nuit (#1F2A44)"
    );
    expect(text).toContain('  - Colonne 3 · compartiment 4 : Niche ;');
    expect(text).toContain('passe-câble');
    expect(text).toContain('niche en retrait de 20 mm par rapport aux façades');
    expect(text).toContain('- 4 compartiments : 1 porte, 2 tiroirs, 1 niche, 1 éclairage LED, 1 passe-câble');
  });

  it('gives the colour of the LED housing chosen for a compartment', () => {
    const black: Zone = { ...ROOT, children: ROOT.children!.map((zone) => (zone.id === 'c1' ? { ...zone, lightColor: 'black' as const } : zone)) };
    expect(spec({ ...CONFIG, advancedZones: black })).toContain('boîtier noir)');
    // Une valeur inconnue (configuration enregistrée à la main) donne le blanc
    const unknown: Zone = { ...ROOT, children: ROOT.children!.map((zone) => (zone.id === 'c1' ? { ...zone, lightColor: 'red' as never } : zone)) };
    expect(spec({ ...CONFIG, advancedZones: unknown })).toContain('boîtier blanc)');
  });

  it('reads config_data stored as JSON text, even encoded twice', () => {
    expect(spec(JSON.stringify(JSON.stringify(CONFIG)))).toBe(spec());
  });

  it('falls back to the production code when the configuration is missing', () => {
    const text = spec(null);
    expect(text).toContain('Configuration détaillée indisponible');
    expect(text).toContain('M1(1700,500,730)EbFSV3(H2(T,T2),P,N)');
  });

  it('counts both leaves of a double door covering a group', () => {
    const root: Zone = {
      id: 'root',
      type: 'vertical',
      children: [
        { id: 'a', type: 'leaf', content: 'drawer' },
        { id: 'g', type: 'horizontal', doorContent: 'door_double', children: [{ id: 'g0', type: 'leaf' }, { id: 'g1', type: 'leaf' }] },
      ],
    };
    const text = spec({ ...CONFIG, advancedZones: root });
    expect(text).toContain('- Façades à poignée : 2 portes, 1 tiroir');
    expect(text).toContain('façade sur tout ce groupe : Double Porte');
  });

  it('tells the workshop which shelves are mobile, level by level', () => {
    const root: Zone = {
      id: 'root',
      type: 'vertical',
      children: [
        {
          id: 'c0',
          type: 'horizontal',
          children: [
            { id: 'c0-0', type: 'leaf', content: 'empty', movableShelfBelow: true },
            { id: 'c0-1', type: 'leaf', content: 'empty' },
            { id: 'c0-2', type: 'leaf', content: 'empty', movableShelfBelow: true },
          ],
        },
        { id: 'c1', type: 'leaf', content: 'empty' },
      ],
    };
    const text = spec({ ...CONFIG, useMultiColor: false, advancedZones: root });
    expect(text).toContain('1 tablette mobile');
    expect(text).toContain('tablette mobile : étagère sous le niveau 1');
    expect(text).toContain('petits trous');
    // Le dernier niveau n'a pas d'étagère dessous : son choix ne compte pas
    expect(text).not.toContain('niveau 3');
  });

  it('says a push facade has no handle and a sliding door without a flush model has none', () => {
    const root: Zone = {
      id: 'root',
      type: 'vertical',
      children: [
        { id: 'a', type: 'leaf', content: 'push_drawer' },
        { id: 'b', type: 'leaf', content: 'sliding_door' },
      ],
    };
    const text = spec({ ...CONFIG, useMultiColor: false, advancedZones: root });
    expect(text).toContain('sans poignée, ouverture par pression (push-to-open)');
    expect(text).toContain('poignée propre : aucune, les vantaux se tirent par leur tranche');
    expect(text).not.toContain('Façades de tiroirs :');
  });
});

describe('buildFurnitureSpec : matières et planches entre tiroirs', () => {
  const MATERIALS = new Map([
    [1, 'Agglomere'],
    [3, 'MDF + revetement (melamine)'],
  ]);

  it('dit quelle matière va où quand le meuble en mélange plusieurs', () => {
    const text = buildFurnitureSpec({ configData: CONFIG, colorNames: COLORS, colorMaterials: MATERIALS });
    expect(text).toContain('- Répartition des matières :');
    expect(text).toContain('  - Aggloméré : structure et cloisons verticales, étagères, fond');
    expect(text).toContain('  - MDF + revêtement (mélaminé) : façades de tiroirs, compartiment 3 (porte gauche, couleur propre)');
  });

  it('ne fait pas de répartition pour une seule matière, ni sans connaître la matière des teintes', () => {
    const single = buildFurnitureSpec({ configData: CONFIG, colorNames: COLORS, colorMaterials: new Map([[1, 'Agglomere'], [3, 'Agglomere']]) });
    expect(single).not.toContain('Répartition des matières');
    expect(single).toContain('- Matière : Aggloméré');
    expect(spec()).not.toContain('Répartition des matières');
  });

  it('nomme la vraie matière quand toutes les pièces sont dans une autre que celle enregistrée', () => {
    const text = buildFurnitureSpec({
      configData: { ...CONFIG, styling: { ...CONFIG.styling, colorId: 3 } },
      colorNames: COLORS,
      colorMaterials: new Map([[3, 'MDF + revetement (melamine)']]),
    });
    expect(text).toContain('- Matière : MDF + revêtement (mélaminé)');
  });

  it('met la matière principale en tête même si une autre pièce vient d’abord', () => {
    const text = buildFurnitureSpec({
      configData: { ...CONFIG, componentColors: { ...CONFIG.componentColors, structure: { colorId: 3, hex: '#1F2A44' } } },
      colorNames: COLORS,
      colorMaterials: MATERIALS,
    });
    expect(text).toContain('- Matières (2 dans ce meuble) : Aggloméré (matière principale), MDF + revêtement (mélaminé)');
  });

  it('range les cloisons verticales avec la structure, les séparations horizontales avec les étagères', () => {
    const text = spec();
    expect(text).toContain('- Structure (côtés, dessus, dessous, cloisons verticales) : Chêne naturel (#D8C7A1)');
    expect(text).toContain('- Étagères (séparations horizontales) : couleur principale');
  });

  it('signale qu’il n’y a pas de planche entre deux tiroirs voisins', () => {
    expect(spec()).toContain('pas de planche entre les tiroirs voisins (niveaux 1-2)');
  });

  it('signale la planche gardée à la demande du client et la déduit des cotes', () => {
    const [stack, ...others] = ROOT.children!;
    const text = spec({ ...CONFIG, advancedZones: { ...ROOT, children: [{ ...stack, keepDividers: true }, ...others] } });
    expect(text).toContain('planche de 19 mm gardée entre les tiroirs voisins (choix du client)');
    expect(text).toContain('    - Niveau 1 · compartiment 1 : Tiroir ; 529 mm de large × 287 mm de haut (intérieur)');
    expect(text).not.toContain('pas de planche entre les tiroirs voisins');
  });
});

describe('buildFurnitureSpec : tout ce que le code de fabrication ne dit pas', () => {
  it('dit combien de caissons composent le meuble', () => {
    expect(spec()).toContain('- Construction : 3 caissons indépendants côte à côte (les colonnes du meuble entier), deux planches accolées (38 mm) entre deux caissons');
    const single = spec({ ...CONFIG, advancedZones: { id: 'root', type: 'horizontal', children: [{ id: 'a', type: 'leaf' }, { id: 'b', type: 'leaf' }] } });
    expect(single).toContain('- Construction : un seul caisson');
  });

  it('situe chaque panneau retiré dans le découpage', () => {
    const text = spec({
      ...CONFIG,
      deletedPanelIds: ['panel-left-0', 'panel-back-c0-r1', 'separator-v-v1-0', 'separator-h-c0-h0-0', 'panel-back-c9-r0'],
    });
    expect(text).toContain(
      [
        '- Panneaux retirés par le client (à ne pas fabriquer) :',
        '  - Côté gauche entier',
        '  - Fond du compartiment 2',
        '  - Cloison verticale entre les colonnes 2 et 3 du meuble entier',
        '  - Séparation horizontale (étagère fixe) entre les niveaux 1 et 2 de la zone Colonne 1',
        '  - Fond, morceau non retrouvé dans le découpage (panel-back-c9-r0)',
      ].join('\n')
    );
  });

  it('donne la référence de caisson de chaque tiroir, Merivox M par défaut', () => {
    const [stack, ...others] = ROOT.children!;
    const withModel = { ...stack, children: [{ ...stack.children![0], drawerModelId: 'K' }, stack.children![1]] };
    const text = spec({ ...CONFIG, advancedZones: { ...ROOT, children: [withModel, ...others] } });
    expect(text).toContain('- Merivox K (parois de 129 mm de haut, glissières de 300, 350, 400, 450, 500, 550, 600 mm) : compartiment 1');
    expect(text).toContain('- Merivox M (parois de 91 mm de haut, glissières de 270, 300, 350, 400, 450, 500, 550, 600 mm) : compartiment 2');
    expect(text).toContain('Niveau 1 · compartiment 1 : Tiroir ; 529 mm de large × 296 mm de haut (intérieur) ; caisson de tiroir Merivox K');
  });

  it('donne le nombre et la largeur des vantaux d’une porte coulissante', () => {
    const root: Zone = { id: 'root', type: 'vertical', children: [{ id: 'a', type: 'leaf', content: 'empty' }, { id: 'b', type: 'leaf', content: 'sliding_door' }] };
    // (1700 - 2 × 19 - 2 × 19) / 2 = 812 ; 2 vantaux qui se chevauchent de 30 mm : (812 + 30) / 2 = 421
    expect(spec({ ...CONFIG, advancedZones: root })).toContain('2 vantaux de 421 mm (19 mm d\'épaisseur, chevauchement 30 mm)');
  });

  it('décrit la porte du meuble entier, sauf si un compartiment a sa propre porte', () => {
    const plain: Zone = { id: 'root', type: 'horizontal', children: [{ id: 'a', type: 'leaf' }, { id: 'b', type: 'leaf' }] };
    expect(spec({ ...CONFIG, advancedZones: plain, features: { ...CONFIG.features, doorType: 'single', doorSide: 'right' } })).toContain(
      '- Porte du meuble entier : porte simple sur toute la façade du meuble, ouverture à droite'
    );
    expect(spec({ ...CONFIG, advancedZones: plain, features: { ...CONFIG.features, doorType: 'double' } })).toContain(
      '- Porte du meuble entier : double porte (deux vantaux) sur toute la façade du meuble'
    );
    expect(spec({ ...CONFIG, features: { ...CONFIG.features, doorType: 'double' } })).not.toContain('Porte du meuble entier');
  });
});

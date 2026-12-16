import { CONFIG_STEPS, STEP, type ConfigStep } from './steps';

// Aide de la bulle « ? » du configurateur. Les mots entre guillemets sont les libellés affichés à l'écran :
// les changer ici aussi quand l'écran change.
export interface StepHelpContent {
  // À quoi sert l'étape, en une phrase
  purpose: string;
  // Ce que fait le client, dans l'ordre
  actions: string[];
  // Bon à savoir
  tips?: string[];
}

export interface BasicsHelpContent extends StepHelpContent {
  title: string;
  // Gestes de la vue 3D, à la souris puis au doigt (repris du rappel affiché sur la vue) : [geste, effet]
  gestures: { mouse: Gesture[]; touch: Gesture[] };
}

export type Gesture = [gesture: string, effect: string];

// Typographie française : espace insécable dans les guillemets et devant « : ? ! ; », sans quoi une ligne de la
// bulle peut commencer par un guillemet fermant ou un deux-points
export const typeset = (text: string) => text.replace(/« /g, '« ').replace(/ ([»:?!;])/g, ' $1');

function typesetContent<T extends StepHelpContent>(content: T): T {
  return {
    ...content,
    purpose: typeset(content.purpose),
    actions: content.actions.map(typeset),
    tips: content.tips?.map(typeset),
  };
}

export const BASICS_HELP: BasicsHelpContent = typesetContent({
  title: 'Comment ça marche',
  purpose: `Vous dessinez votre meuble sur mesure en ${CONFIG_STEPS.length} étapes, de sa taille à ses finitions. Il se met à jour sous vos yeux, et son prix estimé s'affiche en bas à chaque choix.`,
  actions: [
    'Avancez avec « Suivant », en bas du panneau. Les numéros en haut ramènent à n’importe quelle étape : vos choix sont gardés.',
    'Cliquez sur une partie du meuble pour la sélectionner, puis réglez-la dans ce panneau.',
    'Passez du « Plan 2D » (vue de face, avec les mesures) à la « Vue 3D » avec les boutons en haut à droite du meuble.',
    'Une erreur ? Les flèches en haut à gauche du meuble annulent ou rétablissent votre dernier changement.',
    'Quand tout vous convient, demandez un devis avec le bouton à côté du prix. Un menuisier vérifie votre meuble et vous répond par e-mail : rien n’est à payer à ce stade.',
  ],
  tips: [
    'Une option grisée n’est pas réalisable à cet endroit : sur ordinateur, passez la souris dessus pour en voir la raison.',
    'Le bandeau « Ce meuble ne peut pas être fabriqué tel quel » a un bouton « Corriger » qui l’ajuste pour vous.',
  ],
  gestures: {
    mouse: [
      ['Glisser', 'tourner autour du meuble'],
      ['Molette', 'zoomer'],
      ['Clic droit maintenu', 'déplacer la vue'],
      ['Double-clic sur une porte ou un tiroir', 'l’ouvrir ou le fermer'],
    ],
    touch: [
      ['Glisser un doigt', 'tourner autour du meuble'],
      ['Pincer', 'zoomer'],
      ['Toucher deux fois une porte ou un tiroir', 'l’ouvrir ou le fermer'],
    ],
  },
});

const STEP_HELP_TEXT: Record<ConfigStep, StepHelpContent> = {
  [STEP.DIMENSIONS]: {
    purpose: 'Donnez la place que le meuble occupera chez vous : tout le reste en découle.',
    actions: [
      'Réglez la largeur, la profondeur et la hauteur avec les curseurs.',
      'Pour une mesure précise, tapez-la en millimètres dans la case à droite, puis Entrée (1 m = 1 000 mm).',
      'La hauteur se compte socle compris.',
    ],
    tips: [
      'Mesurez l’emplacement avant de commencer, en pensant aux plinthes, prises et portes voisines.',
      'Plus tard, vous pourrez encore changer une mesure : double-cliquez sur un nombre du Plan 2D.',
    ],
  },
  [STEP.BASE_AND_EDGES]: {
    purpose: 'Choisissez comment le meuble repose au sol et la forme de ses coins avant.',
    actions: [
      'Dans « Socle », choisissez « Posé au sol » ou « Caisson bois » (un socle assorti).',
      'Avec un caisson bois, réglez sa hauteur : 80, 100, 120 ou 150 mm. Elle est comprise dans la hauteur totale du meuble.',
      'Dans « Coins avant », arrondissez le bord gauche, le bord droit ou les deux.',
      'Pour chaque bord arrondi, choisissez la forme : petit arrondi, demi-arrondi ou arrondi élancé.',
      'Dans « Plateau », activez « Plateau de meuble » pour poser une planche sur le dessus, comme un plan de travail.',
    ],
    tips: [
      'La largeur totale ne change pas : les arrondis prennent leur place sur l’espace de rangement.',
      'Le plateau compte dans la hauteur totale, comme le socle : les compartiments perdent son épaisseur (19 mm). Avec des façades en applique (choix fait à l’étape Portes & tiroirs), choisissez s’il avance sur la face des portes et des tiroirs ou si ceux du haut montent couvrir son côté.',
    ],
  },
  [STEP.DIVISION]: {
    purpose: 'Organisez l’intérieur : des caissons côte à côte, des étagères dans chaque caisson, des compartiments dans chaque étagère.',
    actions: [
      'Ouvrez « Diviser en caissons » et choisissez le nombre de colonnes avec − et +.',
      'Ouvrez « Ajout d’étagères », cliquez sur un caisson du meuble, puis réglez son nombre d’étagères.',
      'Ouvrez « Ajout de compartiments », cliquez sur une étagère, puis coupez-la en compartiments.',
    ],
    tips: [
      'Pour changer la taille d’un compartiment, faites glisser une séparation dans le Plan 2D, ou la poignée d’une planche dans la Vue 3D.',
      'Pour une mesure exacte, double-cliquez sur un nombre du Plan 2D et tapez-la.',
      'Le + se grise quand les cases deviendraient trop petites pour être fabriquées.',
    ],
  },
  [STEP.DOORS]: {
    purpose: 'Fermez les compartiments qui doivent l’être : porte, tiroir, ou niche ouverte.',
    actions: [
      'Dans « Montage des façades », choisissez « En applique » (les façades recouvrent le cadre) ou « Encastré » (elles affleurent dedans).',
      'Cliquez sur un compartiment du meuble, puis choisissez sa façade : porte, double porte, coulissante, tiroir ou niche.',
      'Pour une seule porte sur plusieurs compartiments, cliquez ensuite sur un voisin, entouré de pointillés dans la Vue 3D.',
      'Recommencez pour chaque compartiment. « Aucune » le laisse ouvert.',
    ],
    tips: [
      'Le bouton « Groupe parent », dans le petit menu de la sélection, prend tout un caisson pour lui poser une seule porte.',
      'Les versions « Push » s’ouvrent d’une pression, sans poignée.',
      '« Ouvrir les portes », sur la vue, montre l’intérieur du meuble.',
    ],
  },
  [STEP.MATERIALS]: {
    purpose: 'Choisissez la matière, puis la couleur de votre meuble.',
    actions: [
      'Choisissez une matière : les couleurs proposées en dépendent.',
      'Cliquez sur une pastille de « Couleur du meuble » : tout le meuble prend cette couleur.',
      'Pour mélanger, ouvrez « Personnaliser une partie » et changez la couleur des portes, des tiroirs, des étagères, du fond ou du socle.',
      'Pour une seule porte, un seul tiroir ou une niche, cliquez dessus sur le meuble, puis choisissez sa couleur.',
    ],
    tips: ['Un doute sur une teinte ? « Commander des échantillons » vous permet de la voir en vrai.'],
  },
  [STEP.HANDLES]: {
    purpose: 'Choisissez comment s’ouvrent vos portes et vos tiroirs : le type de poignée, puis son modèle.',
    actions: [
      'Dans « Type d’ouverture », choisissez un système : poignée ronde, verticale, horizontale, encastrée, ou « Système push » (sans poignée, la façade s’ouvre d’une pression).',
      'Choisissez ensuite un modèle : il se pose sur toutes les portes et tous les tiroirs du meuble.',
      'Pour une poignée différente, cliquez sur une porte ou un tiroir du meuble et choisissez son modèle.',
    ],
    tips: [
      'Les portes et tiroirs « Push » s’ouvrent d’une pression : ils n’ont pas de poignée.',
      'Les portes coulissantes ne prennent qu’une poignée encastrée : le « Système push » leur est refusé, elles se tirent par leur poignée.',
      'Sans porte ni tiroir, rien à choisir ici : passez à l’étape suivante.',
    ],
  },
  [STEP.FINISHES]: {
    purpose: 'Ajoutez les derniers détails, vérifiez tout, puis demandez votre devis.',
    actions: [
      'Cliquez sur un compartiment pour y ajouter un éclairage LED, une penderie ou un passe-câble, ou pour rendre mobile l’étagère au-dessus ou en dessous de lui.',
      'Choisissez « En kit » pour le monter vous-même, ou « Posé par un artisan » pour qu’un menuisier le monte et l’installe chez vous.',
      'Relisez le récapitulatif : mesures, matière, façades, poignées et prix.',
      'Tout est bon ? Demandez votre devis avec le bouton à côté du prix.',
    ],
    tips: [
      'Une tablette mobile a de petits trous de perçage dans les plaques latérales, au-dessus et en dessous : on peut la monter ou la descendre. Le choix se fait étagère par étagère, et seulement entre deux compartiments vides (ou sans fond) : sans tiroir, porte, niche ni division.',
      '« Voir chez moi » montre le meuble dans votre pièce, à taille réelle, avec un téléphone ou une tablette.',
    ],
  },
};

export const STEP_HELP = Object.fromEntries(
  Object.entries(STEP_HELP_TEXT).map(([step, content]) => [step, typesetContent(content)])
) as Record<ConfigStep, StepHelpContent>;

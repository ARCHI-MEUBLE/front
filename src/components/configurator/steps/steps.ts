import { Columns3, DoorClosed, GripHorizontal, PanelBottom, Palette, Ruler, Sparkles, type LucideIcon } from 'lucide-react';

export type ConfigStep = 1 | 2 | 3 | 4 | 5 | 6 | 7;

// Ordre du parcours : du global (taille) au local (compartiments), puis matières et finitions
export const STEP = {
  DIMENSIONS: 1,
  BASE_AND_EDGES: 2,
  DIVISION: 3,
  DOORS: 4,
  MATERIALS: 5,
  HANDLES: 6,
  FINISHES: 7,
} as const satisfies Record<string, ConfigStep>;

export interface StepDefinition {
  id: ConfigStep;
  label: string;
  title: string;
  hint: string;
  // Vue affichée par défaut dans le viewer quand on arrive sur l'étape
  view: 'plan' | '3d';
  // Pictogramme de la barre d'étapes, plus parlant qu'un numéro ; sans lui, le numéro s'affiche
  icon?: LucideIcon;
}

export const CONFIG_STEPS: StepDefinition[] = [
  {
    id: STEP.DIMENSIONS,
    icon: Ruler,
    label: 'Dimensions',
    title: 'Taille de votre meuble',
    hint: 'Commencez par la taille : largeur, profondeur et hauteur en millimètres.',
    view: '3d',
  },
  {
    id: STEP.BASE_AND_EDGES,
    icon: PanelBottom,
    label: 'Base & bords',
    title: 'Base & bords',
    hint: 'Réglez le plateau, les bords et le socle du meuble.',
    view: '3d',
  },
  {
    id: STEP.DIVISION,
    icon: Columns3,
    label: 'Division',
    title: "Divisez l'intérieur",
    hint: 'Réglez le nombre de colonnes et d\'étagères, ou cliquez sur une zone pour la diviser à part.',
    view: '3d',
  },
  {
    id: STEP.DOORS,
    icon: DoorClosed,
    label: 'Portes & tiroirs',
    title: 'Portes & tiroirs',
    hint: 'Habillez chaque compartiment d\'une porte, d\'un tiroir ou d\'une niche, puis choisissez le montage des façades.',
    view: '3d',
  },
  {
    id: STEP.MATERIALS,
    icon: Palette,
    label: 'Matières',
    title: 'Matières & couleurs',
    hint: 'Choisissez la matière, puis la couleur de chaque partie du meuble.',
    view: '3d',
  },
  {
    id: STEP.HANDLES,
    icon: GripHorizontal,
    label: 'Poignées',
    title: 'Poignées',
    hint: 'Choisissez la poignée de tout le meuble, puis, si vous le souhaitez, celle d’une porte ou d’un tiroir en cliquant dessus.',
    view: '3d',
  },
  {
    id: STEP.FINISHES,
    icon: Sparkles,
    label: 'Finitions',
    title: 'Accessoires & finitions',
    hint: 'Dernières touches : éclairage, penderie, en kit ou posé par un artisan, puis vérifiez le récapitulatif.',
    view: '3d',
  },
];

export const LAST_STEP: ConfigStep = STEP.FINISHES;

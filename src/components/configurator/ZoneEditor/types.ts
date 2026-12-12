import type { LedColor } from '@/lib/configurator/zoneLight';

export type ZoneContent = 'empty' | 'drawer' | 'dressing' | 'shelf' | 'door' | 'door_right' | 'door_double' | 'sliding_door' | 'mirror_door' | 'mirror_door_right' | 'push_door' | 'push_door_right' | 'push_drawer' | 'niche';

export type HandleType = 'vertical_bar' | 'horizontal_bar' | 'knob' | 'recessed';

// Couleur spécifique à une zone (tiroir, porte, etc.)
export interface ZoneColor {
  colorId: number | null;
  hex: string | null;
  imageUrl?: string | null;
}

export type Zone = {
  id: string;
  type: 'leaf' | 'horizontal' | 'vertical';
  content?: ZoneContent;
  doorContent?: ZoneContent; // Portes superposées sur une zone (feuille ou parent)
  children?: Zone[];
  height?: number;
  splitRatio?: number; // Pour 2 enfants (0-100 pour le premier)
  splitRatios?: number[]; // Pour 3+ enfants (pourcentages)
  hasLight?: boolean;
  // Couleur du boîtier du spot LED, quand hasLight (voir lib/configurator/zoneLight.ts) ; absente : blanc
  lightColor?: LedColor;
  hasCableHole?: boolean;
  // Tablette mobile : l'étagère juste sous cette zone (entre elle et la suivante, dans une division horizontale) est
  // percée de petits trous de perçage dans les plaques latérales, pour la monter ou la descendre. Une étagère se
  // repère par la zone qui la surmonte : le choix suit cette zone quand on ajoute ou retire des sections. Sans effet
  // sur la dernière zone d'un groupe, qui n'a pas d'étagère dessous (voir lib/configurator/movableShelves.ts).
  movableShelfBelow?: boolean;
  hasDressing?: boolean;
  handleType?: HandleType; // Ancien type de poignée (configurations enregistrées avant les modèles de poignées)
  // Poignée propre à cette porte ou ce tiroir (sinon celle du meuble, voir lib/configurator/handles.ts)
  handleModelId?: number;
  handleOrientation?: 'horizontal' | 'vertical';
  // « Système push lâche », posé sur cette seule porte ou ce seul tiroir (étape Poignées, portée « Porte ou
  // tiroir sélectionné ») : aucune poignée ne se dessine, quel que soit le modèle ou l'ancien type ci-dessus
  handleHidden?: boolean;
  // Référence de caisson de tiroir posée sur ce compartiment (voir lib/configurator/drawerModels.ts) ;
  // sans elle, la référence par défaut s'applique. Sans effet hors tiroir / tiroir Push.
  drawerModelId?: string;
  zoneColor?: ZoneColor; // Couleur spécifique pour cette zone (tiroir/porte/niche)
  // Division horizontale seulement : garder une planche entre deux tiroirs empilés (sinon elle est supprimée, voir hasDividerBetween)
  keepDividers?: boolean;
  isOpenSpace?: boolean; // Espace ouvert (pas de fond, pas de haut) pour laisser voir le mur
  noBack?: boolean; // Fond retiré sur ce seul compartiment
  nicheOffset?: number; // Décalage signé (mm) du bord avant de la niche par rapport à la position "affleurante" (au nu de la façade, par défaut). Négatif = encastrée, positif = débordante.
};

export interface ZoneContentMeta {
  label: string;
  shortLabel: string;
  icon: string;
  description: string;
}

export const ZONE_CONTENT_META: Record<ZoneContent, ZoneContentMeta> = {
  empty: {
    label: 'Espace libre',
    shortLabel: 'Vide',
    icon: '—',
    description: 'Laisser la zone vide ou avec des étagères',
  },
  drawer: {
    label: 'Tiroir',
    shortLabel: 'Tiroir',
    icon: 'T',
    description: 'Ajoute un module coulissant',
  },
  dressing: {
    label: 'Penderie',
    shortLabel: 'Penderie',
    icon: 'P',
    description: 'Ajoute une tringle de penderie',
  },
  door: {
    label: 'Porte Gauche',
    shortLabel: 'Porte G',
    icon: 'D',
    description: 'Porte à ouverture gauche',
  },
  door_right: {
    label: 'Porte Droite',
    shortLabel: 'Porte D',
    icon: 'D',
    description: 'Porte à ouverture droite',
  },
  door_double: {
    label: 'Double Porte',
    shortLabel: 'Porte x2',
    icon: 'D2',
    description: 'Deux petites portes battantes',
  },
  sliding_door: {
    label: 'Porte coulissante',
    shortLabel: 'Coulissante',
    icon: 'PC',
    description: 'Vantaux qui glissent sur un rail noir encastré, idéale pour un dressing',
  },
  shelf: {
    label: 'Étagère',
    shortLabel: 'Étagère',
    icon: 'E',
    description: 'Ajoute une étagère fixe',
  },
  mirror_door: {
    label: 'Porte vitrée gauche',
    shortLabel: 'Vitrée G',
    icon: 'V',
    description: 'Porte vitrée à ouverture gauche',
  },
  mirror_door_right: {
    label: 'Porte vitrée droite',
    shortLabel: 'Vitrée D',
    icon: 'V',
    description: 'Porte vitrée à ouverture droite',
  },
  push_door: {
    label: 'Porte Push gauche',
    shortLabel: 'Push G',
    icon: 'PTO',
    description: 'Porte Push à ouverture gauche',
  },
  push_door_right: {
    label: 'Porte Push droite',
    shortLabel: 'Push D',
    icon: 'PTO',
    description: 'Porte Push à ouverture droite',
  },
  push_drawer: {
    label: 'Tiroir Push-to-Open',
    shortLabel: 'Push Tiroir',
    icon: 'PTD',
    description: 'Tiroir sans poignée, ouverture par pression',
  },
  niche: {
    label: 'Niche',
    shortLabel: 'Niche',
    icon: 'N',
    description: 'Compartiment ouvert à l\'intérieur coloré',
  },
};

// Types pour les panneaux/faces sélectionnables du meuble
export type PanelType = 'left' | 'right' | 'top' | 'bottom' | 'back' | 'separator';

export interface PanelId {
  type: PanelType;
  index?: number; // Pour les séparateurs (sep-0, sep-1, etc.)
}

export interface PanelMeta {
  label: string;
  shortLabel: string;
  icon: string;
}

export const PANEL_META: Record<PanelType, PanelMeta> = {
  left: {
    label: 'Côté gauche',
    shortLabel: 'Gauche',
    icon: '◀',
  },
  right: {
    label: 'Côté droit',
    shortLabel: 'Droite',
    icon: '▶',
  },
  top: {
    label: 'Panneau supérieur',
    shortLabel: 'Haut',
    icon: '▲',
  },
  bottom: {
    label: 'Panneau inférieur',
    shortLabel: 'Bas',
    icon: '▼',
  },
  back: {
    label: 'Panneau arrière',
    shortLabel: 'Dos',
    icon: '■',
  },
  separator: {
    label: 'Séparateur',
    shortLabel: 'Sép.',
    icon: '|',
  },
};

// Fonction utilitaire pour créer un ID de panneau sous forme de string
export function panelIdToString(panel: PanelId): string {
  if (panel.type === 'separator' && panel.index !== undefined) {
    return `panel-separator-${panel.index}`;
  }
  return `panel-${panel.type}`;
}

// Fonction utilitaire pour parser un ID de panneau depuis une string
// Gère les formats: panel-left, panel-left-0, panel-left-0-1, panel-separator-h-root-0, etc.
export function stringToPanelId(str: string): PanelId | null {
  if (!str.startsWith('panel-')) return null;
  const rest = str.substring(6); // Enlever 'panel-'
  
  // Séparateurs: panel-separator-h-{zoneId}-{index} ou panel-separator-v-{zoneId}-{index}
  if (rest.startsWith('separator-')) {
    const index = parseInt(rest.split('-').pop() || '0', 10);
    return { type: 'separator', index: isNaN(index) ? 0 : index };
  }
  
  // Panneaux segmentés: panel-left-0, panel-top-1, panel-right-0-2, etc.
  const parts = rest.split('-');
  const baseType = parts[0];
  
  if (['left', 'right', 'top', 'bottom', 'back'].includes(baseType)) {
    // Extraire l'index du segment si présent (panel-left-0 -> index 0)
    const index = parts.length > 1 ? parseInt(parts[1], 10) : undefined;
    return { type: baseType as PanelType, index: isNaN(index as number) ? undefined : index };
  }
  
  return null;
}

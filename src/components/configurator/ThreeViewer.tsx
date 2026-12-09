import React from 'react';
import dynamic from 'next/dynamic';

import { Zone } from './ZoneEditor/types';
import { ComponentColors } from './MaterialSelector';
import type { ThreeCanvasHandle } from './types';
import type { RoomScene } from './scene/Room';
import type { WorktopJoint } from '@/lib/configurator/worktop';
import type { HandleDefaults, HandleModel } from '@/lib/configurator/handles';
import { WebGLFallbackMessage, WebGLGuard } from '@/components/three/WebGLGuard';

// On utilise dynamic import pour forcer le rendu côté client uniquement
const ThreeCanvas = dynamic(() => import('./ThreeCanvas'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-am-paper" style={{ minHeight: '100%' }}>
      <div className="flex flex-col items-center gap-3">
        <div className="h-10 w-10 animate-spin border-4 border-am-navy border-t-transparent rounded-full" />
        <p className="text-sm font-medium text-black/65">Initialisation du studio 3D...</p>
      </div>
    </div>
  )
});

export interface ThreeViewerProps {
  width: number;
  height: number;
  depth: number;
  color: string;
  imageUrl?: string | null;
  hasSocle: boolean;
  socle?: string;
  // Hauteur (mm) du caisson bois, 80 à 150 (voir lib/configurator/plinth.ts) ; absente : 100 mm
  socleHeightMm?: number;
  // Plateau de meuble (plan de travail) posé sur le caisson, compris dans la hauteur totale
  hasWorktop?: boolean;
  // Jonction du plateau avec les portes, en applique seulement
  worktopJoint?: WorktopJoint;
  rootZone: Zone | null;
  selectedZoneIds?: string[];
  // false : la zone sélectionnée n'est soulignée que par un contour, sans voile orangé
  selectionTint?: boolean;
  // Compartiments voisins de la sélection que l'on peut lui ajouter via leur bouton « + » (étape Portes)
  neighborZoneIds?: string[];
  onAddNeighbor?: (id: string) => void;
  // Compartiments de la sélection que l'on peut en retirer via leur bouton « − » (étape Portes)
  removableZoneIds?: string[];
  onRemoveFromSelection?: (id: string) => void;
  onSelectZone?: (id: string | null) => void;
  isBuffet?: boolean;
  doorsOpen?: boolean;
  showDecorations?: boolean;
  // true : les tiroirs ne sont pas dessinés, on voit mieux les planches derrière
  hideFacades?: boolean;
  // Pièce autour du meuble (neutre par défaut)
  roomScene?: RoomScene;
  // Salon, Chambre : lampes allumées, ambiance du soir
  roomLightsOn?: boolean;
  onToggleDoors?: () => void;
  componentColors?: ComponentColors;
  useMultiColor?: boolean;
  doorType?: 'none' | 'single' | 'double';
  doorSide?: 'left' | 'right';
  mountingStyle?: 'applique' | 'encastre';
  // Bords avant arrondis, pleine hauteur (voir char=="Z" côté back), indépendants l'un de l'autre
  roundedLeft?: boolean;
  roundedLeftWidth?: number;
  roundedLeftDepth?: number;
  roundedRight?: boolean;
  roundedRightWidth?: number;
  roundedRightDepth?: number;
  onCaptureReady?: (captureFunction: () => string | null) => void;
  // Panel selection and deletion
  selectedPanelIds?: Set<string>;
  onSelectPanel?: (panelId: string | null) => void;
  deletedPanelIds?: Set<string>;
  // Fourni : les cloisons et étagères portent une poignée qu'on fait glisser, comme dans le plan 2D
  onResizeDivider?: (zoneId: string, ratios: number[]) => void;
  // Fourni : la partie sélectionnée affiche ses cotes intérieures, qu'on peut saisir (mêmes règles que le plan 2D)
  onResizeZoneInterior?: (zoneId: string, axis: 'width' | 'height', interiorMm: number) => void;
  // Modèles de poignées de l'admin et choix pour tout le meuble (config_data.handles) ; sans eux, barres par défaut
  handleModels?: HandleModel[];
  handleDefaults?: HandleDefaults;
  // 3D indisponible sur l'appareil (WebGL bloqué ou absent) ou scène plantée : le configurateur passe au plan 2D
  onWebGLUnavailable?: () => void;
  // Vue cachée (plan 2D affiché) : la scène n'est plus dessinée, mais reste prête pour le retour en 3D
  paused?: boolean;
}

// Export du type pour utilisation externe
export type { ThreeCanvasHandle };

export default function ThreeViewer({ onWebGLUnavailable, ...props }: ThreeViewerProps) {
  // On s'assure que le conteneur a une taille explicite
  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      <WebGLGuard
        fallback={<WebGLFallbackMessage>La vue 3D ne peut pas s&apos;afficher sur cet appareil : utilisez le plan 2D.</WebGLFallbackMessage>}
        onUnavailable={() => onWebGLUnavailable?.()}
      >
        <ThreeCanvas {...props} />
      </WebGLGuard>
    </div>
  );
}

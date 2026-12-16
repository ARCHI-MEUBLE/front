import { useCallback, useMemo, useEffect } from 'react';
import toast from 'react-hot-toast';
import ZoneCanvas, { type PlanDimensionEditing } from './ZoneCanvas';
import ZoneControls, { SelectedZoneDimensions, type AdjacentShelf, type ZoneControlSection } from './ZoneControls';
import { Zone, ZoneContent } from './types';
import { setZoneFacade } from '@/lib/configurator/zoneFacades';
import { selectionSizeMm } from '@/lib/configurator/zoneSelection';
import { MIN_COMPARTMENT_HEIGHT_MM, MIN_COMPARTMENT_WIDTH_MM, rootInteriorSize } from '@/lib/configurator/constraints';
import { getZoneInteriorSizeMm } from '@/lib/configurator/zoneBounds';
import type { LedColor } from '@/lib/configurator/zoneLight';
import { setDivisionCount, type DivisionDirection } from '@/lib/configurator/zoneDivision';
import { removeSection } from '@/lib/configurator/zoneRemoval';
import { applySplitRatios } from '@/lib/configurator/zoneResize';
import type { DimensionKey } from '@/lib/configurator/constraints';
import { clampFurnitureDimension, planResizeNotice, resizeFromPlan } from '@/lib/configurator/planDimensions';
import { isMovableShelf, movableShelfBlockReason, shelvesAround, toggleMovableShelf } from '@/lib/configurator/movableShelves';
import type { MountingStyle } from '@/lib/configurator/worktop';

export { default as PanelPlanCanvas } from './PanelPlanCanvas';
export type { ZoneControlSection } from './ZoneControls';
export { type Zone, type ZoneContent, type ZoneColor, type PanelId, type PanelType, PANEL_META, panelIdToString, stringToPanelId } from './types';

interface ZoneEditorProps {
  rootZone: Zone;
  selectedZoneIds: string[];
  onRootZoneChange: (zone: Zone) => void;
  onSelectedZoneIdsChange: (ids: string[]) => void;
  width: number;
  height: number;
  // Profondeur du meuble : certaines options en dépendent (tiroirs, penderie)
  depth?: number;
  // Montage des façades (applique par défaut) : en encastré, la façade recule dans l'ouverture et prend de la profondeur
  // aux glissières de tiroir
  mountingStyle?: MountingStyle;
  // Le meuble a des pieds/un socle : réduit la hauteur intérieure utile affichée dans chaque compartiment du plan,
  // et y ajoute une bande représentant le socle
  hasSocle?: boolean;
  // Hauteur (mm) du socle quand il y en a un : la bande du plan et la hauteur intérieure suivent (100 mm sans valeur)
  plinthHeightMm?: number;
  // Plateau de meuble posé sur le caisson : même principe que le socle, une bande au-dessus du plan
  hasWorktop?: boolean;
  // Bords avant arrondis actifs : affiche un repère schématique sur le bord gauche/droit du plan
  roundedLeft?: boolean;
  roundedLeftWidthMm?: number;
  roundedRight?: boolean;
  roundedRightWidthMm?: number;
  hideControls?: boolean;
  hideCanvas?: boolean;
  // Masque les champs largeur/hauteur de la zone sélectionnée (utile hors de l'étape Division)
  hideDimensions?: boolean;
  // Hauteur maximale du plan 2D en pixels
  canvasMaxHeight?: number;
  // Cotes du plan modifiables au double-clic : reçoit la nouvelle largeur totale, hauteur totale ou profondeur du
  // meuble (les cases se règlent dans l'arbre de zones). Absent : le plan se lit seulement.
  onFurnitureDimensionChange?: (key: DimensionKey, valueMm: number) => void;
  // Sections de réglages affichées sous le plan (toutes par défaut)
  controlSections?: ZoneControlSection[];
  showNumbers?: boolean;
  // Planches retirées avec l'outil 3D : montrées en pointillés sur le plan
  deletedPanelIds?: ReadonlySet<string>;
  // Contenu à afficher entre le canvas et les contrôles
  renderAfterCanvas?: React.ReactNode;
  // Expose les actions pour une utilisation externe (ActionBar)
  onSplitZone?: (zoneId: string, direction: 'horizontal' | 'vertical', count?: number) => void;
  onSetZoneContent?: (zoneId: string, content: ZoneContent) => void;
  onSetDoorContent?: (zoneId: string, content: ZoneContent) => void;
  onResetZone?: (zoneId: string) => void;
  onToggleLight?: (zoneId: string) => void;
  onToggleCableHole?: (zoneId: string) => void;
  onToggleDressing?: (zoneId: string) => void;
  onApplyNoBack?: (zoneId: string) => void;
  onGroupZones?: (zoneIds: string[], forceContent?: ZoneContent) => void;
  onDeleteSection?: (zoneId: string) => void;
  isAdminCreateModel?: boolean;
  exposeActions?: (actions: {
    splitZone: (zoneId: string, direction: 'horizontal' | 'vertical', count?: number) => void;
    setZoneContent: (zoneId: string, content: ZoneContent) => void;
    setDoorContent: (zoneId: string, content: ZoneContent) => void;
    resetZone: (zoneId: string) => void;
    toggleLight: (zoneId: string) => void;
    toggleCableHole: (zoneId: string) => void;
    toggleDressing: (zoneId: string) => void;
    applyNoBack: (zoneId: string) => void;
    groupZones: (zoneIds: string[], forceContent?: ZoneContent) => void;
    selectedZoneInfo: { zone: Zone; parent: Zone | null } | null;
  }) => void;
}

export default function ZoneEditor({
  rootZone,
  selectedZoneIds,
  onRootZoneChange,
  onSelectedZoneIdsChange,
  width,
  height,
  depth,
  mountingStyle,
  hasSocle,
  plinthHeightMm,
  hasWorktop,
  roundedLeft,
  roundedLeftWidthMm,
  roundedRight,
  roundedRightWidthMm,
  hideControls,
  hideCanvas,
  hideDimensions,
  canvasMaxHeight,
  onFurnitureDimensionChange,
  controlSections,
  showNumbers,
  deletedPanelIds,
  renderAfterCanvas,
  onToggleLight,
  onToggleCableHole,
  onToggleDressing,
  onApplyNoBack,
  onGroupZones,
  onSetZoneContent,
  onSetDoorContent,
  onDeleteSection,
  isAdminCreateModel,
  exposeActions,
  onSelectZone,
}: ZoneEditorProps & { onSelectZone?: (id: string | null) => void }) {
  // Trouver une zone avec son parent
  const findZoneWithParent = useCallback(
    (current: Zone, targetId: string | null, parent: Zone | null = null): { zone: Zone; parent: Zone | null } | null => {
      if (!targetId) return null;
      if (current.id === targetId) {
        return { zone: current, parent };
      }

      if (!current.children) {
        return null;
      }

      for (const child of current.children) {
        const result = findZoneWithParent(child, targetId, current);
        if (result) {
          return result;
        }
      }

      return null;
    },
    []
  );

  const selectedZoneInfo = useMemo(
    () => findZoneWithParent(rootZone, selectedZoneIds[0] || null),
    [findZoneWithParent, rootZone, selectedZoneIds]
  );

  const selectedZone = selectedZoneInfo?.zone ?? rootZone;
  const parentZone = selectedZoneInfo?.parent ?? null;

  // Détecter si plusieurs zones sélectionnées partagent le même parent (pour ajuster le groupe)
  const multiSelectInfo = useMemo(() => {
    if (selectedZoneIds.length < 2) return null;

    // Trouver le parent de chaque zone sélectionnée
    const parents: { zone: Zone; parent: Zone | null }[] = [];
    for (const id of selectedZoneIds) {
      const info = findZoneWithParent(rootZone, id);
      if (info) parents.push(info);
    }

    // Vérifier que tous ont le même parent
    if (parents.length !== selectedZoneIds.length) return null;
    const firstParent = parents[0].parent;
    if (!firstParent) return null;

    const allSameParent = parents.every(p => p.parent?.id === firstParent.id);
    if (!allSameParent) return null;

    // Vérifier si toutes les zones sélectionnées sont des enfants directs de ce parent
    const selectedIds = new Set(selectedZoneIds);
    const allAreDirectChildren = firstParent.children?.every(child =>
      selectedIds.has(child.id) || !selectedIds.has(child.id)
    ) ?? false;

    // Vérifier si TOUS les enfants du parent sont sélectionnés
    const allChildrenSelected = firstParent.children?.every(child => selectedIds.has(child.id)) ?? false;

    return {
      commonParent: firstParent,
      allChildrenSelected,
      selectedZones: parents.map(p => p.zone)
    };
  }, [selectedZoneIds, rootZone, findZoneWithParent]);

  // Calculer la hauteur d'une zone en mm (parcours récursif)
  const calculateZoneHeight = useCallback(
    (targetId: string, zone: Zone = rootZone, availableHeight: number = height): number => {
      if (zone.id === targetId) {
        return availableHeight;
      }

      if (!zone.children || zone.children.length === 0) {
        return 0;
      }

      // Pour les divisions horizontales, la hauteur est partagée entre les enfants
      if (zone.type === 'horizontal') {
        const ratios = zone.children.length === 2 && zone.splitRatio !== undefined
          ? [zone.splitRatio, 100 - zone.splitRatio]
          : zone.splitRatios || zone.children.map(() => 100 / zone.children!.length);

        for (let i = 0; i < zone.children.length; i++) {
          const childHeight = availableHeight * (ratios[i] / 100);
          const result = calculateZoneHeight(targetId, zone.children[i], childHeight);
          if (result > 0) return result;
        }
      } else {
        // Pour les divisions verticales, la hauteur reste la même
        for (const child of zone.children) {
          const result = calculateZoneHeight(targetId, child, availableHeight);
          if (result > 0) return result;
        }
      }

      return 0;
    },
    [rootZone, height]
  );

  const selectedZoneHeightMm = useMemo(
    () => Math.round(calculateZoneHeight(selectedZone.id)),
    [calculateZoneHeight, selectedZone.id]
  );

  // Calculer la largeur d'une zone en mm (parcours récursif)
  const calculateZoneWidth = useCallback(
    (targetId: string, zone: Zone = rootZone, availableWidth: number = width): number => {
      if (zone.id === targetId) {
        return availableWidth;
      }

      if (!zone.children || zone.children.length === 0) {
        return 0;
      }

      // Pour les divisions verticales, la largeur est partagée entre les enfants
      if (zone.type === 'vertical') {
        const ratios = zone.children.length === 2 && zone.splitRatio !== undefined
          ? [zone.splitRatio, 100 - zone.splitRatio]
          : zone.splitRatios || zone.children.map(() => 100 / zone.children!.length);

        for (let i = 0; i < zone.children.length; i++) {
          const childWidth = availableWidth * (ratios[i] / 100);
          const result = calculateZoneWidth(targetId, zone.children[i], childWidth);
          if (result > 0) return result;
        }
      } else {
        // Pour les divisions horizontales, la largeur reste la même
        for (const child of zone.children) {
          const result = calculateZoneWidth(targetId, child, availableWidth);
          if (result > 0) return result;
        }
      }

      return 0;
    },
    [rootZone, width]
  );

  const selectedZoneWidthMm = useMemo(
    () => Math.round(calculateZoneWidth(selectedZone.id)),
    [calculateZoneWidth, selectedZone.id]
  );

  // Taille intérieure utile (planches déduites) de la zone sélectionnée : c'est elle, et non la taille nominale,
  // qui sert à juger des limites physiques (façade, penderie, divisions possibles)
  const selectedInteriorMm = useMemo(
    () => getZoneInteriorSizeMm(rootZone, selectedZone.id, width, height, !!hasSocle, !!hasWorktop, plinthHeightMm),
    [rootZone, selectedZone.id, width, height, hasSocle, hasWorktop, plinthHeightMm]
  );

  // Largeur couverte par plusieurs compartiments voisins (porte commune)
  const multiSelectionWidthMm = useMemo(() => {
    if (selectedZoneIds.length < 2) return undefined;
    const interior = rootInteriorSize(width, height, !!hasSocle, !!hasWorktop, plinthHeightMm);
    const size = selectionSizeMm(rootZone, selectedZoneIds, interior.width, interior.height);
    return size ? Math.round(size.width) : undefined;
  }, [selectedZoneIds, rootZone, width, height, hasSocle, hasWorktop, plinthHeightMm]);

  // Diviser une zone
  const splitZone = useCallback(
    (zoneId: string, direction: 'horizontal' | 'vertical', requestedCount: number = 2) => {
      const count = Math.max(requestedCount, 2);
      const updateZone = (z: Zone): Zone => {
        if (z.id === zoneId) {
          // Pour 2 enfants: utiliser splitRatio
          // Pour 3+ enfants: utiliser splitRatios
          const equalRatio = 100 / count;
          return {
            ...z,
            type: direction,
            content: undefined,
            splitRatio: count === 2 ? 50 : undefined,
            splitRatios: count > 2 ? (() => {
              // Calculer les ratios arrondis
              const ratios = Array(count).fill(equalRatio).map(r => Math.round(r));
              // Ajuster le dernier ratio pour que la somme soit exactement 100
              const sum = ratios.reduce((a, b) => a + b, 0);
              ratios[ratios.length - 1] += 100 - sum;
              return ratios;
            })() : undefined,
            children: Array.from({ length: count }, (_, i) => ({
              id: `${zoneId}-${i}`,
              type: 'leaf' as const,
              content: 'empty' as ZoneContent,
            })),
          };
        }
        if (z.children) {
          return { ...z, children: z.children.map(updateZone) };
        }
        return z;
      };

      onRootZoneChange(updateZone(rootZone));
      onSelectedZoneIdsChange([`${zoneId}-0`]);
    },
    [rootZone, onRootZoneChange, onSelectedZoneIdsChange]
  );

  // Modifier le contenu
  const setZoneContent = useCallback(
    (zoneId: string, content: ZoneContent) => {
      if (onSetZoneContent) {
        onSetZoneContent(zoneId, content);
      } else {
        onRootZoneChange(setZoneFacade(rootZone, zoneId, content).root);
      }
    },
    [rootZone, onRootZoneChange, onSetZoneContent]
  );

  // Modifier les portes
  const setDoorContent = useCallback(
    (zoneId: string, content: ZoneContent) => {
      if (onSetDoorContent) {
        onSetDoorContent(zoneId, content);
      } else {
        onRootZoneChange(setZoneFacade(rootZone, zoneId, content).root);
      }
    },
    [rootZone, onRootZoneChange, onSetDoorContent]
  );

  // Basculer l'éclairage
  const toggleLight = useCallback(
    (zoneId: string) => {
      if (onToggleLight) {
        onToggleLight(zoneId);
      } else {
        const updateZone = (z: Zone): Zone => {
          if (z.id === zoneId && z.type === 'leaf') {
            return { ...z, hasLight: !z.hasLight };
          }
          if (z.children) {
            return { ...z, children: z.children.map(updateZone) };
          }
          return z;
        };
        onRootZoneChange(updateZone(rootZone));
      }
    },
    [rootZone, onRootZoneChange, onToggleLight]
  );

  // Basculer le passe-câble
  const toggleCableHole = useCallback(
    (zoneId: string) => {
      if (onToggleCableHole) {
        onToggleCableHole(zoneId);
      } else {
        const updateZone = (z: Zone): Zone => {
          if (z.id === zoneId && z.type === 'leaf') {
            return { ...z, hasCableHole: !z.hasCableHole };
          }
          if (z.children) {
            return { ...z, children: z.children.map(updateZone) };
          }
          return z;
        };
        onRootZoneChange(updateZone(rootZone));
      }
    },
    [rootZone, onRootZoneChange, onToggleCableHole]
  );

  // Tablette mobile : les étagères au-dessus et en dessous du compartiment sélectionné, et leur choix. Une seule
  // zone sélectionnée, et un compartiment : un groupe n'a pas d'étagère « à lui ».
  const adjacentShelves = useMemo(() => {
    if (selectedZoneIds.length !== 1 || selectedZone.type !== 'leaf') return undefined;
    const around = shelvesAround(rootZone, selectedZone.id);
    // Seulement entre deux compartiments vides (ou sans fond) : sinon la raison s'affiche, et un choix resté sur une
    // étagère devenue impossible n'est plus montré comme actif (il revient si les compartiments se vident)
    const withChoice = (shelf: { zoneId: string } | null, side: 'above' | 'below'): AdjacentShelf | null => {
      if (!shelf) return null;
      const blockedReason = movableShelfBlockReason(rootZone, shelf, selectedZone.id, side);
      return { zoneId: shelf.zoneId, mobile: !blockedReason && isMovableShelf(rootZone, shelf), blockedReason };
    };
    return { above: withChoice(around.above, 'above'), below: withChoice(around.below, 'below') };
  }, [rootZone, selectedZone, selectedZoneIds.length]);

  const toggleMovableShelfOf = useCallback(
    (shelfZoneId: string) => onRootZoneChange(toggleMovableShelf(rootZone, { zoneId: shelfZoneId })),
    [rootZone, onRootZoneChange]
  );

  // Garder (ou non) la planche entre deux tiroirs empilés d'une division horizontale
  const toggleKeepDividers = useCallback(
    (zoneId: string) => {
      const updateZone = (z: Zone): Zone => {
        if (z.id === zoneId && z.type === 'horizontal') {
          return { ...z, keepDividers: z.keepDividers ? undefined : true };
        }
        if (z.children) {
          return { ...z, children: z.children.map(updateZone) };
        }
        return z;
      };
      onRootZoneChange(updateZone(rootZone));
    },
    [rootZone, onRootZoneChange]
  );

  // Pose un fond vide : retire aussi la façade, un fond vide n'a rien à porter
  const applyNoBack = useCallback(
    (zoneId: string) => {
      if (onApplyNoBack) {
        onApplyNoBack(zoneId);
      } else {
        const updateZone = (z: Zone): Zone => {
          if (z.id === zoneId && z.type === 'leaf') {
            return { ...z, noBack: true, content: 'empty' };
          }
          if (z.children) {
            return { ...z, children: z.children.map(updateZone) };
          }
          return z;
        };
        onRootZoneChange(updateZone(rootZone));
      }
    },
    [rootZone, onRootZoneChange, onApplyNoBack]
  );

  // Basculer la penderie
  const toggleDressing = useCallback(
    (zoneId: string) => {
      if (onToggleDressing) {
        onToggleDressing(zoneId);
      } else {
        const updateZone = (z: Zone): Zone => {
          if (z.id === zoneId && z.type === 'leaf') {
            return { ...z, hasDressing: !z.hasDressing };
          }
          if (z.children) {
            return { ...z, children: z.children.map(updateZone) };
          }
          return z;
        };
        onRootZoneChange(updateZone(rootZone));
      }
    },
    [rootZone, onRootZoneChange, onToggleDressing]
  );

  // Définir le décalage de la niche (mm, signé ; undefined/0 = affleurante)
  const setNicheOffset = useCallback(
    (zoneId: string, offsetMm: number | undefined) => {
      const updateZone = (z: Zone): Zone => {
        if (z.id === zoneId && z.type === 'leaf') {
          return { ...z, nicheOffset: offsetMm };
        }
        if (z.children) {
          return { ...z, children: z.children.map(updateZone) };
        }
        return z;
      };
      onRootZoneChange(updateZone(rootZone));
    },
    [rootZone, onRootZoneChange]
  );

  // Couleur du boîtier du spot LED de ce compartiment (voir lib/configurator/zoneLight.ts)
  const setLightColor = useCallback(
    (zoneId: string, color: LedColor) => {
      const updateZone = (z: Zone): Zone => {
        if (z.id === zoneId && z.type === 'leaf') {
          return { ...z, lightColor: color };
        }
        if (z.children) {
          return { ...z, children: z.children.map(updateZone) };
        }
        return z;
      };
      onRootZoneChange(updateZone(rootZone));
    },
    [rootZone, onRootZoneChange]
  );

  // Poser la référence de tiroir choisie sur ce seul compartiment (voir lib/configurator/drawerModels.ts)
  const setDrawerModel = useCallback(
    (zoneId: string, modelKey: string) => {
      const updateZone = (z: Zone): Zone => {
        if (z.id === zoneId && z.type === 'leaf') {
          return { ...z, drawerModelId: modelKey };
        }
        if (z.children) {
          return { ...z, children: z.children.map(updateZone) };
        }
        return z;
      };
      onRootZoneChange(updateZone(rootZone));
    },
    [rootZone, onRootZoneChange]
  );

  // Réinitialiser une zone
  const resetZone = useCallback(
    (zoneId: string) => {
      const updateZone = (z: Zone): Zone => {
        if (z.id === zoneId) {
          return {
            ...z,
            type: 'leaf',
            content: z.doorContent ?? 'empty',
            doorContent: undefined,
            children: undefined,
            splitRatio: undefined,
            splitRatios: undefined,
            hasLight: false,
            lightColor: undefined,
            hasCableHole: false,
          };
        }
        if (z.children) {
          return { ...z, children: z.children.map(updateZone) };
        }
        return z;
      };

      onRootZoneChange(updateZone(rootZone));
      onSelectedZoneIdsChange([zoneId]);
    },
    [rootZone, onRootZoneChange, onSelectedZoneIdsChange]
  );

  // Supprimer une section : sa voisine (au-dessus ou à gauche, sinon en dessous ou à droite) prend sa place
  const deleteSection = useCallback(
    (zoneId: string) => {
      if (onDeleteSection) {
        onDeleteSection(zoneId);
        return;
      }
      const result = removeSection(rootZone, zoneId);
      if (!result.root) return;
      onRootZoneChange(result.root);
      onSelectedZoneIdsChange([result.keptId]);
    },
    [rootZone, onDeleteSection, onRootZoneChange, onSelectedZoneIdsChange]
  );

  // Modifier le ratio
  const setSplitRatio = useCallback(
    (zoneId: string, ratio: number) => {
      const updateZone = (z: Zone): Zone => {
        if (z.id === zoneId && (z.type === 'horizontal' || z.type === 'vertical')) {
          // splitRatios prime sur splitRatio : on l'efface pour que le nouveau ratio soit pris en compte
          return { ...z, splitRatio: ratio, splitRatios: undefined };
        }
        if (z.children) {
          return { ...z, children: z.children.map(updateZone) };
        }
        return z;
      };

      onRootZoneChange(updateZone(rootZone));
    },
    [rootZone, onRootZoneChange]
  );

  // Modifier les ratios multiples (pour 3+ enfants)
  const setSplitRatios = useCallback(
    (zoneId: string, ratios: number[]) => {
      const updateZone = (z: Zone): Zone => {
        if (z.id === zoneId && (z.type === 'horizontal' || z.type === 'vertical')) {
          return { ...z, splitRatios: ratios };
        }
        if (z.children) {
          return { ...z, children: z.children.map(updateZone) };
        }
        return z;
      };

      onRootZoneChange(updateZone(rootZone));
    },
    [rootZone, onRootZoneChange]
  );

  // Gérer le changement de ratio depuis le canvas (drag). splitRatio et splitRatios restent d'accord : avec deux
  // enfants, écrire seulement splitRatio ne changeait rien si splitRatios avait déjà été rempli (largeur saisie).
  const handleRatioChange = useCallback(
    (zoneId: string, ratios: number[]) => {
      onRootZoneChange(applySplitRatios(rootZone, zoneId, ratios));
    },
    [rootZone, onRootZoneChange]
  );

  // Cotes saisies dans le plan 2D. Une valeur ajustée (taille minimale d'une case, limites du meuble) est expliquée.
  const planEditing = useMemo<PlanDimensionEditing | undefined>(() => {
    if (!onFurnitureDimensionChange) return undefined;
    const roundedWidthMm = (roundedLeft ? roundedLeftWidthMm ?? 0 : 0) + (roundedRight ? roundedRightWidthMm ?? 0 : 0);
    const frame = { usableWidthMm: width, heightMm: height, hasSocle: !!hasSocle, plinthHeightMm, hasWorktop: !!hasWorktop, roundedWidthMm };
    const notify = (notice: string | null) => {
      if (notice) toast(notice, { id: 'plan-dimension', duration: 5000 });
    };
    return {
      // `extraMm` : planches comprises dans la valeur saisie sur une chaîne de cotes (taille extérieure). Trop petite pour
      // les contenir, la valeur revient à la plus petite case possible, que la phrase affichée explique.
      onResizeZone: (zoneId, axis, valueMm, extraMm = 0) => {
        const result = resizeFromPlan(rootZone, zoneId, axis, Math.max(1, valueMm - extraMm), frame);
        if (!result) return;
        if (result.kind === 'zone') {
          if (result.root !== rootZone) onRootZoneChange(result.root);
        } else {
          onFurnitureDimensionChange(result.axis, result.furnitureMm);
        }
        notify(planResizeNotice(result, extraMm));
      },
      onFurnitureDimensionChange: (key, valueMm) => {
        const { valueMm: applied, notice } = clampFurnitureDimension(key, valueMm);
        onFurnitureDimensionChange(key, applied);
        notify(notice);
      },
    };
  }, [onFurnitureDimensionChange, roundedLeft, roundedLeftWidthMm, roundedRight, roundedRightWidthMm, width, height, hasSocle, plinthHeightMm, hasWorktop, rootZone, onRootZoneChange]);

  // Compteurs Colonnes / Étagères : la zone reste sélectionnée pour continuer à l'ajuster
  const setZoneDivisionCount = useCallback(
    (zoneId: string, direction: DivisionDirection, count: number) => {
      onRootZoneChange(setDivisionCount(rootZone, zoneId, direction, count));
      onSelectedZoneIdsChange([zoneId]);
    },
    [rootZone, onRootZoneChange, onSelectedZoneIdsChange]
  );

  // Grouper des zones
  const groupZones = useCallback(
    (zoneIds: string[], forceContent?: ZoneContent) => {
      if (onGroupZones) {
        onGroupZones(zoneIds, forceContent);
      }
    },
    [onGroupZones]
  );


  useEffect(() => {
    if (exposeActions) {
      exposeActions({
        splitZone,
        setZoneContent,
        setDoorContent,
        resetZone,
        toggleLight,
        toggleCableHole,
        toggleDressing,
        applyNoBack,
        groupZones,
        selectedZoneInfo,
      });
    }
  }, [exposeActions, splitZone, setZoneContent, setDoorContent, resetZone, toggleLight, toggleCableHole, toggleDressing, applyNoBack, groupZones, selectedZoneInfo]);

  return (
    <div className="space-y-3">
      {/* Canvas avec titre intégré */}
      {!hideCanvas && (
        <ZoneCanvas
          zone={rootZone}
          selectedZoneIds={selectedZoneIds}
          onSelect={onSelectZone || (() => {})}
          onRatioChange={handleRatioChange}
          width={width}
          height={height}
          showNumbers={showNumbers}
          maxCanvasHeight={canvasMaxHeight}
          deletedPanelIds={deletedPanelIds}
          hasSocle={hasSocle}
          plinthHeightMm={plinthHeightMm}
          hasWorktop={hasWorktop}
          roundedLeft={roundedLeft}
          roundedLeftWidthMm={roundedLeftWidthMm}
          roundedRight={roundedRight}
          roundedRightWidthMm={roundedRightWidthMm}
          depth={depth}
          editing={planEditing}
        />
      )}

      {/* Dimensions de la zone sélectionnée - simplifié */}
      {!hideControls && !hideDimensions && selectedZone && selectedZoneIds.length === 1 && (
        <SelectedZoneDimensions
          widthMm={selectedZoneWidthMm}
          heightMm={selectedZoneHeightMm}
          canAdjustWidth={!!(parentZone && parentZone.type === 'vertical' && parentZone.children && parentZone.children.length >= 2)}
          canAdjustHeight={!!(parentZone && parentZone.type === 'horizontal' && parentZone.children && parentZone.children.length >= 2)}
          onSetWidth={parentZone && parentZone.type === 'vertical' ? (newWidthMm) => {
            const siblings = parentZone.children || [];
            const myIndex = siblings.findIndex(c => c.id === selectedZone.id);
            if (myIndex === -1 || siblings.length < 2) return;

            const parentWidthMm = calculateZoneWidth(parentZone.id);
            const neighborIndex = myIndex < siblings.length - 1 ? myIndex + 1 : myIndex - 1;

            // Calculer les tailles actuelles en mm de tous les enfants
            const currentRatios = siblings.length === 2 && parentZone.splitRatio !== undefined
              ? [parentZone.splitRatio, 100 - parentZone.splitRatio]
              : parentZone.splitRatios || siblings.map(() => 100 / siblings.length);

            const currentSizesMm = currentRatios.map(r => (r / 100) * parentWidthMm);

            // Limiter la nouvelle largeur
            const minSize = MIN_COMPARTMENT_WIDTH_MM;
            const maxSize = currentSizesMm[myIndex] + currentSizesMm[neighborIndex] - minSize;
            const clampedNewWidth = Math.max(minSize, Math.min(maxSize, newWidthMm));

            // Calculer le delta et ajuster le voisin
            const delta = clampedNewWidth - currentSizesMm[myIndex];
            currentSizesMm[myIndex] = clampedNewWidth;
            currentSizesMm[neighborIndex] = currentSizesMm[neighborIndex] - delta;

            // Convertir en ratios avec haute précision
            const newRatios = currentSizesMm.map(size => (size / parentWidthMm) * 100);
            setSplitRatios(parentZone.id, newRatios);
          } : undefined}
          onSetHeight={parentZone && parentZone.type === 'horizontal' ? (newHeightMm) => {
            const siblings = parentZone.children || [];
            const myIndex = siblings.findIndex(c => c.id === selectedZone.id);
            if (myIndex === -1 || siblings.length < 2) return;

            const parentHeightMm = calculateZoneHeight(parentZone.id);
            const neighborIndex = myIndex < siblings.length - 1 ? myIndex + 1 : myIndex - 1;

            // Calculer les tailles actuelles en mm de tous les enfants
            const currentRatios = siblings.length === 2 && parentZone.splitRatio !== undefined
              ? [parentZone.splitRatio, 100 - parentZone.splitRatio]
              : parentZone.splitRatios || siblings.map(() => 100 / siblings.length);

            const currentSizesMm = currentRatios.map(r => (r / 100) * parentHeightMm);

            // Limiter la nouvelle hauteur
            const minSize = MIN_COMPARTMENT_HEIGHT_MM;
            const maxSize = currentSizesMm[myIndex] + currentSizesMm[neighborIndex] - minSize;
            const clampedNewHeight = Math.max(minSize, Math.min(maxSize, newHeightMm));

            // Calculer le delta et ajuster le voisin
            const delta = clampedNewHeight - currentSizesMm[myIndex];
            currentSizesMm[myIndex] = clampedNewHeight;
            currentSizesMm[neighborIndex] = currentSizesMm[neighborIndex] - delta;

            // Convertir en ratios avec haute précision
            const newRatios = currentSizesMm.map(size => (size / parentHeightMm) * 100);
            setSplitRatios(parentZone.id, newRatios);
          } : undefined}
        />
      )}

      {/* Dimensions du groupe quand plusieurs zones avec même parent sont sélectionnées */}
      {!hideControls && !hideDimensions && multiSelectInfo && multiSelectInfo.allChildrenSelected && (() => {
        const commonParent = multiSelectInfo.commonParent;
        const grandParent = findZoneWithParent(rootZone, commonParent.id)?.parent;

        // Le groupe peut ajuster sa hauteur si le grand-parent est horizontal (étagères)
        const canAdjustGroupHeight = !!(grandParent && grandParent.type === 'horizontal' && grandParent.children && grandParent.children.length >= 2);
        // Le groupe peut ajuster sa largeur si le grand-parent est vertical
        const canAdjustGroupWidth = !!(grandParent && grandParent.type === 'vertical' && grandParent.children && grandParent.children.length >= 2);

        const groupWidthMm = Math.round(calculateZoneWidth(commonParent.id));
        const groupHeightMm = Math.round(calculateZoneHeight(commonParent.id));

        return (
          <SelectedZoneDimensions
            widthMm={groupWidthMm}
            heightMm={groupHeightMm}
            canAdjustWidth={canAdjustGroupWidth}
            canAdjustHeight={canAdjustGroupHeight}
            onSetWidth={canAdjustGroupWidth && grandParent ? (newWidthMm) => {
              const siblings = grandParent.children || [];
              const myIndex = siblings.findIndex(c => c.id === commonParent.id);
              if (myIndex === -1 || siblings.length < 2) return;

              const grandParentWidthMm = calculateZoneWidth(grandParent.id);
              const neighborIndex = myIndex < siblings.length - 1 ? myIndex + 1 : myIndex - 1;

              const currentRatios = siblings.length === 2 && grandParent.splitRatio !== undefined
                ? [grandParent.splitRatio, 100 - grandParent.splitRatio]
                : grandParent.splitRatios || siblings.map(() => 100 / siblings.length);

              const currentSizesMm = currentRatios.map(r => (r / 100) * grandParentWidthMm);

              const minSize = MIN_COMPARTMENT_WIDTH_MM;
              const maxSize = currentSizesMm[myIndex] + currentSizesMm[neighborIndex] - minSize;
              const clampedNewWidth = Math.max(minSize, Math.min(maxSize, newWidthMm));

              const delta = clampedNewWidth - currentSizesMm[myIndex];
              currentSizesMm[myIndex] = clampedNewWidth;
              currentSizesMm[neighborIndex] = currentSizesMm[neighborIndex] - delta;

              const newRatios = currentSizesMm.map(size => (size / grandParentWidthMm) * 100);
              setSplitRatios(grandParent.id, newRatios);
            } : undefined}
            onSetHeight={canAdjustGroupHeight && grandParent ? (newHeightMm) => {
              const siblings = grandParent.children || [];
              const myIndex = siblings.findIndex(c => c.id === commonParent.id);
              if (myIndex === -1 || siblings.length < 2) return;

              const grandParentHeightMm = calculateZoneHeight(grandParent.id);
              const neighborIndex = myIndex < siblings.length - 1 ? myIndex + 1 : myIndex - 1;

              const currentRatios = siblings.length === 2 && grandParent.splitRatio !== undefined
                ? [grandParent.splitRatio, 100 - grandParent.splitRatio]
                : grandParent.splitRatios || siblings.map(() => 100 / siblings.length);

              const currentSizesMm = currentRatios.map(r => (r / 100) * grandParentHeightMm);

              const minSize = MIN_COMPARTMENT_HEIGHT_MM;
              const maxSize = currentSizesMm[myIndex] + currentSizesMm[neighborIndex] - minSize;
              const clampedNewHeight = Math.max(minSize, Math.min(maxSize, newHeightMm));

              const delta = clampedNewHeight - currentSizesMm[myIndex];
              currentSizesMm[myIndex] = clampedNewHeight;
              currentSizesMm[neighborIndex] = currentSizesMm[neighborIndex] - delta;

              const newRatios = currentSizesMm.map(size => (size / grandParentHeightMm) * 100);
              setSplitRatios(grandParent.id, newRatios);
            } : undefined}
          />
        );
      })()}

      {/* Contenu personnalisé après le canvas (ex: dimensions) */}
      {renderAfterCanvas}

      {/* Contrôles dans une card - masqués en mode hideControls ou si aucune zone sélectionnée */}
      {!hideControls && selectedZoneIds.length > 0 && (
        <div className="border border-black/10 bg-am-mist/15 p-3" style={{ borderRadius: '2px' }}>
          <ZoneControls
            selectedZone={selectedZone}
            selectedZoneIds={selectedZoneIds}
            parentZone={parentZone}
            onSplitZone={splitZone}
            onSetDivisionCount={setZoneDivisionCount}
            onSetContent={setZoneContent}
            onSetDoorContent={onSetDoorContent || setDoorContent}
            onResetZone={resetZone}
            onDeleteSection={parentZone ? deleteSection : undefined}
            onSetSplitRatio={setSplitRatio}
            onSetSplitRatios={setSplitRatios}
            onToggleLight={onToggleLight || toggleLight}
            onToggleCableHole={onToggleCableHole || toggleCableHole}
            adjacentShelves={adjacentShelves}
            onToggleMovableShelf={toggleMovableShelfOf}
            onToggleKeepDividers={toggleKeepDividers}
            onToggleDressing={onToggleDressing || toggleDressing}
            onApplyNoBack={onApplyNoBack || applyNoBack}
            onGroupZones={groupZones}
            onSetNicheOffset={setNicheOffset}
            onSetLightColor={setLightColor}
            onSetDrawerModel={setDrawerModel}
            zoneHeightMm={selectedInteriorMm ? Math.round(selectedInteriorMm.height) : selectedZoneHeightMm}
            zoneWidthMm={selectedInteriorMm ? Math.round(selectedInteriorMm.width) : selectedZoneWidthMm}
            depthMm={depth}
            mountingStyle={mountingStyle}
            selectionWidthMm={multiSelectionWidthMm}
            onSelectParent={parentZone ? () => onSelectedZoneIdsChange([parentZone.id]) : undefined}
            sections={controlSections}
          />
        </div>
      )}
    </div>
  );
}

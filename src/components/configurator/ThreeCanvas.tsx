import React, { Suspense, useMemo, useRef, useState, useEffect, useImperativeHandle, forwardRef, useCallback } from 'react';
import { Canvas, useThree, RootState, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls, ContactShadows, Float, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { SceneEnvironment } from '@/components/three/SceneEnvironment';

import { Zone, PanelId, panelIdToString } from './ZoneEditor/types';
import { ComponentColors } from './MaterialSelector';
import type { ThreeCanvasHandle } from './types';
import { getSafeColor, getHingeYPositions } from './scene/utils';
import { TexturedMaterial } from './scene/TexturedMaterial';
import { PanelGeometry } from './scene/panelGeometry';
import { PanelSegmentHitbox, StructuralPanel, DoorHinge } from './scene/StructuralElements';
import { AnimatedDoor, AnimatedMirrorDoor, AnimatedPushDoor, DOOR_BACK_Z, DOOR_FACE_Z } from './scene/AnimatedDoors';
import { topFacadeExtraHeightM, topRowFacadeFrontM, worktopOverhangM, type WorktopJoint } from '@/lib/configurator/worktop';
import { SlidingDoor } from './scene/SlidingDoors';
import { SLIDING_DOOR } from '@/lib/configurator/slidingDoor';
import { AnimatedPushDrawer, AnimatedDrawer, DRAWER_FACE_Z } from './scene/AnimatedDrawers';
import { BackPanelWithOpenings } from './scene/BackPanel';
import { NicheLining } from './scene/Niche';
import { JapaneseMinimalist, ScandinavianLandscape, BauhausGeometric, WallClock } from './scene/wall-art';
import { Room, type RoomScene } from './scene/Room';
import { RoomLightsContext } from './scene/roomLights';
import { Books, Plant, Vase, Lamp, CompartmentLight, CableHole, ShelfDecoration } from './scene/Decor';
import { ScreenshotCapture } from './scene/ScreenshotCapture';
import { ZoneHighlights } from './scene/ZoneHighlights';
import { ZoneHoverTag } from './scene/ZoneHoverTag';
import { SelectionDimensions } from './scene/SelectionDimensions';
import { SelectionButtons } from './scene/SelectionButtons';
import { ShelfPinHoles } from './scene/ShelfPinHoles';
import { CameraRig, type CameraApi } from './scene/CameraRig';
import { CameraToolbar } from './scene/CameraToolbar';
import { createDoubleClickDetector, isRealClick } from './scene/pointer';
import { DividerHandles, type DividerChange } from './scene/DividerHandles';
import { getFurnitureBox, getFurnitureLayout, getZoneBox, unionBoxes, type Box, type Vec3 } from '@/lib/configurator/zoneBounds';
import { plinthHeightMm } from '@/lib/configurator/plinth';
import { parseLedColor } from '@/lib/configurator/zoneLight';
import { getZoneFacade, horizontalGapAt, isDrawerContent, totalHorizontalGap } from '@/lib/configurator/zoneStats';
import { nicheDefaultColor } from '@/lib/configurator/niche';
import { applySplitRatios } from '@/lib/configurator/zoneResize';
import { topPanelJoints } from '@/lib/configurator/constraints';
import { cableHoleCenter } from '@/lib/configurator/cableHole';
import { isMovableDivider } from '@/lib/configurator/movableShelves';
import { RoundedCorner } from './scene/RoundedCorner';
import { roundedFootPositions, roundedPlinthProfile, worktopOutline, type RoundedSide } from './scene/roundedBase';
import { WorktopPanel } from './scene/WorktopPanel';
import {
    DEFAULT_HANDLE_DEFAULTS,
    defaultHandleModel,
    resolveZoneHandle,
    type HandleDefaults,
    type HandleModel,
    type ResolvedHandle,
} from '@/lib/configurator/handles';
import { resolveZoneDrawerModel, resolveDrawerDepthMm } from '@/lib/configurator/drawerModels';
import {
    BACK_PANEL_GROOVE_M,
    BACK_PANEL_RENDER_THICKNESS_M,
    DRAWER_FACADE_FRONT_OFFSET_M,
    ENCASTRE_MOUNTING_OFFSET_M,
    drawerBoxBottomM,
    drawerBoxUsableDepthM,
    drawerFacadeHeightM,
} from '@/lib/configurator/drawerFacade';

export type { ThreeCanvasHandle };

// Référence stable : sans modèles fournis, la scène n'est pas recalculée à chaque rendu
const NO_HANDLE_MODELS: HandleModel[] = [];

// Derrière une porte coulissante, l'avant du meuble est pris par ses vantaux et son rail : ce qui est dedans recule
const SLIDING_DOOR_RECESS = SLIDING_DOOR.depthMm / 1000;
const slidingRecessOf = (door: string | null | undefined) => (door === 'sliding_door' ? SLIDING_DOOR_RECESS : 0);

// Face avant d'une façade de tiroir en applique, devant le caisson : la façade (épaisse de 0,02) est centrée 0,009 devant
// lui, 4 mm derrière celle d'une porte (DOOR_FACE_Z)
const DRAWER_FRONT_M = DRAWER_FACADE_FRONT_OFFSET_M + DRAWER_FACE_Z;

// Façades d'une feuille dessinées comme une porte
const LEAF_DOORS = ['door', 'door_right', 'door_double', 'sliding_door', 'push_door', 'push_door_right', 'mirror_door', 'mirror_door_right'];
const isLeafDoor = (content: string | undefined) => !!content && LEAF_DOORS.includes(content);

interface ThreeViewerProps {
    width: number;
    height: number;
    depth: number;
    color: string;
    imageUrl?: string | null;
    hasSocle: boolean;
    socle?: string;
    // Hauteur (mm) du caisson bois, 80 à 150 (voir lib/configurator/plinth.ts) ; absente : 100 mm, comme les pieds métal
    socleHeightMm?: number;
    // Plateau de meuble (plan de travail) posé sur le caisson, compris dans la hauteur totale (voir char=="W" côté back)
    hasWorktop?: boolean;
    // Jonction du plateau avec les portes, en applique seulement (voir lib/configurator/worktop.ts)
    worktopJoint?: WorktopJoint;
    rootZone: Zone | null;
    selectedZoneIds?: string[];
    // false : la zone sélectionnée n'est soulignée que par un contour, sans voile orangé (choix des couleurs)
    selectionTint?: boolean;
    // Compartiments voisins de la sélection que l'on peut lui ajouter via leur bouton « + » (étape Portes)
    neighborZoneIds?: string[];
    onAddNeighbor?: (id: string) => void;
    // Compartiments de la sélection que l'on peut en retirer via leur bouton « − » (étape Portes)
    removableZoneIds?: string[];
    onRemoveFromSelection?: (id: string) => void;
    onSelectZone?: (id: string | null) => void;
    selectedPanelIds?: Set<string>;
    onSelectPanel?: (panelId: string | null) => void;
    deletedPanelIds?: Set<string>;
    isBuffet?: boolean;
    doorsOpen?: boolean;
    showDecorations?: boolean;
    // true : les tiroirs et les portes ne sont pas dessinés, on voit mieux les planches derrière
    hideFacades?: boolean;
    // Pièce autour du meuble (neutre par défaut)
    roomScene?: RoomScene;
    // Salon, Chambre : lampes allumées, ambiance du soir
    roomLightsOn?: boolean;
    onToggleDoors?: () => void;
    componentColors?: ComponentColors;
    doorType?: 'none' | 'single' | 'double';
    doorSide?: 'left' | 'right';
    useMultiColor?: boolean;
    mountingStyle?: 'applique' | 'encastre';
    // Bords avant arrondis, pleine hauteur (voir char=="Z" côté back) : réduit la largeur utile du
    // meuble du côté concerné pour laisser la place au caisson arrondi, indépendamment l'un de
    // l'autre. *Width (mm) = de combien il dépasse la planche latérale ("largeur"). *Depth (mm) =
    // profondeur, côté arrière, de la partie courbe ("profondeur de l'arrondi").
    roundedLeft?: boolean;
    roundedLeftWidth?: number;
    roundedLeftDepth?: number;
    roundedRight?: boolean;
    roundedRightWidth?: number;
    roundedRightDepth?: number;
    onCaptureReady?: (captureFunction: () => string | null) => void;
    // Fourni : les cloisons et étagères portent une poignée qu'on fait glisser, comme dans le plan 2D
    onResizeDivider?: (zoneId: string, ratios: number[]) => void;
    // Fourni : la partie sélectionnée affiche ses cotes intérieures, qu'on peut saisir (mêmes règles que le plan 2D)
    onResizeZoneInterior?: (zoneId: string, axis: 'width' | 'height', interiorMm: number) => void;
    // Modèles de poignées de l'admin et choix pour tout le meuble (config_data.handles) ; sans eux, barres par défaut
    handleModels?: HandleModel[];
    handleDefaults?: HandleDefaults;
    // Vue cachée (plan 2D affiché) : la scène n'est plus dessinée
    paused?: boolean;
}

interface DividerEvents {
    onPreview: (change: DividerChange | null) => void;
    onCommit: (change: DividerChange) => void;
}

// Exporté pour la réalité augmentée : components/ar/FurnitureSnapshot.tsx le rend hors écran, portes fermées
export function Furniture({
                       width, height, depth, color, imageUrl, hasSocle, socle, socleHeightMm, hasWorktop = false, worktopJoint = 'overhang', rootZone, isBuffet,
                       doorsOpen, showDecorations, hideFacades = false, onToggleDoors, componentColors,
                       doorType = 'none',
                       doorSide = 'left',
                       useMultiColor = false,
                       mountingStyle = 'applique',
                       roundedLeft = false,
                       roundedLeftWidth = 60,
                       roundedLeftDepth = 60,
                       roundedRight = false,
                       roundedRightWidth = 60,
                       roundedRightDepth = 60,
                       selectedZoneIds = [],
                       selectionTint = true,
                       neighborZoneIds = [],
                       onAddNeighbor,
                       removableZoneIds = [],
                       onRemoveFromSelection,
                       onSelectZone,
                       selectedPanelIds = new Set(),
                       onSelectPanel,
                       deletedPanelIds = new Set(),
                       handleModels = NO_HANDLE_MODELS,
                       handleDefaults,
                       onResizeZoneInterior,
                       dividerEvents
                   }: ThreeViewerProps & { dividerEvents?: DividerEvents }) {
    const [openCompartments, setOpenCompartments] = useState<Record<string, boolean>>({});

    useEffect(() => {
        if (rootZone) {
            const newOpenStates: Record<string, boolean> = {};
            const applyOpenState = (zone: Zone) => {
                const hasLeafFacade = zone.type === 'leaf' && (zone.content === 'drawer' || zone.content === 'push_drawer' || isLeafDoor(zone.content));
                const hasGroupDoor = !!zone.doorContent && zone.doorContent !== 'empty';
                if (hasLeafFacade || hasGroupDoor) {
                    newOpenStates[zone.id] = doorsOpen || false;
                }
                if (zone.children) {
                    zone.children.forEach(applyOpenState);
                }
            };
            applyOpenState(rootZone);
            setOpenCompartments(newOpenStates);
        }
    }, [doorsOpen, rootZone]);

    const toggleCompartment = useCallback((id: string) => {
        setOpenCompartments(prev => ({
            ...prev,
            [id]: !prev[id]
        }));
    }, []);
    const leftExtensionMm = roundedLeft ? roundedLeftWidth : 0;
    const rightExtensionMm = roundedRight ? roundedRightWidth : 0;
    const plinthMm = plinthHeightMm(socle, socleHeightMm);
    const layout = useMemo(() => getFurnitureLayout(width, height, depth, hasSocle, leftExtensionMm, rightExtensionMm, hasWorktop, plinthMm), [width, height, depth, hasSocle, leftExtensionMm, rightExtensionMm, hasWorktop, plinthMm]);
    const { w, declaredW, offsetX, radiusLeft, radiusRight, h, d, sideHeight, yOffset, worktop, thickness, backPanelThickness, backPanelZ, compartmentGap, mountingOffset, doorOverlap, doorRecess } = useMemo(() => {
        // "w" (utilisée partout ensuite pour poser portes/cloisons/planches latérales) est déjà
        // réduite des bords arrondis par getFurnitureLayout ; "declaredW" reste la taille totale du
        // meuble, pour poser les caissons arrondis à l'extérieur d'elle — même logique que le
        // retrait g/d côté Python (char=="Z"). Si un seul côté est arrondi, l'intérieur n'est plus
        // centré dans l'enveloppe déclarée : "offsetX" recentre tout le reste du meuble (posé de
        // façon symétrique autour de x=0 par le code existant) pour que le côté NON arrondi reste
        // flush avec son bord déclaré, et que seul le côté arrondi recule de sa largeur voulue.
        const { width: w, declaredWidth: declaredW, depth: d, sideHeight, yOffset, worktop, thickness } = layout;
        const radiusLeft = leftExtensionMm / 1000;
        const radiusRight = rightExtensionMm / 1000;
        const offsetX = (radiusLeft - radiusRight) / 2;
        const h = (height || 730) / 1000;
        // Le fond n'est pas flush contre l'arrière réelle du meuble : il glisse dans une rainure
        // des plaques latérales, en retrait de cette distance (même valeur que RAINURE_FOND_MM
        // dans procedure_real.py). backPanelRenderThickness est l'épaisseur à laquelle le fond
        // est dessiné ici (simplifiée : 4mm, pas la vraie épaisseur de 19mm du panneau extérieur
        // — simplification déjà en place avant ce changement, pas quelque chose à corriger ici).
        const backPanelGroove = BACK_PANEL_GROOVE_M;
        const backPanelRenderThickness = BACK_PANEL_RENDER_THICKNESS_M;
        // Position Z du centre du fond, et épaisseur vue par les étagères/cloisons pour
        // s'arrêter juste devant sa face avant (rainure + épaisseur rendue).
        const backPanelZ = -d / 2 + backPanelGroove + backPanelRenderThickness / 2;
        const backPanelThickness = backPanelGroove + backPanelRenderThickness;
        const compartmentGap = mountingStyle === 'encastre' ? 0 : 0.003;
        // La porte a elle-même un décalage avant fixe de 0.023 (mesh à z=0.014, profondeur 0.018) : il
        // faut le compenser pour que ce retrait soit le retrait réel, pas juste décaler le groupe.
        const mountingOffset = mountingStyle === 'encastre' ? ENCASTRE_MOUNTING_OFFSET_M : 0;
        const doorOverlap = mountingStyle === 'encastre' ? 0 : thickness;
        // En encastré, la porte est dans l'ouverture (4 à 22 mm derrière le bord avant) : les étagères, cloisons et
        // niches qu'elle couvre s'arrêtent 1 mm derrière elle, comme dans procedure_real.py où la porte prend son
        // épaisseur à l'avant de la case. À 0, elles allaient jusqu'au bord avant et traversaient la porte.
        // En applique, la porte est devant le meuble : rien à reculer.
        const doorRecess = mountingStyle === 'encastre' ? -(mountingOffset + DOOR_BACK_Z) + 0.001 : 0;
        return { w, declaredW, offsetX, radiusLeft, radiusRight, h, d, sideHeight, yOffset, worktop, thickness, backPanelThickness, backPanelZ, compartmentGap, mountingOffset, doorOverlap, doorRecess };
    }, [layout, leftExtensionMm, rightExtensionMm, height, mountingStyle]);

    // Une division verticale à la racine est un caisson (double planche : chaque caisson a sa
    // propre paroi, comme en Python) — elle consomme donc 2x l'épaisseur, pas 1x comme une
    // cloison normale à l'intérieur d'un compartiment.
    const isCaissonSplit = (zone: Zone) => zone.id === 'root' && zone.type === 'vertical';
    const separatorThickness = (zone: Zone) => isCaissonSplit(zone) ? thickness * 2 : thickness;

    // ── Pointeur : survol, sélection et ouverture des façades ──────────────────
    // Un seul endroit gère le pointeur pour les compartiments, les portes et les tiroirs : ils se
    // comportent tous pareil, et un glissement pour tourner la caméra n'y est jamais pris pour un clic.
    const [hoveredZoneId, setHoveredZoneId] = useState<string | null>(null);
    const doubleClick = useMemo(() => createDoubleClickDetector(), []);

    useEffect(() => () => {
        document.body.style.cursor = 'default';
    }, []);

    const zoneHandlers = useCallback((zoneId: string, openable: boolean) => ({
        onPointerOver: (e: ThreeEvent<PointerEvent>) => {
            e.stopPropagation();
            setHoveredZoneId(zoneId);
            document.body.style.cursor = 'pointer';
        },
        onPointerOut: () => {
            setHoveredZoneId((current) => (current === zoneId ? null : current));
            document.body.style.cursor = 'default';
        },
        onClick: (e: ThreeEvent<MouseEvent>) => {
            e.stopPropagation();
            if (!isRealClick(e)) return;

            // Consultation : rien à sélectionner, un clic ouvre ou ferme
            if (!onSelectZone) {
                if (openable) toggleCompartment(zoneId);
                return;
            }
            // Édition : un clic sélectionne, un double-clic ouvre ou ferme la porte ou le tiroir
            if (openable && doubleClick.register(zoneId, performance.now())) {
                toggleCompartment(zoneId);
                return;
            }
            onSelectZone(zoneId);
        },
    }), [onSelectZone, toggleCompartment, doubleClick]);

    const DEFAULT_COLOR = '#D8C7A1';

    const baseStructureColor = color || DEFAULT_COLOR;
    const baseStructureImageUrl = imageUrl || null;

    const finalStructureColor = useMemo(() => {
        if (!useMultiColor) return baseStructureColor;
        const hex = componentColors?.structure?.hex;
        return (hex && hex !== '') ? hex : baseStructureColor;
    }, [useMultiColor, componentColors?.structure?.hex, baseStructureColor]);
    
    // Une partie qui a sa propre couleur (hex) n'hérite pas de la texture de la structure :
    // son imageUrl nul signifie « aucune image », pas « hériter ».
    const resolvePartImageUrl = (part: { hex: string | null; imageUrl?: string | null } | undefined, inherited: string | null) =>
        part?.hex ? (part.imageUrl ?? null) : (part?.imageUrl ?? inherited);

    const finalStructureImageUrl = useMemo(() => {
        if (!useMultiColor) return baseStructureImageUrl;
        return componentColors?.structure?.imageUrl ?? baseStructureImageUrl;
    }, [useMultiColor, componentColors?.structure?.imageUrl, baseStructureImageUrl]);

    const finalShelfColor = useMemo(() => {
        if (!useMultiColor) return baseStructureColor;
        const hex = componentColors?.shelves?.hex;
        return (hex && hex !== '') ? hex : finalStructureColor;
    }, [useMultiColor, componentColors?.shelves?.hex, baseStructureColor, finalStructureColor]);

    const finalShelfImageUrl = useMemo(() => {
        if (!useMultiColor) return baseStructureImageUrl;
        return resolvePartImageUrl(componentColors?.shelves, finalStructureImageUrl);
    }, [useMultiColor, componentColors?.shelves?.imageUrl, baseStructureImageUrl, finalStructureImageUrl]);

    const finalDoorColor = useMemo(() => {
        if (!useMultiColor) return baseStructureColor;
        const hex = componentColors?.doors?.hex;
        return (hex && hex !== '') ? hex : finalStructureColor;
    }, [useMultiColor, componentColors?.doors?.hex, baseStructureColor, finalStructureColor]);

    const finalDoorImageUrl = useMemo(() => {
        if (!useMultiColor) return baseStructureImageUrl;
        return resolvePartImageUrl(componentColors?.doors, finalStructureImageUrl);
    }, [useMultiColor, componentColors?.doors, baseStructureImageUrl, finalStructureImageUrl]);

    const finalBackColor = useMemo(() => {
        if (!useMultiColor) return baseStructureColor;
        const hex = componentColors?.back?.hex;
        return (hex && hex !== '') ? hex : finalStructureColor;
    }, [useMultiColor, componentColors?.back?.hex, baseStructureColor, finalStructureColor]);

    const finalBackImageUrl = useMemo(() => {
        if (!useMultiColor) return baseStructureImageUrl;
        return resolvePartImageUrl(componentColors?.back, finalStructureImageUrl);
    }, [useMultiColor, componentColors?.back, baseStructureImageUrl, finalStructureImageUrl]);

    const finalDrawerColor = useMemo(() => {
        if (!useMultiColor) return baseStructureColor;
        const hex = componentColors?.drawers?.hex;
        return (hex && hex !== '') ? hex : finalStructureColor;
    }, [useMultiColor, componentColors?.drawers?.hex, baseStructureColor, finalStructureColor]);

    const finalDrawerImageUrl = useMemo(() => {
        if (!useMultiColor) return baseStructureImageUrl;
        return resolvePartImageUrl(componentColors?.drawers, finalStructureImageUrl);
    }, [useMultiColor, componentColors?.drawers, baseStructureImageUrl, finalStructureImageUrl]);

    const finalBaseColor = useMemo(() => {
        if (!useMultiColor) return baseStructureColor;
        const hex = componentColors?.base?.hex;
        return (hex && hex !== '') ? hex : finalStructureColor;
    }, [useMultiColor, componentColors?.base?.hex, baseStructureColor, finalStructureColor]);

    const finalBaseImageUrl = useMemo(() => {
        if (!useMultiColor) return baseStructureImageUrl;
        return resolvePartImageUrl(componentColors?.base, finalStructureImageUrl);
    }, [useMultiColor, componentColors?.base, baseStructureImageUrl, finalStructureImageUrl]);

    // Plateau : sa propre couleur même quand tout le meuble est d'une seule couleur (choix du client ou couleur de base
    // de l'admin, résolus par le configurateur), sinon celle de la structure
    const finalWorktopColor = componentColors?.worktop?.hex || finalStructureColor;
    // En applique, le plateau peut avancer jusqu'à la face avant des façades du haut, qu'il recouvre (voir worktopOverhangM)
    const worktopOverhang = worktopOverhangM(mountingStyle, worktopJoint, topRowFacadeFrontM(rootZone, DOOR_FACE_Z, DRAWER_FRONT_M));
    const finalWorktopImageUrl = resolvePartImageUrl(componentColors?.worktop, finalStructureImageUrl);
    // Contour du plateau : toute la largeur du meuble, angles avant arrondis comme les joues qu'il recouvre
    const worktopShape = useMemo(
        () =>
            worktopOutline({
                declaredWidth: declaredW,
                furnitureDepth: d,
                overhangM: worktopOverhang,
                left: roundedLeft ? { width: radiusLeft, depth: roundedLeftDepth / 1000 } : null,
                right: roundedRight ? { width: radiusRight, depth: roundedRightDepth / 1000 } : null,
            }),
        [declaredW, d, worktopOverhang, roundedLeft, radiusLeft, roundedLeftDepth, roundedRight, radiusRight, roundedRightDepth]
    );

    const separatorColor = finalStructureColor;
    const separatorImageUrl = finalStructureImageUrl;

    // Choix de poignée du meuble, recomposé à partir de ses champs : un objet recréé à chaque rendu par la page ne
    // reconstruit pas toute la scène
    const furnitureHandleModelId = handleDefaults?.modelId ?? null;
    const doorHandleOrientation = handleDefaults?.doorOrientation ?? DEFAULT_HANDLE_DEFAULTS.doorOrientation;
    const drawerHandleOrientation = handleDefaults?.drawerOrientation ?? DEFAULT_HANDLE_DEFAULTS.drawerOrientation;
    const furnitureNoHandles = handleDefaults?.noHandles ?? false;
    const furnitureHandles = useMemo<HandleDefaults>(
        () => ({ modelId: furnitureHandleModelId, doorOrientation: doorHandleOrientation, drawerOrientation: drawerHandleOrientation, noHandles: furnitureNoHandles }),
        [furnitureHandleModelId, doorHandleOrientation, drawerHandleOrientation, furnitureNoHandles]
    );
    // Poignée d'une porte ou d'un tiroir : « Système push lâche » (étape Poignées) et le retrait d'une seule
    // façade s'appliquent déjà dans resolveZoneHandle (defaults.noHandles / zone.handleHidden)
    const resolveHandle = useCallback(
        (zone: Zone, kind: 'door' | 'drawer'): ResolvedHandle => resolveZoneHandle(zone, kind, handleModels, furnitureHandles),
        [handleModels, furnitureHandles]
    );
    // Porte globale (ancien format) : pas de zone à elle, elle suit le choix du meuble
    const rootDoorHandle = useMemo<ResolvedHandle>(
        () =>
            furnitureHandles.noHandles
                ? { model: null, legacyType: null, orientation: furnitureHandles.doorOrientation, customized: false, hidden: true }
                : {
                      model: defaultHandleModel(handleModels, furnitureHandles),
                      legacyType: null,
                      orientation: furnitureHandles.doorOrientation,
                      customized: false,
                  },
        [handleModels, furnitureHandles]
    );

    const hasZoneSpecificDoors = useMemo(() => {
        if (!rootZone) return false;

        const checkZone = (zone: Zone): boolean => {
            if (zone.type === 'leaf' && isLeafDoor(zone.content)) {
                return true;
            }
            if (zone.children) {
                return zone.children.some(child => checkZone(child));
            }
            return false;
        };

        return checkZone(rootZone);
    }, [rootZone]);

    const openSpaceInfo = useMemo(() => {
        const openSpaces: { x: number; y: number; width: number; height: number }[] = [];
        if (!rootZone) return openSpaces;

        const collectOpenSpaces = (zone: Zone, x: number, y: number, width: number, height: number) => {
            if (zone.type === 'leaf' && zone.isOpenSpace) {
                openSpaces.push({ x, y, width, height });
                return;
            }

            if (zone.children && zone.children.length > 0) {
                let currentPos = 0;
                zone.children.forEach((child, i) => {
                    let ratio: number;
                    if (zone.splitRatios && zone.splitRatios.length === zone.children!.length) {
                        ratio = zone.splitRatios[i] / 100;
                    } else if (zone.children!.length === 2 && zone.splitRatio !== undefined) {
                        ratio = (i === 0 ? zone.splitRatio : 100 - zone.splitRatio) / 100;
                    } else {
                        ratio = 1 / zone.children!.length;
                    }

                    // Largeur/hauteur dispo une fois l'épaisseur des séparateurs retirée.
                    const numSeparators = zone.children!.length - 1;

                    if (zone.type === 'horizontal') {
                        const availableHeight = height - totalHorizontalGap(zone, thickness);
                        const childHeight = availableHeight * ratio;
                        collectOpenSpaces(child, x, (y + height/2) - currentPos - childHeight/2, width, childHeight);
                        currentPos += childHeight;
                        if (i < zone.children!.length - 1) currentPos += horizontalGapAt(zone, i, thickness);
                    } else {
                        const sepThickness = separatorThickness(zone);
                        const availableWidth = width - numSeparators * sepThickness;
                        const childWidth = availableWidth * ratio;
                        collectOpenSpaces(child, x - width/2 + currentPos + childWidth/2, y, childWidth, height);
                        currentPos += childWidth;
                        if (i < zone.children!.length - 1) currentPos += sepThickness;
                    }
                });
            }
        };

        collectOpenSpaces(rootZone, 0, sideHeight/2 + yOffset, w - (thickness * 2), sideHeight - (thickness * 2));
        return openSpaces;
    }, [rootZone, w, sideHeight, yOffset, thickness]);

    interface PanelSegment {
        id: string;
        x: number;
        y: number;
        width: number;
        height: number;
    }

    interface BackPanelSegment extends PanelSegment {
        colIndex: number;
        rowIndex: number;
    }

    interface SeparatorSegment extends PanelSegment {
        orientation: 'vertical' | 'horizontal';
        segmentIndex: number;
        behindDoor?: boolean;
        isCaisson?: boolean;
        // Recul (m) derrière une porte coulissante : ses vantaux et son rail occupent l'avant
        frontRecess?: number;
        // Étagère horizontale choisie comme tablette mobile : ses plaques latérales portent des trous de perçage
        movableShelf?: boolean;
    }

    // Recul d'une étagère ou d'une cloison : derrière une porte coulissante, ou derrière une porte encastrée
    // (doorRecess, nul en applique)
    const separatorRecess = (segment: SeparatorSegment) =>
        Math.max(segment.frontRecess ?? 0, segment.behindDoor ? doorRecess : 0);

    const panelSegments = useMemo(() => {
        const topSegments: PanelSegment[] = [];
        const bottomSegments: PanelSegment[] = [];
        const leftSegments: PanelSegment[] = [];
        const rightSegments: PanelSegment[] = [];
        const backSegments: BackPanelSegment[] = [];
        const separatorSegments: SeparatorSegment[] = [];

        const innerWidth = w - (thickness * 2);
        const innerHeight = sideHeight - (thickness * 2);

        if (!rootZone) {
            topSegments.push({ id: 'panel-top-0', x: 0, y: yOffset + sideHeight - thickness/2, width: w, height: thickness });
            bottomSegments.push({ id: 'panel-bottom-0', x: 0, y: yOffset + thickness/2, width: w, height: thickness });
            leftSegments.push({ id: 'panel-left-0', x: -w/2 + thickness/2, y: sideHeight/2 + yOffset, width: thickness, height: sideHeight });
            rightSegments.push({ id: 'panel-right-0', x: w/2 - thickness/2, y: sideHeight/2 + yOffset, width: thickness, height: sideHeight });
            backSegments.push({ id: 'panel-back-0-0', x: 0, y: sideHeight/2 + yOffset, width: w - 0.01, height: sideHeight - 0.01, colIndex: 0, rowIndex: 0 });
            return { topSegments, bottomSegments, leftSegments, rightSegments, backSegments, separatorSegments };
        }

        interface GridCell {
            x: number;
            y: number;
            width: number;
            height: number;
            colPath: number[];
            rowPath: number[];
            zone: Zone;
        }

        const collectGridCells = (
            zone: Zone,
            x: number,
            y: number,
            width: number,
            height: number,
            colPath: number[] = [],
            rowPath: number[] = []
        ): GridCell[] => {
            if (zone.type === 'leaf' || !zone.children || zone.children.length === 0) {
                return [{ x, y, width, height, colPath, rowPath, zone }];
            }

            const cells: GridCell[] = [];

            if (zone.type === 'vertical') {
                const sepThickness = separatorThickness(zone);
                const numSeparators = zone.children.length - 1;
                const availableWidth = width - (numSeparators * sepThickness);
                let currentX = x - width / 2;

                zone.children.forEach((child, i) => {
                    let ratio: number;
                    if (zone.splitRatios && zone.splitRatios.length === zone.children!.length) {
                        ratio = zone.splitRatios[i] / 100;
                    } else if (zone.children!.length === 2 && zone.splitRatio !== undefined) {
                        ratio = (i === 0 ? zone.splitRatio : 100 - zone.splitRatio) / 100;
                    } else {
                        ratio = 1 / zone.children!.length;
                    }

                    const colWidth = availableWidth * ratio;
                    const childCells = collectGridCells(
                        child,
                        currentX + colWidth / 2,
                        y,
                        colWidth,
                        height,
                        [...colPath, i],
                        rowPath
                    );
                    cells.push(...childCells);
                    currentX += colWidth;
                    if (i < zone.children!.length - 1) {
                        currentX += sepThickness;
                    }
                });
            } else if (zone.type === 'horizontal') {
                const availableHeight = height - totalHorizontalGap(zone, thickness);
                let currentY = y + height / 2;

                zone.children.forEach((child, i) => {
                    let ratio: number;
                    if (zone.splitRatios && zone.splitRatios.length === zone.children!.length) {
                        ratio = zone.splitRatios[i] / 100;
                    } else if (zone.children!.length === 2 && zone.splitRatio !== undefined) {
                        ratio = (i === 0 ? zone.splitRatio : 100 - zone.splitRatio) / 100;
                    } else {
                        ratio = 1 / zone.children!.length;
                    }

                    const rowHeight = availableHeight * ratio;
                    const childCells = collectGridCells(
                        child,
                        x,
                        currentY - rowHeight / 2,
                        width,
                        rowHeight,
                        colPath,
                        [...rowPath, i]
                    );
                    cells.push(...childCells);
                    currentY -= rowHeight;
                    if (i < zone.children!.length - 1) {
                        currentY -= horizontalGapAt(zone, i, thickness);
                    }
                });
            }

            return cells;
        };

        interface SeparatorInfo {
            x: number;
            y: number;
            width: number;
            height: number;
            orientation: 'vertical' | 'horizontal';
            path: string;
            behindDoor: boolean;
            isCaisson?: boolean;
            frontRecess: number;
            // Tablette mobile (étagère horizontale seulement, voir movableShelfBelow)
            movableShelf?: boolean;
        }

        const collectSeparators = (
            zone: Zone,
            x: number,
            y: number,
            width: number,
            height: number,
            path: string = '',
            hasDoorAbove: boolean = false,
            recessAbove: number = 0
        ): SeparatorInfo[] => {
            const separators: SeparatorInfo[] = [];

            if (!zone.children || zone.children.length === 0) {
                return separators;
            }

            if (zone.children.length === 1) {
                const child = zone.children[0];
                const zoneDoor = zone.doorContent || zone.content;
                const childHasDoor = hasDoorAbove || !!(zoneDoor && typeof zoneDoor === 'string' && zoneDoor.includes('door'));
                const childSeparators = collectSeparators(
                    child,
                    x,
                    y,
                    width,
                    height,
                    `${path}c0-`,
                    childHasDoor,
                    Math.max(recessAbove, slidingRecessOf(zoneDoor))
                );
                separators.push(...childSeparators);
                return separators;
            }

            const zoneDoor = zone.doorContent || zone.content;
            const currentHasDoor = hasDoorAbove || !!(zoneDoor && typeof zoneDoor === 'string' && zoneDoor.includes('door'));
            const currentRecess = Math.max(recessAbove, slidingRecessOf(zoneDoor));

            if (zone.type === 'vertical') {
                const sepThickness = separatorThickness(zone);
                const isCaisson = isCaissonSplit(zone);
                const numSeparators = zone.children.length - 1;
                const availableWidth = width - (numSeparators * sepThickness);
                let currentX = x - width / 2;

                zone.children.forEach((child, i) => {
                    let ratio: number;
                    if (zone.splitRatios && zone.splitRatios.length === zone.children!.length) {
                        ratio = zone.splitRatios[i] / 100;
                    } else if (zone.children!.length === 2 && zone.splitRatio !== undefined) {
                        ratio = (i === 0 ? zone.splitRatio : 100 - zone.splitRatio) / 100;
                    } else {
                        ratio = 1 / zone.children!.length;
                    }

                    const colWidth = availableWidth * ratio;

                    if (i < zone.children!.length - 1) {
                        separators.push({
                            x: currentX + colWidth + sepThickness / 2,
                            y: y,
                            width: sepThickness,
                            height: height,
                            orientation: 'vertical',
                            path: `${path}v${i}`,
                            behindDoor: currentHasDoor,
                            isCaisson,
                            frontRecess: currentRecess
                        });
                    }

                    const childSeparators = collectSeparators(
                        child,
                        currentX + colWidth / 2,
                        y,
                        colWidth,
                        height,
                        `${path}c${i}-`,
                        currentHasDoor,
                        currentRecess
                    );
                    separators.push(...childSeparators);

                    currentX += colWidth;
                    if (i < zone.children!.length - 1) {
                        currentX += sepThickness;
                    }
                });
            } else if (zone.type === 'horizontal') {
                const availableHeight = height - totalHorizontalGap(zone, thickness);
                let currentY = y + height / 2;

                zone.children.forEach((child, i) => {
                    let ratio: number;
                    if (zone.splitRatios && zone.splitRatios.length === zone.children!.length) {
                        ratio = zone.splitRatios[i] / 100;
                    } else if (zone.children!.length === 2 && zone.splitRatio !== undefined) {
                        ratio = (i === 0 ? zone.splitRatio : 100 - zone.splitRatio) / 100;
                    } else {
                        ratio = 1 / zone.children!.length;
                    }

                    const rowHeight = availableHeight * ratio;

                    // Deux tiroirs voisins : pas de planche à dessiner entre eux
                    if (i < zone.children!.length - 1 && horizontalGapAt(zone, i, thickness) > 0) {
                        const sepY = currentY - rowHeight - thickness / 2;
                        separators.push({
                            x: x,
                            y: sepY,
                            width: width,
                            height: thickness,
                            orientation: 'horizontal',
                            path: `${path}h${i}`,
                            behindDoor: currentHasDoor,
                            frontRecess: currentRecess,
                            movableShelf: isMovableDivider(zone, i)
                        });
                    }

                    const childSeparators = collectSeparators(
                        child,
                        x,
                        currentY - rowHeight / 2,
                        width,
                        rowHeight,
                        `${path}r${i}-`,
                        currentHasDoor,
                        currentRecess
                    );
                    separators.push(...childSeparators);

                    currentY -= rowHeight;
                    if (i < zone.children!.length - 1) {
                        currentY -= horizontalGapAt(zone, i, thickness);
                    }
                });
            }

            return separators;
        };

        const allCells = collectGridCells(
            rootZone,
            0,
            sideHeight / 2 + yOffset,
            innerWidth,
            innerHeight
        );

        const allSeparators = collectSeparators(
            rootZone,
            0,
            sideHeight / 2 + yOffset,
            innerWidth,
            innerHeight
        );

        const furnitureBottomInner = yOffset + thickness;
        const furnitureTopInner = yOffset + sideHeight - thickness;

        const minCellY = Math.min(...allCells.map(c => c.y - c.height / 2));
        const maxCellY = Math.max(...allCells.map(c => c.y + c.height / 2));
        const minCellX = Math.min(...allCells.map(c => c.x - c.width / 2));
        const maxCellX = Math.max(...allCells.map(c => c.x + c.width / 2));

        allCells.forEach((cell, i) => {
            if (cell.zone.noBack) return;

            let segX = cell.x;
            let segY = cell.y;
            let segWidth = cell.width;
            let segHeight = cell.height;

            const cellBottom = cell.y - cell.height / 2;
            const cellTop = cell.y + cell.height / 2;
            const cellLeft = cell.x - cell.width / 2;
            const cellRight = cell.x + cell.width / 2;

            const isLeftmost = cellLeft <= minCellX + 0.01;
            const isRightmost = cellRight >= maxCellX - 0.01;
            const isTopmost = cellTop >= maxCellY - 0.01;
            const isBottommost = cellBottom <= minCellY + 0.01;

            const touchesFurnitureBottom = cellBottom <= furnitureBottomInner + 0.05;
            const touchesFurnitureTop = cellTop >= furnitureTopInner - 0.05;

            // En retrait de la vraie arête pour que le surlignage de sélection, un peu plus grand
            // que la plaque, ne dépasse jamais des panneaux latéraux/haut/bas
            const edgeInset = 0.005;

            if (isLeftmost) {
                segWidth += thickness - edgeInset;
                segX -= (thickness - edgeInset) / 2;
            }
            if (isRightmost) {
                segWidth += thickness - edgeInset;
                segX += (thickness - edgeInset) / 2;
            }
            if (isTopmost || touchesFurnitureTop) {
                segHeight += thickness - edgeInset;
                segY += (thickness - edgeInset) / 2;
            }
            if (isBottommost || touchesFurnitureBottom) {
                const gapToBottom = cellBottom - yOffset;
                const extensionBottom = Math.max(thickness, gapToBottom + 0.001) - edgeInset;
                segHeight += extensionBottom;
                segY -= extensionBottom / 2;
            }

            const colIndex = cell.colPath.length > 0 ? cell.colPath[0] : 0;
            const rowIndex = cell.rowPath.length > 0 ? cell.rowPath[0] : 0;

            const pathId = `c${cell.colPath.join('_')}-r${cell.rowPath.join('_')}`;

            backSegments.push({
                id: `panel-back-${pathId}`,
                x: segX,
                y: segY,
                width: segWidth,
                height: segHeight,
                colIndex,
                rowIndex
            });
        });

        // Le dessus est toujours une seule pièce pleine largeur, jamais coupé par une cloison. Avec un plateau, il reste
        // en haut du caisson, sous le plateau.
        {
            topSegments.push({
                id: 'panel-top-0',
                x: 0,
                y: yOffset + sideHeight - thickness / 2,
                width: w,
                height: thickness
            });
        }

        // Le dessous est toujours une seule pièce pleine largeur, jamais coupé par une cloison.
        bottomSegments.push({
            id: 'panel-bottom-0',
            x: 0,
            y: yOffset + thickness / 2,
            width: w,
            height: thickness
        });

        // Les côtés sont toujours une seule pièce pleine hauteur, jamais coupés par une étagère.
        leftSegments.push({
            id: 'panel-left-0',
            x: -w / 2 + thickness / 2,
            y: sideHeight / 2 + yOffset,
            width: thickness,
            height: sideHeight
        });
        rightSegments.push({
            id: 'panel-right-0',
            x: w / 2 - thickness / 2,
            y: sideHeight / 2 + yOffset,
            width: thickness,
            height: sideHeight
        });

        allSeparators.forEach((sep, i) => {

            if (sep.orientation === 'vertical') {
                // Une cloison est toujours une seule pièce pleine hauteur (confinée à sa zone).
                // Un caisson (séparation racine) réserve 2x l'épaisseur : sep.width le reflète déjà.
                separatorSegments.push({
                    id: `separator-v-${sep.path}-0`,
                    x: sep.x,
                    y: sep.y,
                    width: sep.width,
                    height: sep.height,
                    orientation: 'vertical',
                    segmentIndex: 0,
                    behindDoor: sep.behindDoor,
                    isCaisson: sep.isCaisson,
                    frontRecess: sep.frontRecess
                });
            } else {
                // Une étagère est toujours une seule pièce pleine largeur (confinée à sa zone).
                separatorSegments.push({
                    id: `separator-h-${sep.path}-0`,
                    x: sep.x,
                    y: sep.y,
                    width: sep.width,
                    height: sep.height,
                    orientation: 'horizontal',
                    segmentIndex: 0,
                    behindDoor: sep.behindDoor,
                    frontRecess: sep.frontRecess,
                    movableShelf: sep.movableShelf
                });
            }
        });

        if (backSegments.length === 0 && !allCells.every(cell => cell.zone.noBack)) {
            backSegments.push({ id: 'panel-back-c0-r0', x: 0, y: sideHeight/2 + yOffset, width: w, height: sideHeight, colIndex: 0, rowIndex: 0 });
        }

        return { topSegments, bottomSegments, leftSegments, rightSegments, backSegments, separatorSegments };
    }, [rootZone, w, h, sideHeight, yOffset, thickness]);


    const elements = useMemo(() => {
        const items: React.ReactNode[] = [];
        if (!rootZone) return items;


        // isAtTop/Bottom/Left/Right : ce côté touche-t-il le mur extérieur du meuble (sert à
        // agrandir la zone cliquable sur les panneaux, plus bas).
        // topGap/bottomGap/leftGap/rightGap : de combien la porte doit recouvrir ce qu'il y a de
        // CE côté — doorOverlap (épaisseur pleine) contre le mur extérieur (un seul panneau,
        // rien de l'autre côté à ménager), ou la moitié de l'épaisseur du séparateur contre une
        // cloison/caisson interne (les deux portes voisines se partagent la même planche,
        // chacune n'en recouvre que sa moitié pour ne pas se chevaucher).
        // frontRecess : recul (m) de tout ce qui est derrière une porte coulissante d'un groupe parent
        const parseZone = (zone: Zone, x: number, y: number, z: number, width: number, height: number, isAtTop: boolean = true, isAtBottom: boolean = true, hasDoorInFront: boolean = false, isAtLeft: boolean = true, isAtRight: boolean = true, topGap: number = doorOverlap, bottomGap: number = doorOverlap, leftGap: number = doorOverlap, rightGap: number = doorOverlap, frontRecess: number = 0) => {
            const topOverlap = topGap;
            const bottomOverlap = bottomGap;
            const totalDoorOverlap = topOverlap + bottomOverlap;
            const doorYOffset = (topOverlap - bottomOverlap) / 2;
            // Façades (portes et tiroirs) de la rangée du haut qui montent couvrir le côté du plateau (en applique, voir
            // topFacadeExtraHeightM)
            const facadeExtraHeight = isAtTop ? topFacadeExtraHeightM(mountingStyle, worktopJoint, worktop) : 0;
            const leftOverlap = leftGap;
            const rightOverlap = rightGap;
            const doorZoneWidth = width + leftOverlap + rightOverlap;
            const doorXOffset = (rightOverlap - leftOverlap) / 2;
            if (zone.type === 'leaf') {
                if (zone.isOpenSpace) {
                    items.push(
                        <mesh
                            key={`${zone.id}-hitbox`}
                            position={[x, y, 0]}
                            visible={false}
                            {...zoneHandlers(zone.id, false)}
                        >
                            <boxGeometry args={[width + 0.002, height + 0.002, d + 0.002]} />
                        </mesh>
                    );
                    return;
                }

                if (zone.hasLight) {
                    items.push(
                        <CompartmentLight
                            key={`${zone.id}-light`}
                            depth={d}
                            position={[x, y + height/2, 0]}
                            color={parseLedColor(zone.lightColor)}
                        />
                    );
                }

                if (zone.hasCableHole) {
                    items.push(
                        <CableHole
                            key={`${zone.id}-cable`}
                            position={cableHoleCenter({ x, y, height, depth: d, backPanelThickness })}
                        />
                    );
                }

                const hitboxBehindDoor = hasDoorInFront || !!zone.doorContent;
                const hitboxRecess = hitboxBehindDoor ? 0.005 : 0;
                const frontEdge = (d - hitboxRecess + 0.002) / 2 - hitboxRecess / 2;
                const rearEdge = onSelectPanel
                    ? Math.max(-(d - hitboxRecess + 0.002) / 2 - hitboxRecess / 2, backPanelZ + 0.004)
                    : -(d - hitboxRecess + 0.002) / 2 - hitboxRecess / 2;
                const hitboxDepth = frontEdge - rearEdge;
                const hitboxZ = (frontEdge + rearEdge) / 2;
                // Les compartiments du bord englobent aussi les panneaux extérieurs : cliquer sur le côté, le
                // dessus ou le dessous du meuble sélectionne le compartiment voisin au lieu de ne rien faire
                // (quand les planches sont cliquables, leur propre zone de clic, un peu plus grande, passe devant)
                const shell = (atEdge: boolean) => (atEdge ? thickness : 0.001);
                const growLeft = shell(isAtLeft);
                const growRight = shell(isAtRight);
                const growTop = shell(isAtTop);
                const growBottom = shell(isAtBottom);
                items.push(
                    <mesh
                        key={`${zone.id}-hitbox`}
                        position={[x + (growRight - growLeft) / 2, y + (growTop - growBottom) / 2, hitboxZ]}
                        visible={false}
                        {...zoneHandlers(zone.id, !!getZoneFacade(zone))}
                    >
                        <boxGeometry args={[width + growLeft + growRight, height + growTop + growBottom, hitboxDepth]} />
                    </mesh>
                );

                // Recul du contenu de la case : derrière une porte coulissante, la sienne ou celle d'un groupe parent
                const leafRecess = Math.max(frontRecess, slidingRecessOf(zone.doorContent), slidingRecessOf(zone.content));
                // Derrière une porte encastrée (la sienne ou celle d'un groupe parent), le contenu reste derrière elle
                const behindDoor = hasDoorInFront || !!zone.doorContent || isLeafDoor(zone.content);
                const innerRecess = Math.max(leafRecess, behindDoor ? doorRecess : 0);

                if (zone.content === 'shelf') {
                    // Profondeur réduite de l'épaisseur du fond pour s'arrêter juste devant lui.
                    const shelfRecess = innerRecess;
                    const baseDepth = d - shelfRecess;
                    const baseZ = z - shelfRecess / 2;
                    const shelfDepth = baseDepth - backPanelThickness;
                    const shelfZ = baseZ + backPanelThickness / 2;
                    items.push(
                        <mesh key={zone.id} position={[x, y, shelfZ]} castShadow receiveShadow>
                            <PanelGeometry args={[width, thickness, shelfDepth]} />
                            <TexturedMaterial hexColor={finalShelfColor} imageUrl={finalShelfImageUrl} realScale />
                        </mesh>
                    );
                    if (showDecorations) {
                        items.push(
                            <group key={`${zone.id}-shelf-deco`} position={[x, y + thickness/2, shelfZ]}>
                                <ShelfDecoration width={width} height={height} depth={shelfDepth} seed={zone.id} furnitureColor={finalStructureColor} />
                            </group>
                        );
                    }
                } else if (zone.content === 'drawer' && !hideFacades) {
                    const drawerHexColor = zone.zoneColor?.hex || finalDrawerColor;
                    const drawerImageUrl = zone.zoneColor?.imageUrl !== undefined ? zone.zoneColor.imageUrl : finalDrawerImageUrl;
                    const drawerModel = resolveZoneDrawerModel(zone);
                    // La profondeur de glissière du catalogue (la plus grande de la référence posée qui tient, drawerModels.ts)
                    // est celle des parois latérales du caisson, de l'arrière de la façade au fond du meuble : l'épaisseur de
                    // la façade est déjà retranchée de la profondeur utile (voir drawerFacade.ts).
                    const usableDepth = drawerBoxUsableDepthM(d, mountingOffset, leafRecess);
                    const drawerBoxDepth = resolveDrawerDepthMm(drawerModel, usableDepth * 1000) / 1000;
                    const drawerFacade = drawerFacadeHeightM(height, topOverlap, bottomOverlap, facadeExtraHeight);
                    const drawerBoxBottom = drawerBoxBottomM(height, doorYOffset, facadeExtraHeight, drawerFacade, drawerModel.sideHeightMm / 1000);
                    items.push(
                        <group key={zone.id} {...zoneHandlers(zone.id, true)}>
                            <AnimatedDrawer
                            position={[x + doorXOffset, y + doorYOffset + facadeExtraHeight / 2, d / 2 + mountingOffset + DRAWER_FACADE_FRONT_OFFSET_M - leafRecess]}
                            width={doorZoneWidth - compartmentGap}
                            height={drawerFacade}
                            boxWidth={Math.min(width, doorZoneWidth - compartmentGap)}
                            boxCenterX={-doorXOffset}
                            boxBottomY={drawerBoxBottom}
                            boxDepth={drawerBoxDepth}
                            depth={d}
                            sideHeight={drawerModel.sideHeightMm / 1000}
                            topStyle={drawerModel.topStyle}
                            hexColor={drawerHexColor}
                            imageUrl={drawerImageUrl}
                            handle={resolveHandle(zone, 'drawer')}
                            isOpen={openCompartments[zone.id]}
                            />
                        </group>
                    );
                } else if (zone.content === 'push_drawer' && !hideFacades) {
                    const drawerHexColor = zone.zoneColor?.hex || finalDrawerColor;
                    const drawerImageUrl = zone.zoneColor?.imageUrl !== undefined ? zone.zoneColor.imageUrl : finalDrawerImageUrl;
                    const drawerModel = resolveZoneDrawerModel(zone);
                    // Voir le tiroir ci-dessus : profondeur des parois latérales, façade déjà retranchée
                    const usableDepth = drawerBoxUsableDepthM(d, mountingOffset, leafRecess);
                    const drawerBoxDepth = resolveDrawerDepthMm(drawerModel, usableDepth * 1000) / 1000;
                    const drawerFacade = drawerFacadeHeightM(height, topOverlap, bottomOverlap, facadeExtraHeight);
                    const drawerBoxBottom = drawerBoxBottomM(height, doorYOffset, facadeExtraHeight, drawerFacade, drawerModel.sideHeightMm / 1000);
                    items.push(
                        <group key={zone.id} {...zoneHandlers(zone.id, true)}>
                            <AnimatedPushDrawer
                            position={[x + doorXOffset, y + doorYOffset + facadeExtraHeight / 2, d / 2 + mountingOffset + DRAWER_FACADE_FRONT_OFFSET_M - leafRecess]}
                            width={doorZoneWidth - compartmentGap}
                            height={drawerFacade}
                            boxWidth={Math.min(width, doorZoneWidth - compartmentGap)}
                            boxCenterX={-doorXOffset}
                            boxBottomY={drawerBoxBottom}
                            boxDepth={drawerBoxDepth}
                            depth={d}
                            sideHeight={drawerModel.sideHeightMm / 1000}
                            topStyle={drawerModel.topStyle}
                            hexColor={drawerHexColor}
                            imageUrl={drawerImageUrl}
                            isOpen={openCompartments[zone.id]}
                            />
                        </group>
                    );
                } else if (zone.content === 'niche') {
                    // Sans couleur choisie, l'intérieur reprend le fond du meuble en plus sombre
                    const nicheHexColor = zone.zoneColor?.hex || nicheDefaultColor(finalBackColor);
                    const nicheImageUrl = zone.zoneColor?.hex ? zone.zoneColor.imageUrl : null;
                    // Pour l'instant la même épaisseur que les autres plaques du meuble
                    const nicheLiningThickness = thickness;
                    // Position par défaut = affleurante (au nu de la façade). nicheOffset (mm, signé)
                    // décale le bord avant par rapport à cette position par défaut, en laissant le
                    // fond fixe (collé au fond réel du meuble) : négatif = encastrée (creusée),
                    // positif = débordante (dépasse la façade), borné à ±30% de la profondeur du
                    // meuble (voir ZoneControls.tsx, même borne côté slider).
                    const flushNicheDepth = d - backPanelThickness - innerRecess;
                    const maxOffset = d * 0.3;
                    // Derrière une porte coulissante ou encastrée, la niche ne peut pas déborder dans la porte
                    const offset = Math.min(innerRecess > 0 ? 0 : maxOffset, Math.max(-maxOffset, (zone.nicheOffset ?? 0) / 1000));
                    const nicheDepth = Math.max(0.02, flushNicheDepth + offset);
                    const nicheCenterZ = z + backPanelThickness / 2 - innerRecess / 2 + offset / 2;
                    items.push(
                        <NicheLining
                            key={`${zone.id}-niche`}
                            position={[x, y, nicheCenterZ]}
                            width={width}
                            height={height}
                            depth={nicheDepth}
                            hexColor={nicheHexColor}
                            imageUrl={nicheImageUrl}
                            liningThickness={nicheLiningThickness}
                        />
                    );
                }

                if (zone.hasDressing || zone.content === 'dressing') {
                    items.push(
                        <mesh key={`${zone.id}-dressing`} position={[x, y + height / 2 - 0.05, z]} rotation={[0, 0, Math.PI / 2]}>
                            <cylinderGeometry args={[0.01, 0.01, width - 0.02, 16]} />
                            <meshStandardMaterial color="#aaa" metalness={0.9} />
                        </mesh>
                    );
                }

                const doorToRender = zone.doorContent || (zone.type === 'leaf' && isLeafDoor(zone.content) ? zone.content : null);

                if (doorToRender === 'sliding_door' && !hideFacades) {
                    // À l'intérieur de la case, quel que soit le montage des autres façades
                    items.push(
                        <group key={`${zone.id}-door`} {...zoneHandlers(zone.id, true)}>
                            <SlidingDoor
                                position={[x, y, d / 2]}
                                width={width}
                                height={height}
                                hexColor={zone.zoneColor?.hex || finalDoorColor}
                                imageUrl={zone.zoneColor?.imageUrl !== undefined ? zone.zoneColor.imageUrl : finalDoorImageUrl}
                                handle={resolveHandle(zone, 'door')}
                                isOpen={openCompartments[zone.id]}
                            />
                        </group>
                    );
                } else if (doorToRender && !hideFacades) {
                    const isDouble = doorToRender === 'door_double';
                    const isRight = doorToRender === 'door_right';
                    const isPush = doorToRender === 'push_door' || doorToRender === 'push_door_right';
                    const isPushRight = doorToRender === 'push_door_right';
                    const isMirror = doorToRender === 'mirror_door' || doorToRender === 'mirror_door_right';
                    const isMirrorRight = doorToRender === 'mirror_door_right';

                    const doorHexColor = zone.zoneColor?.hex || finalDoorColor;
                    const doorImageUrl = zone.zoneColor?.imageUrl !== undefined ? zone.zoneColor.imageUrl : finalDoorImageUrl;
                    // Poignée de la porte (les deux battants d'une double en portent une chacun)
                    const doorHandle = isPush ? null : resolveHandle(zone, 'door');

                    if (isMirror) {
                        items.push(
                            <group key={`${zone.id}-door`} {...zoneHandlers(zone.id, true)} position={[x + doorXOffset, y + doorYOffset + facadeExtraHeight / 2, d/2 + mountingOffset]}>
                                <AnimatedMirrorDoor
                                    side={isMirrorRight ? "right" : "left"}
                                    position={[isMirrorRight ? (doorZoneWidth/2 - compartmentGap/2) : (-doorZoneWidth/2 + compartmentGap/2), 0, 0]}
                                    width={doorZoneWidth - compartmentGap}
                                    height={height - compartmentGap + totalDoorOverlap + facadeExtraHeight}
                                    handle={doorHandle}
                                    isOpen={openCompartments[zone.id]}
                                />
                            </group>
                        );
                    } else if (isPush) {
                        items.push(
                            <group key={`${zone.id}-door`} {...zoneHandlers(zone.id, true)} position={[x + doorXOffset, y + doorYOffset + facadeExtraHeight / 2, d/2 + mountingOffset]}>
                                <AnimatedPushDoor
                                    side={isPushRight ? "right" : "left"}
                                    position={[isPushRight ? (doorZoneWidth/2 - compartmentGap/2) : (-doorZoneWidth/2 + compartmentGap/2), 0, 0]}
                                    width={doorZoneWidth - compartmentGap}
                                    height={height - compartmentGap + totalDoorOverlap + facadeExtraHeight}
                                    hexColor={doorHexColor}
                                    imageUrl={doorImageUrl}
                                    isOpen={openCompartments[zone.id]}
                                />
                            </group>
                        );
                    } else {
                        items.push(
                            <group key={`${zone.id}-door`} {...zoneHandlers(zone.id, true)} position={[x + doorXOffset, y + doorYOffset + facadeExtraHeight / 2, d/2 + mountingOffset]}>
                                {(isDouble || !isRight) && (
                                    <AnimatedDoor
                                        side="left"
                                        position={[-doorZoneWidth/2 + compartmentGap/2, 0, 0]}
                                        width={isDouble ? (doorZoneWidth - compartmentGap)/2 : doorZoneWidth - compartmentGap}
                                        height={height - compartmentGap + totalDoorOverlap + facadeExtraHeight}
                                        hexColor={doorHexColor}
                                        imageUrl={doorImageUrl}
                                        handle={doorHandle}
                                        isOpen={openCompartments[zone.id]}
                                    />
                                )}
                                {(isDouble || isRight) && (
                                    <AnimatedDoor
                                        side="right"
                                        position={[doorZoneWidth/2 - compartmentGap/2, 0, 0]}
                                        width={isDouble ? (doorZoneWidth - compartmentGap)/2 : doorZoneWidth - compartmentGap}
                                        height={height - compartmentGap + totalDoorOverlap + facadeExtraHeight}
                                        hexColor={doorHexColor}
                                        imageUrl={doorImageUrl}
                                        handle={doorHandle}
                                        isOpen={openCompartments[zone.id]}
                                    />
                                )}
                            </group>
                        );
                    }
                }

                // Pas de décoration posée sur une étagère retirée avec l'outil planches : elle flotterait
                const cellBottom = y - height / 2;
                const restsOnRemovedShelf = panelSegments.separatorSegments.some((segment) =>
                    segment.orientation === 'horizontal' &&
                    deletedPanelIds.has(segment.id) &&
                    Math.abs(segment.y + thickness / 2 - cellBottom) < 0.01 &&
                    Math.abs(segment.x - x) < segment.width / 2
                );
                // Ni dans un tiroir : façades cachées, celui du dessus n'a souvent pas de planche dessous et ses objets flotteraient
                if (showDecorations && !restsOnRemovedShelf && !isDrawerContent(zone.content)) {
                    items.push(
                        // Le bas de la case est déjà le dessus de l'étagère (les cases excluent les planches) :
                        // un décalage d'une demi-épaisseur faisait flotter les objets 9,5 mm au-dessus
                        <group key={`${zone.id}-cell-deco`} position={[x, y - height/2, z - innerRecess / 2]}>
                            <ShelfDecoration width={width} height={height} depth={d - innerRecess} seed={zone.id} furnitureColor={finalStructureColor} />
                        </group>
                    );
                }
            }

            const groupDoor = zone.doorContent || (zone.children && zone.children.length > 0 ? zone.content : null);
            if (zone.children && zone.children.length > 0 && groupDoor === 'sliding_door' && !hideFacades) {
                // Porte coulissante du groupe : dans l'ouverture entre les planches qui l'entourent, rail dans celles-ci
                items.push(
                    <group key={`${zone.id}-group-door`} {...zoneHandlers(zone.id, true)}>
                        <SlidingDoor
                            position={[x, y, d / 2]}
                            width={width}
                            height={height}
                            hexColor={zone.zoneColor?.hex || finalDoorColor}
                            imageUrl={zone.zoneColor?.imageUrl !== undefined ? zone.zoneColor.imageUrl : finalDoorImageUrl}
                            handle={resolveHandle(zone, 'door')}
                            isOpen={openCompartments[zone.id]}
                        />
                    </group>
                );
            } else if (zone.children && zone.children.length > 0 && groupDoor && groupDoor.includes('door') && groupDoor !== 'empty' && !hideFacades) {
                const doorToRender = groupDoor;
                const isDouble = doorToRender === 'door_double';
                const isRight = doorToRender === 'door_right';
                const isPush = doorToRender === 'push_door' || doorToRender === 'push_door_right';
                const isPushRightGroup = doorToRender === 'push_door_right';
                const isMirror = doorToRender === 'mirror_door' || doorToRender === 'mirror_door_right';
                const isMirrorRightGroup = doorToRender === 'mirror_door_right';

                const doorHexColor = zone.zoneColor?.hex || finalDoorColor;
                const doorImageUrl = zone.zoneColor?.imageUrl !== undefined ? zone.zoneColor.imageUrl : finalDoorImageUrl;
                const groupDoorHandle = isPush ? null : resolveHandle(zone, 'door');

                if (isMirror) {
                    items.push(
                        <group key={`${zone.id}-group-door`} {...zoneHandlers(zone.id, true)} position={[x + doorXOffset, y + doorYOffset + facadeExtraHeight / 2, d/2 + mountingOffset]}>
                            <AnimatedMirrorDoor
                                side={isMirrorRightGroup ? "right" : "left"}
                                position={[isMirrorRightGroup ? (doorZoneWidth/2 - compartmentGap/2) : (-doorZoneWidth/2 + compartmentGap/2), 0, 0]}
                                width={doorZoneWidth - compartmentGap}
                                height={height - compartmentGap + totalDoorOverlap + facadeExtraHeight}
                                handle={groupDoorHandle}
                                isOpen={openCompartments[zone.id]}
                            />
                        </group>
                    );
                } else if (isPush) {
                    items.push(
                        <group key={`${zone.id}-group-door`} {...zoneHandlers(zone.id, true)} position={[x + doorXOffset, y + doorYOffset + facadeExtraHeight / 2, d/2 + mountingOffset]}>
                            <AnimatedPushDoor
                                side={isPushRightGroup ? "right" : "left"}
                                position={[isPushRightGroup ? (doorZoneWidth/2 - compartmentGap/2) : (-doorZoneWidth/2 + compartmentGap/2), 0, 0]}
                                width={doorZoneWidth - compartmentGap}
                                height={height - compartmentGap + totalDoorOverlap + facadeExtraHeight}
                                hexColor={doorHexColor}
                                imageUrl={doorImageUrl}
                                isOpen={openCompartments[zone.id]}
                            />
                        </group>
                    );
                } else {
                    items.push(
                        <group key={`${zone.id}-group-door`} {...zoneHandlers(zone.id, true)} position={[x + doorXOffset, y + doorYOffset + facadeExtraHeight / 2, d/2 + mountingOffset]}>
                            {(isDouble || !isRight) && (
                                <AnimatedDoor
                                    side="left"
                                    position={[-doorZoneWidth/2 + compartmentGap/2, 0, 0]}
                                    width={isDouble ? (doorZoneWidth - compartmentGap)/2 : doorZoneWidth - compartmentGap}
                                    height={height - compartmentGap + totalDoorOverlap + facadeExtraHeight}
                                    hexColor={doorHexColor}
                                    imageUrl={doorImageUrl}
                                    handle={groupDoorHandle}
                                    isOpen={openCompartments[zone.id]}
                                />
                            )}
                            {(isDouble || isRight) && (
                                <AnimatedDoor
                                    side="right"
                                    position={[doorZoneWidth/2 - compartmentGap/2, 0, 0]}
                                    width={isDouble ? (doorZoneWidth - compartmentGap)/2 : doorZoneWidth - compartmentGap}
                                    height={height - compartmentGap + totalDoorOverlap + facadeExtraHeight}
                                    hexColor={doorHexColor}
                                    imageUrl={doorImageUrl}
                                    handle={groupDoorHandle}
                                    isOpen={openCompartments[zone.id]}
                                />
                            )}
                        </group>
                    );
                }
            }

            if (zone.children && zone.children.length > 0) {
                const zoneDoorContent = zone.doorContent || zone.content;
                const zoneHasDoor = hasDoorInFront || !!(zoneDoorContent && typeof zoneDoorContent === 'string' && zoneDoorContent.includes('door'));
                const childRecess = Math.max(frontRecess, slidingRecessOf(zoneDoorContent));
                let currentPos = 0;
                zone.children.forEach((child, i) => {
                    let ratio: number;
                    if (zone.splitRatios && zone.splitRatios.length === zone.children!.length) {
                        ratio = zone.splitRatios[i] / 100;
                    } else if (zone.children!.length === 2 && zone.splitRatio !== undefined) {
                        ratio = (i === 0 ? zone.splitRatio : 100 - zone.splitRatio) / 100;
                    } else {
                        ratio = 1 / zone.children!.length;
                    }

                    // Largeur/hauteur dispo une fois l'épaisseur des séparateurs retirée.
                    const numSeparators = zone.children!.length - 1;

                    if (zone.type === 'horizontal') {
                        const availableHeight = height - totalHorizontalGap(zone, thickness);
                        const childHeight = availableHeight * ratio;
                        const gapAbove = i > 0 ? horizontalGapAt(zone, i - 1, thickness) : 0;
                        const gapBelow = i < zone.children!.length - 1 ? horizontalGapAt(zone, i, thickness) : 0;
                        const isFirst = i === 0;
                        const isLast = i === zone.children!.length - 1;
                        const childIsAtTop = isFirst ? isAtTop : false;
                        const childIsAtBottom = isLast ? isAtBottom : false;
                        // Un enfant qui n'est pas au bord touche une cloison interne créée par CETTE
                        // division : elle n'est pas doublée (une coupe horizontale n'est jamais un
                        // caisson), donc chaque porte voisine n'en recouvre que la moitié — sauf en
                        // encastré, où aucune façade ne recouvre une planche, interne ou non.
                        // Deux tiroirs voisins : pas de planche, donc rien à recouvrir entre leurs façades.
                        const childTopGap = isFirst ? topGap : (mountingStyle === 'encastre' ? 0 : gapAbove / 2);
                        const childBottomGap = isLast ? bottomGap : (mountingStyle === 'encastre' ? 0 : gapBelow / 2);
                        parseZone(child, x, (y + height/2) - currentPos - childHeight/2, z, width, childHeight, childIsAtTop, childIsAtBottom, zoneHasDoor, isAtLeft, isAtRight, childTopGap, childBottomGap, leftGap, rightGap, childRecess);
                        currentPos += childHeight;
                        if (i < zone.children!.length - 1) currentPos += gapBelow;
                    } else {
                        const sepThickness = separatorThickness(zone);
                        const availableWidth = width - numSeparators * sepThickness;
                        const childWidth = availableWidth * ratio;
                        const isFirst = i === 0;
                        const isLast = i === zone.children!.length - 1;
                        const childIsAtLeft = isFirst ? isAtLeft : false;
                        const childIsAtRight = isLast ? isAtRight : false;
                        // Idem, mais sepThickness/2 : pour un caisson (séparateur doublé), ça vaut
                        // une épaisseur pleine — chaque caisson recouvre son propre panneau en entier.
                        // En encastré, aucune façade ne recouvre une planche (interne ou non) : pas de
                        // recouvrement du tout, quelle que soit l'épaisseur du séparateur.
                        const childLeftGap = isFirst ? leftGap : (mountingStyle === 'encastre' ? 0 : sepThickness / 2);
                        const childRightGap = isLast ? rightGap : (mountingStyle === 'encastre' ? 0 : sepThickness / 2);
                        parseZone(child, x - width/2 + currentPos + childWidth/2, y, z, childWidth, height, isAtTop, isAtBottom, zoneHasDoor, childIsAtLeft, childIsAtRight, topGap, bottomGap, childLeftGap, childRightGap, childRecess);
                        currentPos += childWidth;
                        if (i < zone.children!.length - 1) currentPos += sepThickness;
                    }
                });
            }
        };

        parseZone(rootZone, 0, sideHeight/2 + yOffset, 0, w - (thickness * 2), sideHeight - (thickness * 2));
        return items;
    }, [
        panelSegments, deletedPanelIds,
        rootZone, w, sideHeight, yOffset, thickness, compartmentGap, mountingOffset, doorOverlap, doorRecess, d, worktop, worktopJoint, mountingStyle,
        finalStructureColor, finalShelfColor, finalDrawerColor, finalDoorColor, finalBackColor, finalBaseColor,
        finalStructureImageUrl, finalShelfImageUrl, finalDrawerImageUrl, finalDoorImageUrl, finalBackImageUrl, finalBaseImageUrl,
        separatorColor, separatorImageUrl,
        openCompartments, showDecorations, hideFacades, zoneHandlers,
        selectedPanelIds, onSelectPanel,
        handleModels, furnitureHandles, resolveHandle
    ]);


    const handlePanelSelect = useCallback((panelId: string | null) => {
        if (panelId && onSelectZone) {
            onSelectZone(null);
        }
        onSelectPanel?.(panelId);
    }, [onSelectPanel, onSelectZone]);

    // Fourni (édition) : un clic sur une planche la choisit et ouvre son menu (« Supprimer la planche »).
    // Sans lui (consultation), un clic sur un panneau tombe sur le compartiment qu'il borde.
    const panelToolActive = !!onSelectPanel;

    // Porte globale (ancien format) : un clic ouvre ou ferme les portes et sélectionne le meuble entier
    const rootDoorHandlers = {
        onPointerOver: (e: ThreeEvent<PointerEvent>) => {
            e.stopPropagation();
            document.body.style.cursor = 'pointer';
        },
        onPointerOut: () => {
            document.body.style.cursor = 'default';
        },
        onClick: (e: ThreeEvent<MouseEvent>) => {
            e.stopPropagation();
            if (!isRealClick(e)) return;
            onToggleDoors?.();
            onSelectZone?.(selectedZoneIds.includes('root') ? null : 'root');
        },
    };

    return (
        <>
        <group position={[offsetX, 0, 0]}>
            {panelSegments.leftSegments.map((segment) => (
                !deletedPanelIds.has(segment.id) && (
                    <StructuralPanel
                        key={`visual-${segment.id}`}
                        position={[segment.x, segment.y, 0]}
                        size={[segment.width, segment.height, d]}
                        hexColor={finalStructureColor}
                        imageUrl={finalStructureImageUrl}
                        castShadow={false}
                    />
                )
            ))}
            {panelToolActive && panelSegments.leftSegments.map((segment) => (
                <PanelSegmentHitbox
                    key={segment.id}
                    panelId={segment.id}
                    position={[segment.x, segment.y, 0]}
                    size={[segment.width, segment.height, d]}
                    isSelected={selectedPanelIds.has(segment.id)}
                    onSelect={handlePanelSelect}
                    isDeleted={deletedPanelIds.has(segment.id)}
                />
            ))}

            {panelSegments.rightSegments.map((segment) => (
                !deletedPanelIds.has(segment.id) && (
                    <StructuralPanel
                        key={`visual-${segment.id}`}
                        position={[segment.x, segment.y, 0]}
                        size={[segment.width, segment.height, d]}
                        hexColor={finalStructureColor}
                        imageUrl={finalStructureImageUrl}
                        castShadow={false}
                    />
                )
            ))}
            {panelToolActive && panelSegments.rightSegments.map((segment) => (
                <PanelSegmentHitbox
                    key={segment.id}
                    panelId={segment.id}
                    position={[segment.x, segment.y, 0]}
                    size={[segment.width, segment.height, d]}
                    isSelected={selectedPanelIds.has(segment.id)}
                    onSelect={handlePanelSelect}
                    isDeleted={deletedPanelIds.has(segment.id)}
                />
            ))}

            {panelSegments.topSegments.map((segment) => (
                !deletedPanelIds.has(segment.id) && (
                    <StructuralPanel
                        key={`visual-${segment.id}`}
                        position={[segment.x, segment.y, 0]}
                        size={[segment.width, segment.height, d]}
                        hexColor={finalStructureColor}
                        imageUrl={finalStructureImageUrl}
                    />
                )
            ))}
            {panelToolActive && panelSegments.topSegments.map((segment) => (
                <PanelSegmentHitbox
                    key={segment.id}
                    panelId={segment.id}
                    position={[segment.x, segment.y, 0]}
                    size={[segment.width, segment.height, d]}
                    isSelected={selectedPanelIds.has(segment.id)}
                    onSelect={handlePanelSelect}
                    isDeleted={deletedPanelIds.has(segment.id)}
                />
            ))}

            {showDecorations && h <= 1.5 && (
                <group position={[0, h, 0]}>
                    {w > 0.6 && (
                        <Lamp position={[w/2 - 0.2, 0, 0]} />
                    )}
                    {w > 0.8 && (
                        <Plant position={[-w/2 + 0.25, 0, 0.05]} seed="top-plant" scale={1.1} />
                    )}
                    {w > 1.2 && (
                        <Books position={[0, 0, -0.05]} count={Math.min(6, Math.floor(w * 3))} seed="top-books" />
                    )}
                    {w > 1.6 && (
                        <Vase position={[w/2 - 0.5, 0, -0.1]} color="#C4B5A3" scale={0.9} seed="top-vase" />
                    )}
                </group>
            )}

            {panelSegments.bottomSegments.map((segment) => {
                const isDeleted = deletedPanelIds.has(segment.id);
                return !isDeleted && (
                    <StructuralPanel
                        key={`visual-${segment.id}`}
                        position={[segment.x, segment.y, 0]}
                        size={[segment.width, segment.height, d]}
                        hexColor={finalStructureColor}
                        imageUrl={finalStructureImageUrl}
                    />
                );
            })}
            {panelToolActive && panelSegments.bottomSegments.map((segment) => (
                <PanelSegmentHitbox
                    key={segment.id}
                    panelId={segment.id}
                    position={[segment.x, segment.y, 0]}
                    size={[segment.width, segment.height, d]}
                    isSelected={selectedPanelIds.has(segment.id)}
                    onSelect={handlePanelSelect}
                    isDeleted={deletedPanelIds.has(segment.id)}
                />
            ))}

            {/* Étagère/cloison : profondeur réduite de l'épaisseur du fond pour s'arrêter juste devant lui.
                Un caisson (segment.isCaisson) est une cloison double : 2 planches distinctes,
                chacune de l'épaisseur normale, plutôt qu'une seule large de segment.width. */}
            {panelSegments.separatorSegments.map((segment) => {
                const recess = separatorRecess(segment);
                const sepBaseDepth = d - recess;
                const sepBaseZ = -recess / 2;
                const sepDepth = sepBaseDepth - backPanelThickness;
                const sepZ = sepBaseZ + backPanelThickness / 2;
                if (deletedPanelIds.has(segment.id)) return null;
                if (segment.isCaisson) {
                    const plankWidth = segment.width / 2;
                    return (
                        <React.Fragment key={`visual-${segment.id}`}>
                            <StructuralPanel
                                position={[segment.x - plankWidth / 2, segment.y, sepZ]}
                                size={[plankWidth, segment.height, sepDepth]}
                                hexColor={separatorColor}
                                imageUrl={separatorImageUrl}
                            />
                            <StructuralPanel
                                position={[segment.x + plankWidth / 2, segment.y, sepZ]}
                                size={[plankWidth, segment.height, sepDepth]}
                                hexColor={separatorColor}
                                imageUrl={separatorImageUrl}
                            />
                        </React.Fragment>
                    );
                }
                return (
                    <React.Fragment key={`visual-${segment.id}`}>
                        <StructuralPanel
                            position={[segment.x, segment.y, sepZ]}
                            size={[segment.width, segment.height, sepDepth]}
                            hexColor={segment.orientation === 'vertical' ? separatorColor : finalShelfColor}
                            imageUrl={segment.orientation === 'vertical' ? separatorImageUrl : finalShelfImageUrl}
                        />
                        {segment.movableShelf && (
                            <ShelfPinHoles
                                x={segment.x}
                                y={segment.y}
                                z={sepZ}
                                width={segment.width}
                                thickness={segment.height}
                                depth={sepDepth}
                            />
                        )}
                    </React.Fragment>
                );
            })}
            {panelSegments.separatorSegments.map((segment) => {
                const hitRecess = separatorRecess(segment);
                const sepHitBaseDepth = d - hitRecess;
                const sepHitBaseZ = -hitRecess / 2;
                const sepHitDepth = sepHitBaseDepth - backPanelThickness;
                const sepHitZ = sepHitBaseZ + backPanelThickness / 2;
                return <PanelSegmentHitbox
                    key={segment.id}
                    panelId={segment.id}
                    position={[segment.x, segment.y, sepHitZ]}
                    size={[segment.width, segment.height, sepHitDepth]}
                    isSelected={selectedPanelIds.has(segment.id)}
                    onSelect={handlePanelSelect}
                    isDeleted={deletedPanelIds.has(segment.id)}
                />;
            })}

            {/* Bande de fond derrière chaque étagère/cloison, couplée à son ID (disparaît si on la supprime).
                Même logique d'extension que les plaques du fond par compartiment (panelSegments.backSegments
                ci-dessus) : même edgeInset, même traitement du bas, pour que les deux s'arrêtent au même bord. */}
            {panelSegments.separatorSegments.map((segment) => {
                if (deletedPanelIds.has(segment.id)) return null;
                let fillX = segment.x;
                let fillY = segment.y;
                let fillWidth = segment.width;
                let fillHeight = segment.height;
                const edgeInset = 0.005;
                if (segment.orientation === 'horizontal') {
                    const touchesLeft = (segment.x - segment.width / 2) <= (-w / 2 + thickness + 0.01);
                    const touchesRight = (segment.x + segment.width / 2) >= (w / 2 - thickness - 0.01);
                    if (touchesLeft) { fillWidth += thickness - edgeInset; fillX -= (thickness - edgeInset) / 2; }
                    if (touchesRight) { fillWidth += thickness - edgeInset; fillX += (thickness - edgeInset) / 2; }
                } else {
                    const furnitureBottomInner = yOffset + thickness;
                    const furnitureTopInner = yOffset + sideHeight - thickness;
                    const touchesBottom = (segment.y - segment.height / 2) <= (furnitureBottomInner + 0.05);
                    const touchesTop = (segment.y + segment.height / 2) >= (furnitureTopInner - 0.05);
                    if (touchesTop) { fillHeight += thickness - edgeInset; fillY += (thickness - edgeInset) / 2; }
                    if (touchesBottom) {
                        const gapToBottom = (segment.y - segment.height / 2) - yOffset;
                        const extensionBottom = Math.max(thickness, gapToBottom + 0.001) - edgeInset;
                        fillHeight += extensionBottom;
                        fillY -= extensionBottom / 2;
                    }
                }
                return (
                    <StructuralPanel
                        key={`back-fill-${segment.id}`}
                        position={[fillX, fillY, backPanelZ]}
                        size={[fillWidth, fillHeight, 0.004]}
                        hexColor={finalBackColor}
                        imageUrl={finalBackImageUrl}
                        castShadow={false}
                        grain="vertical"
                    />
                );
            })}


            {elements}

            <ZoneHighlights
                rootZone={rootZone}
                layout={layout}
                selectedZoneIds={selectedZoneIds}
                neighborZoneIds={neighborZoneIds}
                hoveredZoneId={hoveredZoneId}
                selectionTint={selectionTint}
                structureColor={finalStructureColor}
            />
            <SelectionButtons
                rootZone={rootZone}
                layout={layout}
                neighborZoneIds={neighborZoneIds}
                onAdd={onAddNeighbor}
                removableZoneIds={removableZoneIds}
                onRemove={onRemoveFromSelection}
            />
            {hoveredZoneId && rootZone && (
                <ZoneHoverTag
                    rootZone={rootZone}
                    zoneId={hoveredZoneId}
                    layout={layout}
                    widthMm={layout.width * 1000}
                    heightMm={height}
                    clickToOpen={!onSelectZone}
                />
            )}
            {/* Joint du dessus et du dessous, au-dessus d'une séparation, quand le meuble est plus long qu'une plaque */}
            {rootZone && (topPanelJoints(rootZone, w * 1000) ?? []).map((atMm) => (
                <group key={`joint-${Math.round(atMm)}`}>
                    {[yOffset + sideHeight + 0.0004, yOffset + thickness + 0.0004].map((y) => (
                        <mesh key={y} position={[-w / 2 + atMm / 1000, y, 0]}>
                            <boxGeometry args={[0.0015, 0.0008, d - 0.002]} />
                            <meshBasicMaterial color="#2a2622" transparent opacity={0.55} />
                        </mesh>
                    ))}
                    {[yOffset + sideHeight - thickness / 2, yOffset + thickness / 2].map((y) => (
                        <mesh key={`front-${y}`} position={[-w / 2 + atMm / 1000, y, d / 2 + 0.0004]}>
                            <boxGeometry args={[0.0015, thickness, 0.0008]} />
                            <meshBasicMaterial color="#2a2622" transparent opacity={0.55} />
                        </mesh>
                    ))}
                </group>
            ))}
            {rootZone && selectedZoneIds.length === 1 && (
                <SelectionDimensions
                    rootZone={rootZone}
                    zoneId={selectedZoneIds[0]}
                    layout={layout}
                    onResize={onResizeZoneInterior}
                />
            )}
            {dividerEvents && rootZone && (
                <DividerHandles
                    rootZone={rootZone}
                    layout={layout}
                    widthMm={layout.width * 1000}
                    heightMm={height}
                    doorsOpen={!!doorsOpen}
                    selectedZoneIds={selectedZoneIds}
                    onPreview={dividerEvents.onPreview}
                    onCommit={dividerEvents.onCommit}
                />
            )}

            {rootZone && doorType !== 'none' && !hasZoneSpecificDoors && (
                <group position={[0, sideHeight/2 + yOffset, d/2]} {...rootDoorHandlers}>
                    {(doorType === 'double' || (doorType === 'single' && doorSide === 'left')) && (
                        <AnimatedDoor
                            side="left"
                            position={[-w/2, 0, 0]}
                            width={doorType === 'double' ? w/2 : w}
                            height={sideHeight}
                            hexColor={finalDoorColor}
                            imageUrl={finalDoorImageUrl}
                            handle={rootDoorHandle}
                            isOpen={doorsOpen}
                        />
                    )}
                    {(doorType === 'double' || (doorType === 'single' && doorSide === 'right')) && (
                        <AnimatedDoor
                            side="right"
                            position={[w/2, 0, 0]}
                            width={doorType === 'double' ? w/2 : w}
                            height={sideHeight}
                            hexColor={finalDoorColor}
                            imageUrl={finalDoorImageUrl}
                            handle={rootDoorHandle}
                            isOpen={doorsOpen}
                        />
                    )}
                </group>
            )}

            {doorType !== 'none' && !hasZoneSpecificDoors && (
                <mesh
                    position={[0, sideHeight/2 + yOffset, d/2 + 0.01]}
                    visible={false}
                    {...rootDoorHandlers}
                >
                    <boxGeometry args={[w, sideHeight, 0.02]} />
                </mesh>
            )}

            {hasSocle && (
                <>
                    {socle === 'metal' ? (
                        <group position={[0, 0, 0]}>
                            <mesh position={[-w/2 + 0.05, 0.05, -d/2 + 0.05]} castShadow>
                                <boxGeometry args={[0.03, 0.1, 0.03]} />
                                <meshStandardMaterial color="#1a1a1a" roughness={0.3} metalness={0.8} />
                            </mesh>
                            <mesh position={[w/2 - 0.05, 0.05, -d/2 + 0.05]} castShadow>
                                <boxGeometry args={[0.03, 0.1, 0.03]} />
                                <meshStandardMaterial color="#1a1a1a" roughness={0.3} metalness={0.8} />
                            </mesh>
                            <mesh position={[-w/2 + 0.05, 0.05, d/2 - 0.05]} castShadow>
                                <boxGeometry args={[0.03, 0.1, 0.03]} />
                                <meshStandardMaterial color="#1a1a1a" roughness={0.3} metalness={0.8} />
                            </mesh>
                            <mesh position={[w/2 - 0.05, 0.05, d/2 - 0.05]} castShadow>
                                <boxGeometry args={[0.03, 0.1, 0.03]} />
                                <meshStandardMaterial color="#1a1a1a" roughness={0.3} metalness={0.8} />
                            </mesh>
                        </group>
                    ) : (
                        <group>
                            {panelSegments.bottomSegments.map((segment, index) => {
                                if (deletedPanelIds.has(segment.id)) return null;

                                const isFirst = index === 0;
                                const isLast = index === panelSegments.bottomSegments.length - 1;
                                const separatorGap = thickness;

                                let socleX = segment.x;
                                let socleWidth = segment.width;

                                if (!isLast) {
                                    socleWidth += separatorGap / 2;
                                    socleX += separatorGap / 4;
                                }
                                if (!isFirst) {
                                    socleWidth += separatorGap / 2;
                                    socleX -= separatorGap / 4;
                                }

                                return (
                                    <mesh
                                        key={`socle-${segment.id}`}
                                        position={[socleX, yOffset / 2, 0]}
                                        castShadow
                                        receiveShadow
                                    >
                                        <PanelGeometry args={[socleWidth, yOffset, d - 0.02]} />
                                        <TexturedMaterial hexColor={finalBaseColor} imageUrl={finalBaseImageUrl} realScale />
                                    </mesh>
                                );
                            })}
                        </group>
                    )}
                </>
            )}

            {openSpaceInfo.length === 0 ? (
                <>
                    {panelSegments.backSegments.map((segment) => (
                        !deletedPanelIds.has(segment.id) && (
                            <StructuralPanel
                                key={`visual-${segment.id}`}
                                position={[segment.x, segment.y, backPanelZ]}
                                size={[segment.width, segment.height, 0.004]}
                                hexColor={finalBackColor}
                                imageUrl={finalBackImageUrl}
                                castShadow={false}
                                grain="vertical"
                            />
                        )
                    ))}
                    {/* Pas de zone de clic sur le fond : vu de derrière, un clic traverse la plaque et sélectionne
                        le compartiment (les autres planches gardent la leur). Le fond d'un compartiment se retire
                        avec « Sans fond » dans les réglages du compartiment. */}
                </>
            ) : (
                <BackPanelWithOpenings
                    totalWidth={w - 0.01}
                    totalHeight={sideHeight - 0.01}
                    yOffset={sideHeight/2 + yOffset}
                    zOffset={backPanelZ}
                    openSpaces={openSpaceInfo}
                    hexColor={finalBackColor}
                    imageUrl={finalBackImageUrl}
                />
            )}
        </group>
        {/* Plateau de meuble : une planche de plus, posée sur le caisson et les bords arrondis, d'une seule pièce sur
            toute la largeur, dans sa propre couleur. Hors du groupe du caisson (recentré entre les arrondis) : il est
            centré sur le meuble entier. Jamais retiré par l'outil planches : il s'enlève avec son bouton, à l'étape
            Base & bords. */}
        {worktop > 0 && (
            <WorktopPanel
                outline={worktopShape}
                bottomY={yOffset + sideHeight}
                thickness={worktop}
                hexColor={finalWorktopColor}
                imageUrl={finalWorktopImageUrl}
            />
        )}
        {roundedLeft && (
            <RoundedSideWithBase
                side={{ outerX: -declaredW / 2, innerX: -declaredW / 2 + radiusLeft, furnitureDepth: d, roundDepth: roundedLeftDepth / 1000 }}
                bottomY={yOffset}
                topY={yOffset + sideHeight}
                base={hasSocle ? (socle === 'metal' ? 'metal' : 'wood') : null}
                structure={{ hexColor: finalStructureColor, imageUrl: finalStructureImageUrl }}
                plinth={{ hexColor: finalBaseColor, imageUrl: finalBaseImageUrl }}
            />
        )}
        {roundedRight && (
            <RoundedSideWithBase
                side={{ outerX: declaredW / 2, innerX: declaredW / 2 - radiusRight, furnitureDepth: d, roundDepth: roundedRightDepth / 1000 }}
                bottomY={yOffset}
                topY={yOffset + sideHeight}
                base={hasSocle ? (socle === 'metal' ? 'metal' : 'wood') : null}
                structure={{ hexColor: finalStructureColor, imageUrl: finalStructureImageUrl }}
                plinth={{ hexColor: finalBaseColor, imageUrl: finalBaseImageUrl }}
            />
        )}
        </>
    );
}

// Joue arrondie et ce qui la porte quand le meuble est surélevé : le même socle bois que le caisson, épousant
// l'arrondi, ou deux pieds métal. Sans cela elle flottait à côté du caisson, à la hauteur du socle.
function RoundedSideWithBase({
    side,
    bottomY,
    topY,
    base,
    structure,
    plinth,
}: {
    side: RoundedSide;
    bottomY: number;
    topY: number;
    base: 'wood' | 'metal' | null;
    structure: { hexColor: string; imageUrl?: string | null };
    plinth: { hexColor: string; imageUrl?: string | null };
}) {
    const width = Math.abs(side.innerX - side.outerX);
    const plinthProfile = roundedPlinthProfile(side);
    return (
        <>
            <RoundedCorner
                outerX={side.outerX}
                innerX={side.innerX}
                frontZ={-side.furnitureDepth / 2}
                backZ={side.furnitureDepth / 2}
                bottomY={bottomY}
                topY={topY}
                width={width}
                depth={side.roundDepth}
                hexColor={structure.hexColor}
                imageUrl={structure.imageUrl}
            />
            {base === 'wood' && bottomY > 0 && (
                <RoundedCorner
                    outerX={side.outerX}
                    innerX={side.innerX}
                    frontZ={plinthProfile.wallZ}
                    backZ={plinthProfile.frontZ}
                    bottomY={0}
                    topY={bottomY}
                    width={width}
                    depth={plinthProfile.roundDepth}
                    hexColor={plinth.hexColor}
                    imageUrl={plinth.imageUrl}
                />
            )}
            {base === 'metal' && bottomY > 0 &&
                roundedFootPositions(side).map(([x, z]) => (
                    <mesh key={`${x}-${z}`} position={[x, bottomY / 2, z]} castShadow>
                        <boxGeometry args={[0.03, bottomY, 0.03]} />
                        <meshStandardMaterial color="#1a1a1a" roughness={0.3} metalness={0.8} />
                    </mesh>
                ))}
        </>
    );
}


// Le rappel des gestes n'est montré qu'une fois par visite : pas à chaque retour du plan 2D
let navigationHintSeen = false;

// Rappel des gestes, affiché au début puis masqué dès la première interaction
function NavigationHint() {
    const touch = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;

    return (
        <div
            role="note"
            className="pointer-events-none absolute bottom-14 left-3 z-10 max-w-[calc(100%-1.5rem)] rounded-sm bg-am-navy/80 px-3 py-1.5 text-[11px] leading-snug text-white lg:bottom-16 lg:left-4 lg:max-w-[calc(100%-14rem)]"
        >
            {touch
                ? 'Glisser : tourner · Pincer : zoomer · Double-tap : ouvrir / fermer'
                : 'Glisser : tourner · Molette : zoomer · Clic droit : déplacer · Double-clic : ouvrir / fermer'}
        </div>
    );
}

const ThreeCanvas = forwardRef<ThreeCanvasHandle, ThreeViewerProps>((props, ref) => {
    const { onSelectZone, rootZone, selectedZoneIds, width, height, depth, hasSocle, socle, socleHeightMm, hasWorktop = false, roundedLeft, roundedLeftWidth = 60, roundedRight, roundedRightWidth = 60, onResizeDivider, roomScene = 'neutral', roomLightsOn = false } = props;
    // Interrupteur de la pièce : sans objet dans le studio neutre. Le soir, la lumière du jour baisse pour
    // que les lampes se voient.
    const roomLights = roomScene === 'neutral' ? null : roomLightsOn;
    const evening = roomLights === true;
    const captureRef = useRef<(() => string | null) | null>(null);

    // Glissement d'une cloison ou d'une étagère : la scène suit en direct, la configuration n'est modifiée
    // qu'au relâchement (une seule étape dans l'historique, au lieu d'une par mouvement de souris)
    const [dividerPreview, setDividerPreview] = useState<DividerChange | null>(null);
    const displayedRootZone = useMemo(
        () => (dividerPreview && rootZone ? applySplitRatios(rootZone, dividerPreview.zoneId, dividerPreview.ratios) : rootZone),
        [rootZone, dividerPreview]
    );
    const dividerEvents = useMemo<DividerEvents | undefined>(
        () =>
            onResizeDivider
                ? {
                    onPreview: setDividerPreview,
                    onCommit: ({ zoneId, ratios }) => {
                        onResizeDivider(zoneId, ratios);
                        setDividerPreview(null);
                    },
                }
                : undefined,
        [onResizeDivider]
    );
    const cameraApi = useRef<CameraApi | null>(null);
    const [hintVisible, setHintVisible] = useState(!navigationHintSeen);

    useImperativeHandle(ref, () => ({
        captureScreenshot: () => {
            if (captureRef.current) {
                return captureRef.current();
            }
            return null;
        }
    }), []);

    useEffect(() => {
        const timer = setTimeout(() => setHintVisible(false), 9000);
        return () => {
            clearTimeout(timer);
            navigationHintSeen = true;
        };
    }, []);

    const handleCapture = (fn: () => string | null) => {
        captureRef.current = fn;
    };

    // Ce que la caméra doit cadrer : le meuble entier, ou les zones sélectionnées
    const leftExtensionMm = roundedLeft ? roundedLeftWidth : 0;
    const rightExtensionMm = roundedRight ? roundedRightWidth : 0;
    const plinthMm = plinthHeightMm(socle, socleHeightMm);
    const layout = useMemo(() => getFurnitureLayout(width, height, depth, hasSocle, leftExtensionMm, rightExtensionMm, hasWorktop, plinthMm), [width, height, depth, hasSocle, leftExtensionMm, rightExtensionMm, hasWorktop, plinthMm]);
    const furnitureBox = useMemo(() => getFurnitureBox(layout), [layout]);
    // Quand un seul côté est arrondi, getZoneBox (symétrique autour de x=0 par construction) ne
    // correspond plus à la scène réelle, décalée pour garder le côté non arrondi flush avec son
    // bord déclaré (voir "offsetX" dans Furniture ci-dessus, même formule).
    const selectionOffsetX = useMemo(() => (leftExtensionMm - rightExtensionMm) / 2000, [leftExtensionMm, rightExtensionMm]);
    const selectionBox = useMemo(() => {
        if (!rootZone || !selectedZoneIds?.length) return null;
        const box = unionBoxes(selectedZoneIds.map((id) => getZoneBox(rootZone, id, layout)).filter((box): box is Box => !!box));
        return box ? { ...box, center: [box.center[0] + selectionOffsetX, box.center[1], box.center[2]] as Vec3 } : null;
    }, [rootZone, selectedZoneIds, layout, selectionOffsetX]);

    return (
        <div
            style={{ width: '100%', height: '100%', background: 'var(--am-paper)', position: 'relative' }}
            onPointerDownCapture={() => {
                navigationHintSeen = true;
                setHintVisible(false);
            }}
        >
            <Canvas
                shadows
                dpr={[1, 2]}
                camera={{ position: [4, 2.5, 5], fov: 35, near: 0.05 }}
                // Cachée derrière le plan 2D : plus aucune image calculée, le contexte WebGL et les textures restent
                frameloop={props.paused ? 'never' : 'always'}
                onPointerMissed={() => onSelectZone?.(null)}
                onCreated={({ gl }) => {
                    gl.setClearColor('#FAFAF9');
                    gl.toneMapping = THREE.ACESFilmicToneMapping;
                    gl.toneMappingExposure = 1.1;
                }}
                gl={{ antialias: true, alpha: false, preserveDrawingBuffer: true }}
            >
                <OrbitControls
                    makeDefault
                    enableDamping
                    dampingFactor={0.1}
                    // La molette zoome vers le curseur : on peut viser un petit compartiment
                    zoomToCursor
                    minDistance={0.6}
                    maxDistance={14}
                    maxPolarAngle={Math.PI / 2 - 0.05}
                />
                <CameraRig furnitureBox={furnitureBox} selectionBox={selectionBox} apiRef={cameraApi} />
                <ambientLight intensity={evening ? 0.12 : 0.4} />
                <hemisphereLight intensity={evening ? 0.15 : 0.5} groundColor="#ffffff" color={evening ? "#AFC0DD" : "#ffffff"} />
                <pointLight position={[10, 10, 10]} intensity={evening ? 0.2 : 1.0} />
                <directionalLight
                    position={[-5, 8, 5]}
                    intensity={evening ? 0.25 : 1.0}
                    castShadow
                    shadow-mapSize={[2048, 2048]}
                    shadow-camera-left={-10}
                    shadow-camera-right={10}
                    shadow-camera-top={10}
                    shadow-camera-bottom={-10}
                    shadow-bias={-0.0001}
                />

                <Suspense fallback={null}>
                    <RoomLightsContext.Provider value={roomLights}>
                        {/* Largeur déclarée (bords arrondis compris) : layout.width n'est que l'intérieur, entre
                            les arrondis, et le décor rangé à côté entrait dans les joues arrondies */}
                        <Room
                            scene={roomScene}
                            furnitureWidth={layout.declaredWidth}
                            furnitureDepth={layout.depth}
                            furnitureHeight={layout.sideHeight + layout.yOffset + layout.worktop}
                        />
                        <Furniture
                            {...props}
                            rootZone={displayedRootZone}
                            imageUrl={props.imageUrl}
                            dividerEvents={dividerEvents}
                        />
                        <ContactShadows position={[0, 0, 0]} opacity={0.4} scale={15} blur={2.5} far={1.5} />
                        <SceneEnvironment background={false} environmentIntensity={evening ? 0.3 : 1} />
                    </RoomLightsContext.Provider>
                </Suspense>
            </Canvas>
            <CameraToolbar apiRef={cameraApi} hasSelection={!!selectionBox} />
            {hintVisible && <NavigationHint />}
        </div>
    );
});

ThreeCanvas.displayName = 'ThreeCanvas';

export default ThreeCanvas;


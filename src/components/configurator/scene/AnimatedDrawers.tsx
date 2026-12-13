import { useRef } from 'react';
import * as THREE from 'three';
import { getSafeColor } from './utils';
import { TexturedMaterial } from './TexturedMaterial';
import { PanelGeometry } from './panelGeometry';
import { Handle } from './StructuralElements';
import { useSmoothedPositionZ } from './useSmoothed';
import type { ResolvedHandle } from '@/lib/configurator/handles';
import { DRAWER_MODELS, DRAWER_TUBE_SIZE_MM, DRAWER_WALL_THICKNESS_MM, type DrawerTopStyle } from '@/lib/configurator/drawerModels';
import { DRAWER_FACADE_THICKNESS_M } from '@/lib/configurator/drawerFacade';

// Les tiroirs ne gèrent pas eux-mêmes le pointeur : la scène les enveloppe dans un groupe qui s'en charge
// (survol, sélection, ouverture), ce qui garde un comportement identique pour toutes les façades.

interface DrawerProps {
    position: [number, number, number];
    width: number;
    height: number;
    // La façade est agrandie (largeur et position) pour recouvrir les planches voisines, mais le
    // caisson doit lui rester entre les vraies parois latérales : largeur et centre X d'origine, avant
    // cet agrandissement.
    boxWidth: number;
    boxCenterX: number;
    // Position Y (locale, relative au groupe) du dessous du caisson : la façade est agrandie pour recouvrir
    // les planches voisines, mais le caisson doit lui rester posé sur la vraie planche du bas, pas sur ce bord
    // agrandi ; et toujours décalé du bas de sa façade, comme en applique avec planche (voir drawerFacade.ts).
    boxBottomY: number;
    // Longueur des parois latérales du caisson (la profondeur de glissière du catalogue), de l'arrière de la
    // façade jusqu'au fond du caisson : elle tient dans la place disponible jusqu'à la vraie plaque du fond
    // (voir drawerFacade.ts), sans la façade, qui s'y ajoute à l'avant.
    boxDepth: number;
    depth: number;
    // Hauteur de la paroi latérale du caisson (référence Merivox posée sur ce tiroir, voir drawerModels.ts)
    sideHeight: number;
    // Allure du haut de la paroi (pleine, capot, rail apparent) pour la référence posée
    topStyle: DrawerTopStyle;
    hexColor?: string | null;
    imageUrl?: string | null;
    isOpen?: boolean;
    // Poignée du tiroir ; absente : barre horizontale par défaut
    handle?: ResolvedHandle | null;
}

// Un tiroir ouvert sort de 60 % de la profondeur du meuble
const DRAWER_TRAVEL = 0.6;
// Face avant de la façade (épaisse de 0.02, centrée), où se fixe la poignée
export const DRAWER_FACE_Z = DRAWER_FACADE_THICKNESS_M / 2;

// Caisson du tiroir (système à coulisses type Legrabox/Merivox), indépendant de la couleur choisie pour la
// façade — cette quincaillerie se vend dans ses propres finitions fixes. Comme sur les photos fabricant : le
// cadre structurel (côtés, fond arrière) est en aluminium, le plancher (visible de l'intérieur et par-dessous)
// reste toujours blanc, quelle que soit la référence.
// Cotes communes à toutes les références du gabarit fabricant (mm convertis en m), identiques sur les quatre
// dessins techniques (N/M/K/E) : épaisseur des coulisses latérales (28) et épaisseur du bas (12). Seule la
// hauteur des côtés varie par référence (voir drawerModels.ts, sideHeight).
// Le gabarit donne aussi un capot du bas de 20 mm de haut, derrière la façade : retiré (choix du 2026-12-12), le
// plancher va à plat jusqu'à la façade (la bande de 8 mm qui dépassait du plancher n'existe plus).
const DRAWER_FRAME_COLOR = '#9A9DA3';
const DRAWER_WHITE_COLOR = '#FAFAF8';
const DRAWER_SIDE_THICKNESS = DRAWER_WALL_THICKNESS_MM / 1000;
const DRAWER_BOTTOM_THICKNESS = 0.012;

function useDrawerSlide(initialZ: number, depth: number, isOpen?: boolean) {
    const groupRef = useRef<THREE.Group>(null);
    useSmoothedPositionZ(groupRef, isOpen ? initialZ + depth * DRAWER_TRAVEL : initialZ);
    return groupRef;
}

// Caisson à coulisses latérales : les côtés et le fond arrière montent à hauteur des côtés, le plancher va à plat
// jusqu'à la façade (rien ne remonte devant), comme sur un système Legrabox/Merivox.
// Pour les trois références E (192 mm), la paroi latérale se lit en deux plaques empilées : une plaque
// basse, identique pour les trois ; une plaque haute, qui est ce qui les distingue (drawerModels.ts) :
// 'cap' (E Boxcap) : plaque haute en sandwich alu / verre / alu
// 'cover' (E Boxcover) : plaque haute pleine, même alu que la plaque basse
// 'tube' (E Tube) : pas de plaque haute, un tube apparent tout en haut (14 × 28 mm), collé à la plaque du fond
// N, M et K ('solid') n'ont qu'une seule plaque, pleine sur toute la hauteur.
// La plaque basse des références E a la même hauteur que la paroi (pleine hauteur) du tiroir M, quelle que
// soit la hauteur totale de la référence E posée.
// Une allure simplifiée pour s'y retrouver dans le configurateur, pas le profil exact du fabricant.
const LOWER_PLATE_HEIGHT_M = (DRAWER_MODELS.find((model) => model.key === 'M')?.sideHeightMm ?? 91) / 1000;

function DrawerBox({
    width,
    centerX,
    bottomY,
    depth,
    sideHeight,
    topStyle,
}: {
    width: number;
    centerX: number;
    bottomY: number;
    depth: number;
    sideHeight: number;
    topStyle: DrawerTopStyle;
}) {
    const profondeur = depth;
    const innerWidth = Math.max(width - DRAWER_SIDE_THICKNESS * 2, 0.02);
    const floorCenterY = bottomY + DRAWER_BOTTOM_THICKNESS / 2;
    // Le plancher va du bout avant (contre la façade) jusqu'à la FACE AVANT de la plaque du fond : il ne la traverse pas
    // (elle occupe les 28 mm du fond du caisson, sur toute la hauteur des parois)
    const floorDepth = Math.max(profondeur - DRAWER_SIDE_THICKNESS, 0.02);
    // Cadre structurel (côtés, fond arrière) : aluminium. Plancher : toujours blanc.
    const frameMaterial = <meshStandardMaterial color={DRAWER_FRAME_COLOR} roughness={0.3} metalness={0.75} />;
    // Verre fumé du sandwich alu/verre/alu (E Boxcap), teinte grise translucide comme sur la photo fabricant
    const glassMaterial = (
        <meshPhysicalMaterial color="#54585E" roughness={0.1} metalness={0.1} transparent opacity={0.45} side={THREE.DoubleSide} depthWrite={false} />
    );
    const whiteMaterial = <meshStandardMaterial color={DRAWER_WHITE_COLOR} roughness={0.5} metalness={0.05} />;

    const hasUpperPlate = topStyle === 'cap' || topStyle === 'cover' || topStyle === 'tube';
    const lowerHeight = hasUpperPlate ? Math.min(LOWER_PLATE_HEIGHT_M, sideHeight) : sideHeight;
    const upperHeight = sideHeight - lowerHeight;
    const lowerCenterY = bottomY + lowerHeight / 2;
    const leftX = centerX - width / 2 + DRAWER_SIDE_THICKNESS / 2;
    const rightX = centerX + width / 2 - DRAWER_SIDE_THICKNESS / 2;

    // Plaque haute 'cap' : une seule bande (hauteur upperHeight) posée sur la plaque basse, mais découpée dans le
    // sens de la profondeur (avant -> arrière) : lisière d'alu à l'avant, verre fumé au milieu, lisière d'alu à
    // l'arrière - PAS empilées en hauteur (pas alu en haut et en bas du verre).
    const upperPlateCenterY = bottomY + lowerHeight + upperHeight / 2;
    const capEdgeDepth = profondeur * 0.2;
    const capGlassDepth = Math.max(profondeur - capEdgeDepth * 2, 0.01);
    const capFrontEdgeCenterZ = -capEdgeDepth / 2;
    const capGlassCenterZ = -(capEdgeDepth + capGlassDepth / 2);
    const capBackEdgeCenterZ = -(capEdgeDepth + capGlassDepth + capEdgeDepth / 2);

    // 'tube' : pas de plaque haute, juste un tube apparent tout en haut de la paroi (DRAWER_TUBE_SIZE_MM : moitié moins
    // épais que la paroi). Il est décalé vers l'intérieur du caisson, face intérieure dans le plan de celle de la paroi, pour
    // toucher la plaque du fond, qui s'arrête là (voir `upperPlate`). Sans ce décalage, un tube plus mince que la paroi,
    // centré sur elle, resterait à distance de la plaque du fond.
    const tubeWidth = DRAWER_TUBE_SIZE_MM.width / 1000;
    const tubeHeight = Math.min(DRAWER_TUBE_SIZE_MM.height / 1000, sideHeight);
    const tubeCenterY = bottomY + sideHeight - tubeHeight / 2;

    // `x` : centre de la paroi ; `inward` : sens de l'intérieur du caisson (+1 pour la paroi gauche, -1 pour la droite)
    const upperPlate = (x: number, inward: 1 | -1) => {
        if (topStyle === 'cap') {
            return (
                <>
                    <mesh position={[x, upperPlateCenterY, capFrontEdgeCenterZ]} castShadow receiveShadow>
                        <boxGeometry args={[DRAWER_SIDE_THICKNESS, upperHeight, capEdgeDepth]} />
                        {frameMaterial}
                    </mesh>
                    <mesh position={[x, upperPlateCenterY, capGlassCenterZ]}>
                        <boxGeometry args={[DRAWER_SIDE_THICKNESS, upperHeight, capGlassDepth]} />
                        {glassMaterial}
                    </mesh>
                    <mesh position={[x, upperPlateCenterY, capBackEdgeCenterZ]} castShadow receiveShadow>
                        <boxGeometry args={[DRAWER_SIDE_THICKNESS, upperHeight, capEdgeDepth]} />
                        {frameMaterial}
                    </mesh>
                </>
            );
        }
        if (topStyle === 'cover') {
            return (
                <mesh position={[x, upperPlateCenterY, -profondeur / 2]} castShadow receiveShadow>
                    <boxGeometry args={[DRAWER_SIDE_THICKNESS, upperHeight, profondeur]} />
                    {frameMaterial}
                </mesh>
            );
        }
        if (topStyle === 'tube') {
            return (
                <mesh position={[x + (inward * (DRAWER_SIDE_THICKNESS - tubeWidth)) / 2, tubeCenterY, -profondeur / 2]} castShadow>
                    <boxGeometry args={[tubeWidth, tubeHeight, profondeur]} />
                    {frameMaterial}
                </mesh>
            );
        }
        return null;
    };

    // Le groupe du tiroir est centré sur l'épaisseur de la façade : le caisson, lui, commence à son ARRIÈRE (bout avant des
    // parois contre la façade) au lieu de la traverser par le milieu. Tout ce qui suit est en z = 0 au bout avant des parois,
    // et `profondeur` est la longueur de ces parois (la profondeur de glissière du catalogue).
    return (
        <group position={[0, 0, -DRAWER_FACE_Z]}>
            <mesh position={[leftX, lowerCenterY, -profondeur / 2]} castShadow receiveShadow>
                <boxGeometry args={[DRAWER_SIDE_THICKNESS, lowerHeight, profondeur]} />
                {frameMaterial}
            </mesh>
            <mesh position={[rightX, lowerCenterY, -profondeur / 2]} castShadow receiveShadow>
                <boxGeometry args={[DRAWER_SIDE_THICKNESS, lowerHeight, profondeur]} />
                {frameMaterial}
            </mesh>
            {upperPlate(leftX, 1)}
            {upperPlate(rightX, -1)}
            <mesh position={[centerX, bottomY + sideHeight / 2, -profondeur + DRAWER_SIDE_THICKNESS / 2]} castShadow receiveShadow>
                <boxGeometry args={[innerWidth, sideHeight, DRAWER_SIDE_THICKNESS]} />
                {frameMaterial}
            </mesh>
            {/* Plancher : toujours blanc, quel que soit le cadre (voir commentaire plus haut) */}
            <mesh position={[centerX, floorCenterY, -floorDepth / 2]} receiveShadow>
                <boxGeometry args={[innerWidth, DRAWER_BOTTOM_THICKNESS, floorDepth]} />
                {whiteMaterial}
            </mesh>
            {/* Patte de réglage visible sur les systèmes Legrabox, en bas à gauche de la façade */}
            <mesh position={[centerX - width / 2 + DRAWER_SIDE_THICKNESS + 0.03, bottomY + 0.01, 0.002]}>
                <boxGeometry args={[0.018, 0.010, 0.003]} />
                <meshStandardMaterial color={DRAWER_WHITE_COLOR} roughness={0.4} />
            </mesh>
        </group>
    );
}

export function AnimatedPushDrawer({ position, width, height, boxWidth, boxCenterX, boxBottomY, boxDepth, depth, sideHeight, topStyle, hexColor, imageUrl, isOpen }: Omit<DrawerProps, 'handle'>) {
    const initialZ = position[2];
    const groupRef = useDrawerSlide(initialZ, depth, isOpen);
    const safeHexColor = getSafeColor(hexColor);

    return (
        <group ref={groupRef} position={[position[0], position[1], initialZ]}>
            <mesh castShadow>
                <PanelGeometry args={[width - 0.005, height, DRAWER_FACADE_THICKNESS_M]} grain="horizontal" />
                <TexturedMaterial hexColor={safeHexColor} imageUrl={imageUrl} realScale />
            </mesh>
            <DrawerBox width={boxWidth} centerX={boxCenterX} bottomY={boxBottomY} depth={boxDepth} sideHeight={sideHeight} topStyle={topStyle} />
        </group>
    );
}

export function AnimatedDrawer({ position, width, height, boxWidth, boxCenterX, boxBottomY, boxDepth, depth, sideHeight, topStyle, hexColor, imageUrl, isOpen, handle }: DrawerProps) {
    const initialZ = position[2];
    const groupRef = useDrawerSlide(initialZ, depth, isOpen);
    const safeHexColor = getSafeColor(hexColor);

    return (
        <group ref={groupRef} position={[position[0], position[1], initialZ]}>
            <mesh castShadow>
                <PanelGeometry args={[width - 0.005, height, DRAWER_FACADE_THICKNESS_M]} grain="horizontal" />
                <TexturedMaterial hexColor={safeHexColor} imageUrl={imageUrl} realScale />
            </mesh>
            <Handle handle={handle} facade={{ kind: 'drawer', width, height }} origin={[0, 0, DRAWER_FACE_Z]} />
            <DrawerBox width={boxWidth} centerX={boxCenterX} bottomY={boxBottomY} depth={boxDepth} sideHeight={sideHeight} topStyle={topStyle} />
        </group>
    );
}

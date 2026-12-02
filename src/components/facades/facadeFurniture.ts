// Meuble d'exemple autour de la façade, pour l'aperçu 3D seulement (il n'est pas vendu). Il suit le montage choisi :
// en applique la façade recouvre le caisson, encastrée elle se loge dans son cadre, jumelée elle forme une paire sur
// un montant central. Toutes les mesures sont en mètres, la façade centrée sur l'origine.
import type { FacadeConfig } from '@/types/facade';

const PANEL_M = 0.019;
const DEPTH_M = 0.4;
const BACK_M = 0.008;
// Jeu entre la façade et le caisson, ou entre deux portes jumelées
const GAP_M = 0.003;
// Léger retrait pour que le caisson ne touche pas le dos de la façade (pas de scintillement des faces confondues)
const CLEARANCE_M = 0.001;

export interface FurnitureBoard {
  size: [number, number, number];
  position: [number, number, number];
}

export interface ExampleFurniture {
  boards: FurnitureBoard[];
  // Façades à montrer : décalage horizontal, et reflet pour la seconde porte jumelée
  facades: { x: number; mirrored: boolean }[];
  width: number;
  height: number;
  // Dessous du meuble, pour poser l'ombre au sol
  bottom: number;
  // Distance du centre d'une façade à la face où se vissent les embases de ses charnières (côté intérieur du flanc,
  // ou du montant central des portes jumelées)
  hingeMountOffset: number;
}

export function exampleFurniture(config: Pick<FacadeConfig, 'width' | 'height' | 'depth' | 'hinges'>): ExampleFurniture {
  const w = config.width / 1000;
  const h = config.height / 1000;
  const d = config.depth / 1000;
  let width = w;
  let height = h;
  let front = -d / 2 - CLEARANCE_M;
  let facades: ExampleFurniture['facades'] = [{ x: 0, mirrored: false }];
  let centerUpright = false;
  // En applique, l'embase se visse à l'intérieur du flanc que la façade recouvre
  let hingeMountOffset = w / 2 - PANEL_M;

  if (config.hinges.type === 'hole-with-integrated-hinge') {
    width = w + 2 * (PANEL_M + GAP_M);
    height = h + 2 * (PANEL_M + GAP_M);
    front = d / 2;
    hingeMountOffset = w / 2 + GAP_M;
  } else if (config.hinges.type === 'hole-with-twin-hinge') {
    width = 2 * w + GAP_M;
    centerUpright = true;
    hingeMountOffset = w / 2 - (PANEL_M - GAP_M) / 2;
    // La façade configurée garde ses charnières côté montant central ; l'autre porte est son reflet
    const offset = (w + GAP_M) / 2;
    const own = config.hinges.direction === 'right' ? -offset : offset;
    facades = [
      { x: own, mirrored: false },
      { x: -own, mirrored: true },
    ];
  }

  const middle = front - DEPTH_M / 2;
  const inner = width - 2 * PANEL_M;
  const boards: FurnitureBoard[] = [
    { size: [PANEL_M, height, DEPTH_M], position: [-(width - PANEL_M) / 2, 0, middle] },
    { size: [PANEL_M, height, DEPTH_M], position: [(width - PANEL_M) / 2, 0, middle] },
    { size: [inner, PANEL_M, DEPTH_M], position: [0, (height - PANEL_M) / 2, middle] },
    { size: [inner, PANEL_M, DEPTH_M], position: [0, -(height - PANEL_M) / 2, middle] },
    { size: [inner, height - 2 * PANEL_M, BACK_M], position: [0, 0, front - DEPTH_M + BACK_M / 2] },
  ];
  if (centerUpright) {
    boards.push({ size: [PANEL_M, height - 2 * PANEL_M, DEPTH_M - BACK_M], position: [0, 0, middle + BACK_M / 2] });
  }

  return { boards, facades, width, height, bottom: -height / 2, hingeMountOffset };
}

// Charnière à boîtier d'une façade montée, dans le repère de la façade (centrée sur l'origine, en mètres) : le boîtier
// est encastré au dos de la porte, son bras se termine par une articulation ; l'embase est vissée au meuble et une
// biellette la relie à l'articulation, quelle que soit l'ouverture.
export const HINGE_PLATE_SIZE: [number, number, number] = [0.008, 0.05, 0.04];
const KNUCKLE_EDGE_INSET_M = 0.012;
// Jeu entre l'articulation et la face où se visse l'embase
const KNUCKLE_MOUNT_CLEARANCE_M = 0.006;
const KNUCKLE_BEHIND_DOOR_M = 0.006;

export interface Point2 {
  x: number;
  z: number;
}

export interface HingeLayout {
  // Côté des charnières : -1 à gauche, 1 à droite
  side: 1 | -1;
  // Axe de rotation de la porte : son bord avant, côté charnières
  pivot: Point2;
  // Articulation au bout du bras de la porte, porte fermée
  knuckle: Point2;
  // Centre de l'embase vissée au meuble
  plate: Point2;
  // Départ de la biellette, sur l'embase
  anchor: Point2;
}

export function hingeLayout(widthMm: number, depthMm: number, direction: 'left' | 'right', mountOffset: number): HingeLayout {
  const side = direction === 'left' ? -1 : 1;
  const halfWidth = widthMm / 2000;
  const halfDepth = depthMm / 2000;
  // L'articulation reste à l'intérieur du meuble, en deçà du flanc ou du montant
  const knuckleOffset = Math.min(halfWidth - KNUCKLE_EDGE_INSET_M, mountOffset - KNUCKLE_MOUNT_CLEARANCE_M);
  return {
    side,
    pivot: { x: side * halfWidth, z: halfDepth },
    knuckle: { x: side * knuckleOffset, z: -halfDepth - KNUCKLE_BEHIND_DOOR_M },
    plate: { x: side * (mountOffset - HINGE_PLATE_SIZE[0] / 2), z: -halfDepth - 0.045 },
    anchor: { x: side * (mountOffset - 0.01), z: -halfDepth - 0.033 },
  };
}

// Point lié à la porte, après une rotation de la porte de `angle` autour de son axe (même sens que rotation.y)
export function rotateWithDoor(layout: HingeLayout, point: Point2, angle: number): Point2 {
  const dx = point.x - layout.pivot.x;
  const dz = point.z - layout.pivot.z;
  return {
    x: layout.pivot.x + dx * Math.cos(angle) + dz * Math.sin(angle),
    z: layout.pivot.z - dx * Math.sin(angle) + dz * Math.cos(angle),
  };
}

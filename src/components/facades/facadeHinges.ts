// Charnières d'une façade : trous percés au dos (dérivés des dimensions et du choix du client) et nombre conseillé.
import type { FacadeConfig, FacadeDrilling, HingeCount, HingeType, OpeningDirection } from '@/types/facade';
import { NO_HINGE, type FacadeSettings } from './facadePricing';

// Nom des trous de charnières dans la configuration envoyée au serveur (non facturés : compris dans les charnières)
export const HINGE_HOLES_NAME = 'Trous pour charnières';
// Quand l'admin n'a pas réglé la marge ou le diamètre
const DEFAULT_EDGE_MARGIN_MM = 150;
const DEFAULT_HOLE_DIAMETER_MM = 26;

export const HINGE_COUNTS: HingeCount[] = [2, 3, 4, 5];

export const HINGE_TYPES: { id: HingeType; label: string; description: string }[] = [
  { id: NO_HINGE, label: 'Sans perçage', description: 'Façade seule, sans trou ni charnière' },
  { id: 'hole-with-applied-hinge', label: 'Porte en applique', description: 'La porte recouvre le côté du meuble' },
  { id: 'hole-with-twin-hinge', label: 'Portes jumelées', description: 'Deux portes sur un même montant' },
  { id: 'hole-with-integrated-hinge', label: 'Porte encastrée', description: 'La porte se loge dans le cadre' },
];

export function hingeTypeLabel(type: HingeType): string {
  return HINGE_TYPES.find((option) => option.id === type)?.label ?? type;
}

// Nombre de charnières conseillé selon la hauteur de la porte (repères usuels des fabricants de charnières)
export function recommendedHingeCount(heightMm: number): HingeCount {
  if (heightMm <= 900) return 2;
  if (heightMm <= 1600) return 3;
  if (heightMm <= 2000) return 4;
  return 5;
}

// Position des trous, en % de la façade : sur le bord des charnières, le premier et le dernier à la marge des bords,
// les autres répartis entre eux. Sur une façade trop basse pour la marge, les trous restent dans l'ordre.
export function hingeHolePositions(
  count: HingeCount,
  direction: OpeningDirection,
  heightMm: number,
  edgeMarginMm: number,
  diameterMm: number,
): { x: number; y: number; diameter: number }[] {
  const x = direction === 'left' ? 5 : 95;
  const margin = Math.min((edgeMarginMm * 100) / heightMm, 100 / (count + 1));
  const spacing = (100 - 2 * margin) / (count - 1);
  return Array.from({ length: count }, (_, index) => ({ x, y: margin + spacing * index, diameter: diameterMm }));
}

// Configuration avec les trous de charnières à jour (dimensions, nombre, côté, réglages de l'admin)
export function withHingeHoles(config: FacadeConfig, settings: FacadeSettings): FacadeConfig {
  const others = config.drillings.filter((drilling) => drilling.typeName !== HINGE_HOLES_NAME);
  if (config.hinges.type === NO_HINGE) {
    return others.length === config.drillings.length ? config : { ...config, drillings: others };
  }
  const holes: FacadeDrilling[] = hingeHolePositions(
    config.hinges.count,
    config.hinges.direction,
    config.height,
    settings.hingeEdgeMargin ?? DEFAULT_EDGE_MARGIN_MM,
    settings.hingeHoleDiameter ?? DEFAULT_HOLE_DIAMETER_MM,
  ).map((hole, index) => ({ id: `hinge-${index}`, type: 'circular', typeName: HINGE_HOLES_NAME, price: 0, ...hole }));
  return { ...config, drillings: [...others, ...holes] };
}

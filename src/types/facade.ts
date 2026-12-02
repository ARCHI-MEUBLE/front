// Types pour les façades
export interface DrillingType {
  id: number;
  name: string;
  description: string;
  icon_svg: string;
  price: number;
  is_active: boolean;
  created_at: string;
}

export interface FacadeDrilling {
  id: string;
  type: string;
  typeName?: string;
  drilling_type_id?: number; // ID du type de perçage sélectionné
  x: number; // Position X en pourcentage (0-100)
  y: number; // Position Y en pourcentage (0-100)
  width?: number; // Largeur en mm (pour perçages rectangulaires)
  height?: number; // Hauteur en mm (pour perçages rectangulaires)
  diameter?: number; // Diamètre en mm (pour perçages circulaires)
  price?: number;
}

// Couleur d'une façade : une couleur d'Échantillons (sample_color_id), au prix des meubles (celui de la couleur,
// sinon celui de sa matière dans Prix › Matières). Les anciens « matériaux de façade » n'ont pas de sample_color_id.
export interface FacadeMaterial {
  id: number;
  sample_color_id?: number | null;
  name: string;
  // Matière d'Échantillons (Aggloméré, MDF + revêtement…)
  material?: string;
  color_hex: string;
  texture_url?: string | null;
  price_modifier?: number;
  // Prix au m² (texte possible, colonne DECIMAL) ; 0 : prix par défaut des réglages de l'admin
  price_per_m2: number | string;
  is_active?: boolean;
}

export type HingeType = 
  | 'no-hole-no-hinge' 
  | 'hole-with-applied-hinge' 
  | 'hole-with-twin-hinge' 
  | 'hole-with-integrated-hinge';

export type HingeCount = 2 | 3 | 4 | 5;

export type OpeningDirection = 'left' | 'right';

// Sans prix : celui des charnières vient des réglages de l'admin (facade_settings), le serveur le recalcule
export interface HingeConfig {
  type: HingeType;
  count: HingeCount;
  direction: OpeningDirection;
}

export interface FacadeConfig {
  width: number; // en mm
  height: number; // en mm
  depth: number; // en mm
  material: FacadeMaterial;
  hinges: HingeConfig;
  drillings: FacadeDrilling[];
}

export interface SavedFacade {
  id: number;
  customer_id?: number;
  facade_id?: number;
  configuration_data: string;
  preview_image?: string;
  total_price: number;
  created_at: string;
  updated_at: string;
}

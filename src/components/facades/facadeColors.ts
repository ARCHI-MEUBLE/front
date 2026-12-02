// Couleurs des façades : celles d'Échantillons, regroupées par matière comme dans le configurateur de meubles
import { normalizeMaterialKey } from '@/lib/configurator/materials';
import { displayColorName, displayMaterialName } from '@/lib/displayNames';
import type { FacadeMaterial } from '@/types/facade';

export interface FacadeColorGroup<T extends FacadeMaterial = FacadeMaterial> {
  key: string;
  label: string;
  colors: T[];
}

// Clé de regroupement : « Agglomere » et « agglomere » donnent la même matière ; '' pour une couleur sans matière
export function facadeMaterialKey(color: { material?: string | null } | null | undefined): string {
  const material = color?.material?.trim();
  return material ? normalizeMaterialKey(material).toLowerCase() : '';
}

// Groupes dans l'ordre d'Échantillons (ordre de première apparition)
export function facadeColorGroups<T extends FacadeMaterial>(colors: T[]): FacadeColorGroup<T>[] {
  const groups = new Map<string, FacadeColorGroup<T>>();
  for (const color of colors) {
    const key = facadeMaterialKey(color);
    const group = groups.get(key) ?? { key, label: displayMaterialName(color.material?.trim()) || 'Autres', colors: [] };
    group.colors.push(color);
    groups.set(key, group);
  }
  return [...groups.values()];
}

// Une couleur d'Échantillons se reconnaît à sa référence ; les anciens matériaux de façade à leur identifiant
export function isSameFacadeColor(a: FacadeMaterial, b: FacadeMaterial): boolean {
  if (a.sample_color_id != null || b.sample_color_id != null) return a.sample_color_id === b.sample_color_id;
  return a.id === b.id;
}

// « Chêne naturel · Aggloméré » : panier, commandes, récapitulatif
export function facadeColorLabel(material: { name?: string | null; material?: string | null } | null | undefined): string {
  return [displayColorName(material?.name), displayMaterialName(material?.material?.trim())].filter(Boolean).join(' · ');
}

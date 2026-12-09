import type { ModelCardData } from "@/components/models/ModelCard";
import type { Category, FurnitureModel } from "@/lib/apiClient";
import { modelCategorySlug } from "@/lib/modelCategory";

// Regroupement des modèles par catégorie, partagé par le carrousel de /models et les tuiles « Que voulez-vous
// aménager ? » de l'accueil. Sans animation (framer-motion) : l'accueil l'utilise côté serveur.

export type CategoryGroup = { slug: string; label: string; models: ModelCardData[] };

export function toModelCardData(model: FurnitureModel): ModelCardData {
  const categorySlug = modelCategorySlug(model);
  return {
    id: model.id,
    name: model.name,
    description: model.description || "",
    imagePath: model.image_url || null,
    hoverImagePath: model.hover_image_url || null,
    categorySlug,
    categoryLabel: categorySlug,
  };
}

// Libellés des slugs devinés par la page modèles (inferCategorySlug) quand la catégorie n'existe pas en base
const FALLBACK_LABELS: Record<string, string> = {
  autres: "Autres",
  dressing: "Dressings",
  bibliotheque: "Bibliothèques",
  buffet: "Buffets",
  bureau: "Bureaux",
  "meuble-tv": "Meubles TV",
  "sous-escalier": "Sous-escalier",
  "tete-de-lit": "Têtes de lit",
};

// Une entrée par catégorie (ordre d'affichage de l'admin), même vide, pour que le carrousel des catégories reste stable.
// Les modèles dont la catégorie n'existe pas en base sont regroupés à la fin pour ne pas disparaître de la page.
export function groupModelsByCategory(models: ModelCardData[], categories: Category[]): CategoryGroup[] {
  const groups: CategoryGroup[] = [...categories]
    .sort((a, b) => a.display_order - b.display_order)
    .map((category) => ({
      slug: category.slug,
      label: category.name,
      models: models.filter((model) => model.categorySlug === category.slug),
    }));

  for (const model of models) {
    // « all » est le slug de repli de la page (catégorie non devinée) et aussi la valeur « aucun filtre » de l'URL
    const slug = model.categorySlug === "all" ? "autres" : model.categorySlug;
    let group = groups.find((g) => g.slug === slug);
    if (!group) {
      group = { slug, label: FALLBACK_LABELS[slug] ?? model.categoryLabel, models: [] };
      groups.push(group);
    }
    if (!group.models.includes(model)) group.models.push(model);
  }

  return groups;
}

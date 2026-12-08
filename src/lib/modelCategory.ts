// Catégorie d'un modèle de meuble : celle choisie dans l'admin, sinon devinée d'après son nom. « all » = non devinée
// (c'est aussi la valeur « aucun filtre » de /models?category=).
export function inferCategorySlug(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes("dressing")) return "dressing";
  if (lower.includes("biblio")) return "bibliotheque";
  if (lower.includes("buffet")) return "buffet";
  if (lower.includes("bureau")) return "bureau";
  if (lower.includes("tv")) return "meuble-tv";
  if (lower.includes("escalier")) return "sous-escalier";
  if (lower.includes("lit")) return "tete-de-lit";
  return "all";
}

export function modelCategorySlug(model: { category?: string | null; name: string }): string {
  return model.category || inferCategorySlug(model.name);
}

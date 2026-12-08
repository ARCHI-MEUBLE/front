import { describe, expect, it } from "vitest";
import { projectLink } from "./ProjectTypes";
import { columnsFor, wallLabel } from "./SurMesureTry";
import { inferCategorySlug, modelCategorySlug } from "@/lib/modelCategory";

describe("tuiles « Que voulez-vous aménager ? »", () => {
  it("ouvre les modèles de la catégorie quand il y en a", () => {
    expect(projectLink("dressing", ["dressing"])).toEqual({ href: "/models?category=dressing", action: "Dessiner en 3D →" });
  });

  it("propose le devis plutôt qu'une liste vide", () => {
    expect(projectLink("bibliotheque", ["dressing"])).toEqual({ href: "/demande-devis", action: "Demander un devis →" });
  });

  it("renvoie vers tous les modèles si le backend n'a pas répondu", () => {
    expect(projectLink("bureau", null).href).toBe("/models");
  });
});

describe("essai de largeur", () => {
  it("écrit la largeur comme on la dit", () => {
    expect(wallLabel(3120)).toBe("3,12 m");
    expect(wallLabel(5000)).toBe("5,00 m");
    expect(wallLabel(850)).toBe("85 cm");
  });

  it("ajoute une colonne tous les 80 cm", () => {
    expect(columnsFor(600)).toBe(1);
    expect(columnsFor(800)).toBe(1);
    expect(columnsFor(810)).toBe(2);
    expect(columnsFor(5000)).toBe(7);
  });
});

describe("catégorie d'un modèle", () => {
  it("prend celle de l'admin, sinon la devine d'après le nom", () => {
    expect(modelCategorySlug({ name: "Armoire 3 portes", category: "dressing" })).toBe("dressing");
    expect(modelCategorySlug({ name: "Meuble TV Moderne", category: null })).toBe("meuble-tv");
    expect(inferCategorySlug("Console")).toBe("all");
  });
});

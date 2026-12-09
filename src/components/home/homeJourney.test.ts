import { describe, expect, it } from "vitest";
import { buildProjectTiles } from "./ProjectTypes";
import type { Category, FurnitureModel } from "@/lib/apiClient";
import { columnsFor, wallLabel } from "./SurMesureTry";
import { inferCategorySlug, modelCategorySlug } from "@/lib/modelCategory";

const model = (id: number, category: string | null, name = `Modèle ${id}`, image: string | null = null) =>
  ({ id, name, description: "", category, image_url: image, hover_image_url: null }) as unknown as FurnitureModel;
const category = (slug: string, name: string, order: number, image: string | null = null) =>
  ({ id: order, slug, name, display_order: order, image_url: image, description: null, is_active: 1 }) as unknown as Category;

describe("tuiles « Que voulez-vous aménager ? »", () => {
  it("montre une tuile par catégorie du carrousel qui a un modèle, dans l'ordre et sous le nom de l'admin", () => {
    const tiles = buildProjectTiles(
      [model(1, "buffet"), model(2, "dressing"), model(3, "dressing")],
      [category("dressing", "Dressings", 1), category("bureau", "Bureaux", 2), category("buffet", "Buffets", 3)],
    );
    // « Bureaux » n'a aucun modèle : pas de tuile
    expect(tiles.map((tile) => [tile.slug, tile.name])).toEqual([
      ["dressing", "Dressings"],
      ["buffet", "Buffets"],
    ]);
  });

  it("prend l'image de la catégorie, sinon la photo de l'atelier, sinon celle d'un modèle", () => {
    const tiles = buildProjectTiles(
      [model(1, "dressing"), model(2, "buffet"), model(3, "console", "Console", "/uploads/console.jpg")],
      [category("dressing", "Dressings", 1, "/uploads/dressing.jpg"), category("buffet", "Buffets", 2), category("console", "Consoles", 3)],
    );
    expect(tiles.map((tile) => tile.image)).toEqual([
      "/uploads/dressing.jpg",
      "/images/accueil image/buffet.jpg",
      "/uploads/console.jpg",
    ]);
  });

  it("garde les modèles rangés par le carrousel hors des catégories de l'admin, sauf « Autres »", () => {
    // « Meuble TV » est deviné d'après le nom, comme dans le carrousel ; « Console » ne se devine pas : « Autres »
    const tiles = buildProjectTiles([model(1, null, "Meuble TV bas"), model(2, null, "Console")], []);
    expect(tiles.map((tile) => [tile.slug, tile.name])).toEqual([["meuble-tv", "Meubles TV"]]);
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

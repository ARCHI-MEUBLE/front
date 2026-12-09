import { describe, expect, it } from "vitest";
import { buildLlmsTxt } from "./llmsTxt";

describe("llms.txt", () => {
  it("commence par le nom et un résumé, comme le prévoit le format", () => {
    const [title, , summary] = buildLlmsTxt([], []).split("\n");
    expect(title).toBe("# ArchiMeuble");
    expect(summary).toMatch(/^> Menuisier à Lille/);
  });

  it("liste les modèles avec des adresses absolues", () => {
    const text = buildLlmsTxt([{ title: "Dressing [angle]", path: "/configurator/7", note: "Deux colonnes" }], []);
    expect(text).toContain("## Modèles\n- [Dressing angle](https://www.archimeuble.com/configurator/7): Deux colonnes");
  });

  it("omet les sections vides", () => {
    const text = buildLlmsTxt([], []);
    expect(text).not.toContain("## Modèles");
    expect(text).not.toContain("## Conseils");
    expect(text).toContain("## Questions fréquentes");
  });
});

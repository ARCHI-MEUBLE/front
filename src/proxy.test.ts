import { describe, expect, it } from "vitest";
import { wantsMarkdown } from "./proxy";

describe("wantsMarkdown", () => {
  it("reconnaît un agent qui demande du Markdown", () => {
    expect(wantsMarkdown("text/markdown")).toBe(true);
    expect(wantsMarkdown("text/markdown;q=1.0, text/html;q=0.5")).toBe(true);
    expect(wantsMarkdown("application/json, text/markdown")).toBe(true);
  });

  it("laisse la page HTML aux navigateurs", () => {
    expect(wantsMarkdown("text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8")).toBe(false);
    expect(wantsMarkdown("*/*")).toBe(false);
    expect(wantsMarkdown(null)).toBe(false);
    expect(wantsMarkdown("text/markdown-extra")).toBe(false);
  });
});

import { CITIES, FAQ } from "@/components/home/homeData";
import { fetchBackend } from "@/lib/backendServer";
import { SITE_NAME, SITE_URL } from "@/lib/seo";

// Fiche du site pour les assistants IA (ChatGPT, Claude, Perplexity, Gemini…), au format llms.txt (llmstxt.org) :
// du Markdown qui dit en quelques lignes qui est l'entreprise, ce qu'elle fait, où, et quelles pages lire. Les faits
// sont ceux du site (pied de page, accueil, FAQ) : les tenir à jour avec eux.

export type Link = { title: string; path: string; note?: string };

const oneLine = (value: string) => value.replace(/\s+/g, " ").trim();

export async function fetchModels(): Promise<Link[]> {
  const result = await fetchBackend("/backend/api/models.php");
  const list = result.status === "ok" ? (result.data as { models?: unknown })?.models : null;
  if (!Array.isArray(list)) return [];
  return list.flatMap((item) => {
    const { id, name, description } = item as { id?: unknown; name?: unknown; description?: unknown };
    if (!Number.isInteger(Number(id)) || typeof name !== "string" || !name.trim()) return [];
    return [{ title: oneLine(name), path: `/configurator/${Number(id)}`, note: typeof description === "string" && description.trim() ? oneLine(description) : undefined }];
  });
}

export async function fetchAdvice(): Promise<Link[]> {
  const result = await fetchBackend("/backend/api/advice.php");
  const list = result.status === "ok" ? (result.data as { articles?: unknown })?.articles : null;
  if (!Array.isArray(list)) return [];
  return list.flatMap((item) => {
    const { slug, title, excerpt } = item as { slug?: unknown; title?: unknown; excerpt?: unknown };
    if (typeof slug !== "string" || !/^[a-z0-9-]+$/.test(slug) || typeof title !== "string") return [];
    return [{ title: oneLine(title), path: `/conseils/${slug}`, note: typeof excerpt === "string" && excerpt.trim() ? oneLine(excerpt) : undefined }];
  });
}

const linkLine = ({ title, path, note }: Link) => `- [${title.replace(/[[\]]/g, "")}](${SITE_URL}${path})${note ? `: ${note}` : ""}`;

export function buildLlmsTxt(models: Link[], advice: Link[]): string {
  const sections = [
    `# ${SITE_NAME}`,
    `> Menuisier à Lille. ${SITE_NAME} conçoit, fabrique dans son atelier lillois et pose des meubles sur mesure : dressings, bibliothèques, buffets, bureaux, meubles TV, placards. Le client dessine son meuble au millimètre dans un configurateur 3D en ligne, avec un prix estimé affiché au fur et à mesure.`,
    [
      "## L'essentiel",
      "- Activité : conception, fabrication et pose de meubles sur mesure.",
      "- Atelier : 30 rue Henri Regnault, 59000 Lille, France.",
      `- Zone de pose : Lille et la métropole lilloise (${CITIES.join(", ")}). Le meuble peut aussi être livré en kit, à monter soi-même.`,
      "- Fonctionnement : 1. le client dessine son meuble dans le configurateur 3D (largeur, hauteur, profondeur, colonnes, portes, tiroirs, teintes) ; 2. le meuble est fabriqué à l'atelier ; 3. il est posé chez le client, ou livré en kit.",
      "- Délai : environ 30 jours de fabrication après validation du devis et prise de mesures sur place.",
      "- Largeur d'un meuble : de 300 à 6000 mm.",
      "- Contact : téléphone +33 6 01 06 28 67, e-mail pro.archimeuble@gmail.com, formulaire de devis en ligne.",
    ].join("\n"),
    [
      "## Pages principales",
      linkLine({ title: "Accueil", path: "/", note: "présentation, fonctionnement, zone d'intervention, questions fréquentes" }),
      linkLine({ title: "Modèles à configurer", path: "/models", note: "point de départ du configurateur 3D" }),
      linkLine({ title: "Réalisations", path: "/realisations", note: "meubles déjà fabriqués et posés" }),
      linkLine({ title: "Boutique", path: "/catalogue", note: "articles prêts à commander" }),
      linkLine({ title: "Échantillons", path: "/samples", note: "teintes et finitions à recevoir chez soi" }),
      linkLine({ title: "Demande de devis", path: "/demande-devis" }),
      linkLine({ title: "Conseils", path: "/conseils" }),
      linkLine({ title: "Avis clients", path: "/avis" }),
    ].join("\n"),
    models.length ? ["## Modèles", ...models.map(linkLine)].join("\n") : "",
    advice.length ? ["## Conseils", ...advice.map(linkLine)].join("\n") : "",
    ["## Questions fréquentes", ...FAQ.map(({ q, a }) => `### ${q}\n${a}`)].join("\n\n"),
    ["## Optional", linkLine({ title: "Mentions légales", path: "/mentions-legales" }), linkLine({ title: "Plan du site", path: "/sitemap.xml" })].join("\n"),
  ];
  return sections.filter(Boolean).join("\n\n") + "\n";
}

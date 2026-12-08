// Pages « Conseils » : types partagés par le site public et l'éditeur de l'admin, et petites fonctions pures.
// Le contenu d'un article est une liste ordonnée de blocs, enregistrée telle quelle en JSON par le back (qui la valide).
// Un nouveau type de bloc se déclare ici (AdviceBlock), dans AdviceBlocks.tsx (rendu public) et dans
// AdviceBlockEditor.tsx (édition) : aucune migration.

import { SITE_NAME, SITE_URL, absoluteUrl } from "@/lib/seo";

export type AdviceBlock =
  | { type: "heading"; level: 2 | 3; text: string }
  | { type: "paragraph"; text: string }
  | { type: "image"; url: string; alt: string; caption: string }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "tip"; title: string; text: string };

export type AdviceBlockType = AdviceBlock["type"];
export type AdviceStatus = "draft" | "published";

// Ce que renvoie la liste (sans le contenu : la liste reste légère quand les articles se multiplient)
export interface AdviceSummary {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  category: string;
  cover_image_url: string | null;
  cover_image_alt: string;
  reading_minutes: number;
  status: AdviceStatus;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdviceArticle extends AdviceSummary {
  content: AdviceBlock[];
}

export const ADVICE_LIMITS = { title: 150, excerpt: 300, category: 60, text: 5000, short: 300, item: 500 } as const;

export const adviceHref = (slug: string) => `/conseils/${slug}`;

// Les dates du back sont « 2026-12-04 10:20:30 » sans fuseau : seul le jour compte, lu à la main pour que le serveur et
// le navigateur écrivent la même chose (et pour Safari, qui refuse l'espace dans une date).
export function formatAdviceDate(value: string | null | undefined): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? "");
  if (!match) return "";
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(date);
}

const isoDay = (value: string | null | undefined) => /^\d{4}-\d{2}-\d{2}/.exec(value ?? "")?.[0];

// Sans accents ni majuscules : « etagere » trouve « Étagère »
export function foldText(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

// Catégories des articles reçus (l'admin les saisit librement), triées par ordre alphabétique
export function adviceCategories(articles: readonly AdviceSummary[]): string[] {
  const names = new Set<string>();
  for (const article of articles) if (article.category.trim()) names.add(article.category.trim());
  return [...names].sort((a, b) => a.localeCompare(b, "fr"));
}

export function filterAdvice(articles: readonly AdviceSummary[], filters: { category?: string; query?: string }): AdviceSummary[] {
  const words = foldText(filters.query ?? "").split(/\s+/).filter(Boolean);
  return articles.filter((article) => {
    if (filters.category && article.category !== filters.category) return false;
    const haystack = foldText(`${article.title} ${article.excerpt} ${article.category}`);
    return words.every((word) => haystack.includes(word));
  });
}

// Autres conseils à proposer sous un article : d'abord la même catégorie, puis les plus récents
export function relatedAdvice(articles: readonly AdviceSummary[], current: Pick<AdviceSummary, "slug" | "category">, count = 3): AdviceSummary[] {
  const others = articles.filter((article) => article.slug !== current.slug);
  const sameCategory = others.filter((article) => current.category !== "" && article.category === current.category);
  return [...sameCategory, ...others.filter((article) => !sameCategory.includes(article))].slice(0, count);
}

// Texte enrichi des paragraphes, des listes et des astuces : **gras** et [texte](lien). Rien d'autre n'est interprété,
// et le rendu passe par des éléments React (jamais du HTML brut) : un texte ne peut pas injecter de balise.
export type InlineToken =
  | { kind: "text"; text: string }
  | { kind: "bold"; text: string }
  | { kind: "link"; text: string; href: string };

// Liens du site (/models…) ou https:// : un lien javascript: ou data: reste du texte
export function isSafeLink(href: string): boolean {
  return /^\/(?!\/)\S*$/.test(href) || /^https?:\/\/\S+$/i.test(href);
}

export function parseInline(text: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  const pattern = /\*\*([^*\n]+)\*\*|\[([^\]\n]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    const isLink = match[2] !== undefined;
    if (isLink && !isSafeLink(match[3])) continue;
    if (index > last) tokens.push({ kind: "text", text: text.slice(last, index) });
    tokens.push(isLink ? { kind: "link", text: match[2], href: match[3] } : { kind: "bold", text: match[1] });
    last = index + match[0].length;
  }
  if (last < text.length) tokens.push({ kind: "text", text: text.slice(last) });
  return tokens;
}

// Texte brut d'un bloc de texte enrichi (aperçus, nombre de mots) : sans les marques ** et [](…)
export function plainInline(text: string): string {
  return parseInline(text).map((token) => token.text).join("");
}

const anchorOf = (text: string) =>
  foldText(plainInline(text)).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "section";

// Ancres des titres de section (niveau 2), uniques même si deux titres s'écrivent pareil : sommaire de l'article
export function headingAnchors(blocks: readonly AdviceBlock[]): Map<number, string> {
  const anchors = new Map<number, string>();
  const used = new Set<string>();
  blocks.forEach((block, index) => {
    if (block.type !== "heading" || block.level !== 2) return;
    const base = anchorOf(block.text);
    let anchor = base;
    for (let n = 2; used.has(anchor); n++) anchor = `${base}-${n}`;
    used.add(anchor);
    anchors.set(index, anchor);
  });
  return anchors;
}

// Fiche « Article » lue par Google ; l'éditeur est l'entreprise, déclarée par businessJsonLd
export function adviceArticleJsonLd(article: AdviceArticle) {
  const url = absoluteUrl(adviceHref(article.slug));
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    "@id": `${url}#article`,
    headline: article.title,
    description: article.excerpt,
    ...(article.cover_image_url ? { image: absoluteUrl(article.cover_image_url) } : {}),
    ...(isoDay(article.published_at) ? { datePublished: isoDay(article.published_at) } : {}),
    ...(isoDay(article.updated_at) ? { dateModified: isoDay(article.updated_at) } : {}),
    inLanguage: "fr-FR",
    mainEntityOfPage: url,
    author: { "@type": "Organization", name: SITE_NAME, url: `${SITE_URL}/` },
    publisher: { "@id": `${SITE_URL}/#entreprise` },
  };
}

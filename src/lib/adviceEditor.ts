// Logique de l'éditeur de conseils de l'admin, sans interface : création, déplacement et nettoyage des blocs.
// Chaque bloc édité porte une clé locale (jamais envoyée au back) pour que React garde le bon champ à la bonne place
// quand on déplace ou supprime un bloc.

import type { AdviceBlock, AdviceBlockType } from "@/lib/advice";

export type EditableBlock = AdviceBlock & { key: string };

export const BLOCK_TYPES: { type: AdviceBlockType; label: string; hint: string }[] = [
  { type: "heading", label: "Titre", hint: "Titre de section ou sous-titre" },
  { type: "paragraph", label: "Texte", hint: "Un paragraphe" },
  { type: "image", label: "Image", hint: "Une photo avec sa légende" },
  { type: "list", label: "Liste", hint: "À puces ou numérotée" },
  { type: "tip", label: "Astuce", hint: "Un encadré mis en valeur" },
];

export const blockLabel = (type: AdviceBlockType) => BLOCK_TYPES.find((entry) => entry.type === type)?.label ?? type;

let counter = 0;
const nextKey = () => `block-${Date.now().toString(36)}-${(counter++).toString(36)}`;

export function createBlock(type: AdviceBlockType): EditableBlock {
  const key = nextKey();
  switch (type) {
    case "heading":
      return { key, type, level: 2, text: "" };
    case "paragraph":
      return { key, type, text: "" };
    case "image":
      return { key, type, url: "", alt: "", caption: "" };
    case "list":
      return { key, type, ordered: false, items: [""] };
    case "tip":
      return { key, type, title: "", text: "" };
  }
}

export const withKeys = (blocks: readonly AdviceBlock[]): EditableBlock[] => blocks.map((block) => ({ ...block, key: nextKey() }));

export function withoutKeys(blocks: readonly EditableBlock[]): AdviceBlock[] {
  return blocks.map((block) => {
    const { key: _key, ...rest } = block;
    void _key;
    return rest as AdviceBlock;
  });
}

// Un bloc sans rien d'écrit : le back l'ignore à l'enregistrement
export function isBlockEmpty(block: AdviceBlock): boolean {
  switch (block.type) {
    case "image":
      return block.url.trim() === "";
    case "list":
      return block.items.every((item) => item.trim() === "");
    default:
      return block.text.trim() === "";
  }
}

// Ce qui part au back : sans clés, sans blocs vides, texte rogné. Le back refait la même vérification.
export function cleanBlocks(blocks: readonly EditableBlock[]): AdviceBlock[] {
  return withoutKeys(blocks)
    .filter((block) => !isBlockEmpty(block))
    .map((block) => {
      switch (block.type) {
        case "heading":
        case "paragraph":
          return { ...block, text: block.text.trim() };
        case "tip":
          return { ...block, title: block.title.trim(), text: block.text.trim() };
        case "image":
          return { ...block, url: block.url.trim(), alt: block.alt.trim(), caption: block.caption.trim() };
        case "list":
          return { ...block, items: block.items.map((item) => item.trim()).filter(Boolean) };
      }
    });
}

export function moveBlock<T>(items: readonly T[], from: number, to: number): T[] {
  if (to < 0 || to >= items.length || from === to) return [...items];
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

export function insertBlock<T>(items: readonly T[], index: number, item: T): T[] {
  const next = [...items];
  next.splice(Math.max(0, Math.min(index, next.length)), 0, item);
  return next;
}

// Ce que l'éditeur recommande avant de publier (jamais bloquant)
export function publishAdvice(draft: { excerpt: string; cover_image_url: string | null; category: string; blocks: readonly AdviceBlock[] }): string[] {
  const missing: string[] = [];
  if (draft.blocks.length === 0) missing.push("Ajoutez au moins un bloc de contenu.");
  if (!draft.excerpt.trim()) missing.push("Un résumé court s'affiche sur la carte et dans Google.");
  if (!draft.cover_image_url) missing.push("Une image de couverture rend la carte plus attirante.");
  if (!draft.category.trim()) missing.push("Sans thème, le conseil n'apparaît dans aucun filtre.");
  return missing;
}

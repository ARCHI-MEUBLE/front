import Link from "next/link";
import { Lightbulb } from "lucide-react";
import { headingAnchors, parseInline, type AdviceBlock } from "@/lib/advice";

// Texte d'un paragraphe : **gras** et [liens] rendus en éléments React, jamais en HTML brut
export function InlineText({ text }: { text: string }) {
  return (
    <>
      {parseInline(text).map((token, index) => {
        if (token.kind === "bold") return <strong key={index} className="font-semibold text-black">{token.text}</strong>;
        if (token.kind !== "link") return token.text;
        const className = "text-am-navy underline decoration-am-navy/40 underline-offset-4 hover:decoration-am-navy";
        return token.href.startsWith("/") ? (
          <Link key={index} href={token.href} className={className}>{token.text}</Link>
        ) : (
          <a key={index} href={token.href} target="_blank" rel="noopener noreferrer" className={className}>{token.text}</a>
        );
      })}
    </>
  );
}

// Les retours à la ligne d'un paragraphe saisis par l'admin sont conservés
function Lines({ text }: { text: string }) {
  return (
    <>
      {text.split("\n").map((line, index) => (
        <span key={index}>
          {index > 0 && <br />}
          <InlineText text={line} />
        </span>
      ))}
    </>
  );
}

function Block({ block, anchor }: { block: AdviceBlock; anchor?: string }) {
  switch (block.type) {
    case "heading":
      return block.level === 2 ? (
        <h2 id={anchor} className="m-0 mt-[1.6em] scroll-mt-28 text-heading text-black">{block.text}</h2>
      ) : (
        <h3 className="m-0 mt-[1.2em] text-subheading text-black">{block.text}</h3>
      );
    case "paragraph":
      return <p className="m-0 text-[18px] leading-[1.7] text-black/85"><Lines text={block.text} /></p>;
    case "list": {
      const List = block.ordered ? "ol" : "ul";
      return (
        <List className={`m-0 flex flex-col gap-2.5 pl-6 text-[18px] leading-[1.6] text-black/85 ${block.ordered ? "list-decimal" : "list-disc"} marker:text-am-navy`}>
          {block.items.map((item, index) => (
            <li key={index} className="pl-1"><InlineText text={item} /></li>
          ))}
        </List>
      );
    }
    case "tip":
      return (
        <aside className="flex gap-4 rounded-2xl bg-am-mist/25 p-[clamp(20px,3vw,32px)]">
          <Lightbulb aria-hidden="true" className="mt-1 h-6 w-6 shrink-0 text-am-navy" />
          <div className="flex flex-col gap-2">
            <p className="m-0 text-card-title text-black">{block.title || "Astuce du menuisier"}</p>
            <p className="m-0 text-[17px] leading-[1.6] text-black/85"><Lines text={block.text} /></p>
          </div>
        </aside>
      );
    case "image":
      return (
        <figure className="m-0 flex flex-col gap-3">
          {/* Taille d'origine inconnue (photo envoyée par l'admin) : proportions gardées, hauteur plafonnée pour qu'une photo verticale ne remplisse pas l'écran */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={block.url} alt={block.alt} loading="lazy" decoding="async" className="h-auto max-h-[680px] w-full rounded bg-am-mist/25 object-contain" />
          {block.caption && <figcaption className="eyebrow text-black/70">{block.caption}</figcaption>}
        </figure>
      );
  }
}

// Corps d'un article. Les titres de section reçoivent une ancre (id) pour le sommaire.
export function AdviceBlocks({ blocks }: { blocks: readonly AdviceBlock[] }) {
  const anchors = headingAnchors(blocks);
  return (
    <div className="flex flex-col gap-[1.4em]">
      {blocks.map((block, index) => (
        <Block key={index} block={block} anchor={anchors.get(index)} />
      ))}
    </div>
  );
}

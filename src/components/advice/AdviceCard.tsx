import Link from "next/link";
import { Lightbulb } from "lucide-react";
import { adviceHref, type AdviceSummary } from "@/lib/advice";

// Carte d'un conseil dans la liste et sous un article
export function AdviceCard({ article }: { article: AdviceSummary }) {
  const meta = [article.category, `${article.reading_minutes} min de lecture`].filter(Boolean).join(" · ");
  return (
    <Link href={adviceHref(article.slug)} className="group flex flex-col gap-4">
      <div className="relative overflow-hidden rounded bg-am-mist/25" style={{ aspectRatio: "3/2" }}>
        {article.cover_image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={article.cover_image_url}
            alt={article.cover_image_alt}
            loading="lazy"
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-am-navy/40">
            <Lightbulb aria-hidden="true" className="h-10 w-10" />
          </div>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <span className="eyebrow text-black/70">{meta}</span>
        <h3 className="m-0 text-card-title text-black decoration-black/40 underline-offset-4 group-hover:underline">{article.title}</h3>
        {article.excerpt && <p className="m-0 line-clamp-3 text-[15px] leading-[1.55] text-black/75">{article.excerpt}</p>}
      </div>
    </Link>
  );
}

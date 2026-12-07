import { useEffect, useState, type ReactNode } from "react";
import type { GetServerSideProps } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Seo } from "@/components/Seo";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { AdviceBlocks } from "@/components/advice/AdviceBlocks";
import { AdviceCard } from "@/components/advice/AdviceCard";
import { AdviceCta } from "@/components/advice/AdviceCta";
import { EmptyState } from "@/components/shared/EmptyState";
import { HOME_SECTION, HOME_SECTION_NO_TOP } from "@/components/home/homeLayout";
import { PUBLIC_PAGE_CACHE, fetchBackend } from "@/lib/backendServer";
import { breadcrumbJsonLd } from "@/lib/seo";
import {
  adviceArticleJsonLd,
  adviceHref,
  formatAdviceDate,
  headingAnchors,
  plainInline,
  relatedAdvice,
  type AdviceArticle,
  type AdviceSummary,
} from "@/lib/advice";

interface AdviceArticlePageProps {
  // Lu par le serveur : l'article arrive complet chez Google et dans les aperçus de partage.
  // null si le backend n'a pas répondu à temps : chargé dans le navigateur.
  initialArticle: AdviceArticle | null;
  initialRelated: AdviceSummary[];
  slug: string;
}

export const getServerSideProps: GetServerSideProps<AdviceArticlePageProps> = async ({ params, res }) => {
  const slug = typeof params?.slug === "string" ? params.slug : "";
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 100) return { notFound: true };
  const [articleResult, listResult] = await Promise.all([
    fetchBackend(`/backend/api/advice.php?slug=${encodeURIComponent(slug)}`),
    fetchBackend("/backend/api/advice.php"),
  ]);
  // Conseil dépublié ou supprimé : vraie 404, Google le retire de son index
  if (articleResult.status === "not-found") return { notFound: true };
  const initialArticle = articleResult.status === "ok" ? ((articleResult.data as { article?: AdviceArticle }).article ?? null) : null;
  const list = listResult.status === "ok" ? (listResult.data as { articles?: AdviceSummary[] }).articles : null;
  if (initialArticle) res.setHeader("Cache-Control", PUBLIC_PAGE_CACHE);
  return { props: { initialArticle, initialRelated: initialArticle ? relatedAdvice(list ?? [], initialArticle) : [], slug } };
};

export default function AdviceArticlePage({ initialArticle, initialRelated, slug }: AdviceArticlePageProps) {
  const [article, setArticle] = useState<AdviceArticle | null>(initialArticle);
  const [related, setRelated] = useState<AdviceSummary[]>(initialRelated);
  const [isLoading, setIsLoading] = useState(!initialArticle);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (initialArticle && initialArticle.slug === slug) {
      setArticle(initialArticle);
      setRelated(initialRelated);
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    setLoadFailed(false);
    fetch(`/backend/api/advice.php?slug=${encodeURIComponent(slug)}`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((data: { article?: AdviceArticle }) => !cancelled && setArticle(data.article ?? null))
      .catch(() => !cancelled && setLoadFailed(true))
      .finally(() => !cancelled && setIsLoading(false));
    return () => {
      cancelled = true;
    };
  }, [initialArticle, initialRelated, slug, reloadKey]);

  const shell = (children: ReactNode, seo?: ReactNode) => (
    <div className="flex min-h-screen flex-col bg-am-paper text-black">
      {seo}
      <Header />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  );

  if (!article) {
    return shell(
      <section className={HOME_SECTION} style={{ paddingTop: "clamp(40px,7vw,96px)" }}>
        {isLoading ? (
          <div aria-busy="true" className="mx-auto flex max-w-[820px] flex-col gap-4">
            <div className="h-5 w-1/4 animate-pulse rounded bg-am-mist/25" />
            <div className="h-16 w-full animate-pulse rounded bg-am-mist/25" />
            <div className="h-64 w-full animate-pulse rounded bg-am-mist/25" />
          </div>
        ) : (
          <EmptyState
            title={loadFailed ? "Ce conseil est momentanément indisponible" : "Ce conseil n'existe plus"}
            text="Retrouvez tous nos autres conseils."
            primary={loadFailed ? { label: "Réessayer", onClick: () => setReloadKey((key) => key + 1) } : { label: "Tous les conseils", href: "/conseils" }}
            secondary={loadFailed ? { label: "Tous les conseils", href: "/conseils" } : undefined}
          />
        )}
      </section>,
      <Seo title="Conseil — ArchiMeuble" description="Conseils de menuisier d'ArchiMeuble." noindex />
    );
  }

  const anchors = headingAnchors(article.content);
  const outline = article.content.flatMap((block, index) => (anchors.has(index) && block.type === "heading" ? [{ id: anchors.get(index)!, text: block.text }] : []));
  const date = formatAdviceDate(article.published_at);
  const meta = [article.category, date, `${article.reading_minutes} min de lecture`].filter(Boolean).join(" · ");
  const path = adviceHref(article.slug);

  return shell(
    <>
      <article className={HOME_SECTION_NO_TOP} style={{ paddingTop: "clamp(32px,5vw,64px)" }}>
        <div className="mx-auto max-w-[1100px]">
          <Link href="/conseils" className="inline-flex items-center gap-2 text-[15px] text-black/75 hover:text-black">
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            Tous les conseils
          </Link>

          <header className="mt-8 flex max-w-[880px] flex-col gap-5">
            <p className="m-0 eyebrow-lg text-black/70">{meta}</p>
            <h1 className="m-0 text-title text-black">{article.title}</h1>
            {article.excerpt && <p className="m-0 text-lead text-black/85">{article.excerpt}</p>}
          </header>

          {article.cover_image_url && (
            <figure className="mb-0 mt-[clamp(32px,5vw,56px)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={article.cover_image_url}
                alt={article.cover_image_alt}
                decoding="async"
                className="max-h-[640px] w-full rounded bg-am-mist/25 object-cover"
                style={{ aspectRatio: "16/9" }}
              />
            </figure>
          )}

          <div className="mt-[clamp(32px,5vw,64px)] grid gap-x-16 gap-y-10 lg:grid-cols-[220px_minmax(0,1fr)]">
            {outline.length >= 3 ? (
              <nav aria-label="Sommaire" className="lg:sticky lg:top-28 lg:self-start">
                <p className="m-0 mb-3 eyebrow-lg text-black/70">Sommaire</p>
                <ol className="m-0 flex list-none flex-col gap-2 border-l border-black/15 p-0">
                  {outline.map((item) => (
                    <li key={item.id}>
                      <a href={`#${item.id}`} className="-ml-px block border-l border-transparent py-0.5 pl-4 text-[15px] leading-snug text-black/75 hover:border-black hover:text-black">
                        {plainInline(item.text)}
                      </a>
                    </li>
                  ))}
                </ol>
              </nav>
            ) : (
              <div className="hidden lg:block" />
            )}
            <div className="max-w-[720px] [&>div>:first-child]:mt-0">
              <AdviceBlocks blocks={article.content} />
            </div>
          </div>
        </div>
      </article>

      <AdviceCta />

      {related.length > 0 && (
        <section aria-labelledby="advice-related" className={HOME_SECTION}>
          <h2 id="advice-related" className="m-0 mb-8 text-subheading text-black">À lire aussi</h2>
          <div className="grid grid-cols-1 gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((item) => (
              <AdviceCard key={item.id} article={item} />
            ))}
          </div>
        </section>
      )}
    </>,
    <Seo
      title={`${article.title} — Conseils ArchiMeuble`}
      description={article.excerpt || `${article.title} : un conseil de menuisier d'ArchiMeuble, atelier à Lille.`}
      path={path}
      image={article.cover_image_url}
      jsonLd={[
        adviceArticleJsonLd(article),
        breadcrumbJsonLd([
          { name: "Accueil", path: "/" },
          { name: "Conseils", path: "/conseils" },
          { name: article.title, path },
        ]),
      ]}
    />
  );
}

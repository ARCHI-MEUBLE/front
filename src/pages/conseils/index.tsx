import { useEffect, useMemo, useState } from "react";
import type { GetServerSideProps } from "next";
import { Search } from "lucide-react";
import { Seo } from "@/components/Seo";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { AdviceCard } from "@/components/advice/AdviceCard";
import { EmptyState } from "@/components/shared/EmptyState";
import { ContactUniqueSection } from "@/components/shared/ContactUniqueSection";
import { HOME_PILL_OUTLINE, HOME_SECTION_NO_TOP } from "@/components/home/homeLayout";
import { PUBLIC_PAGE_CACHE, fetchBackend } from "@/lib/backendServer";
import { adviceCategories, filterAdvice, type AdviceSummary } from "@/lib/advice";

// Articles montrés d'abord, puis par tranche : la page reste légère quand les conseils se comptent par dizaines
const PAGE_SIZE = 9;

interface AdvicePageProps {
  // Lus par le serveur : les conseils arrivent dans la page, lisibles par Google.
  // null si le backend n'a pas répondu à temps : chargement dans le navigateur.
  initialArticles: AdviceSummary[] | null;
}

export const getServerSideProps: GetServerSideProps<AdvicePageProps> = async ({ res }) => {
  const result = await fetchBackend("/backend/api/advice.php");
  const articles = result.status === "ok" ? (result.data as { articles?: unknown }).articles : null;
  const initialArticles = Array.isArray(articles) ? (articles as AdviceSummary[]) : null;
  if (initialArticles) res.setHeader("Cache-Control", PUBLIC_PAGE_CACHE);
  return { props: { initialArticles } };
};

export default function AdvicePage({ initialArticles }: AdvicePageProps) {
  const [articles, setArticles] = useState<AdviceSummary[]>(initialArticles ?? []);
  const [isLoading, setIsLoading] = useState(!initialArticles);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  const [visible, setVisible] = useState(PAGE_SIZE);

  useEffect(() => {
    if (initialArticles && reloadKey === 0) return;
    let cancelled = false;
    setIsLoading(true);
    fetch("/backend/api/advice.php")
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((data: { articles?: AdviceSummary[] }) => {
        if (cancelled) return;
        setArticles(data.articles ?? []);
        setLoadFailed(false);
      })
      .catch(() => !cancelled && setLoadFailed(true))
      .finally(() => !cancelled && setIsLoading(false));
    return () => {
      cancelled = true;
    };
  }, [initialArticles, reloadKey]);

  const categories = useMemo(() => adviceCategories(articles), [articles]);
  const filtered = useMemo(() => filterAdvice(articles, { category, query }), [articles, category, query]);
  const shown = filtered.slice(0, visible);
  const isFiltering = category !== "" || query.trim() !== "";

  const resetFilters = () => {
    setCategory("");
    setQuery("");
    setVisible(PAGE_SIZE);
  };

  return (
    <div className="flex min-h-screen flex-col bg-am-paper text-black">
      <Seo
        title="Conseils de menuisier : entretien, matériaux, aménagement — ArchiMeuble"
        description="Les conseils de notre atelier lillois : choisir ses matériaux, entretenir ses meubles en bois, bien préparer un projet de meuble sur mesure."
      />
      <Header />
      <main className="flex-1">
        <section aria-labelledby="advice-title" className={HOME_SECTION_NO_TOP} style={{ paddingTop: "clamp(40px,7vw,96px)" }}>
          <h1 id="advice-title" className="m-0 max-w-[14ch] text-display text-black">
            Nos conseils de <span className="am-highlight">menuisier</span>
          </h1>
          <p className="mb-0 mt-6 max-w-[52ch] text-lead text-black/85">
            Matériaux, entretien, mesures, aménagement : ce que nous expliquons à nos clients à l&apos;atelier, écrit pour que vous puissiez y revenir.
          </p>
        </section>

        <section aria-labelledby="advice-list" className={HOME_SECTION_NO_TOP} style={{ paddingTop: "clamp(48px,7vw,96px)" }}>
          <h2 id="advice-list" className="sr-only">Tous les conseils</h2>
          {articles.length > 0 && (
            <div className="sticky top-[68px] z-10 mb-8 flex flex-col gap-4 border-b border-black/15 bg-am-paper/95 py-4 backdrop-blur-md lg:flex-row lg:items-center lg:justify-between">
              {categories.length > 0 && (
                <div role="group" aria-label="Filtrer par thème" className="flex flex-wrap gap-2">
                  {["", ...categories].map((name) => {
                    const isActive = name === category;
                    return (
                      <button
                        key={name || "all"}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => {
                          setCategory(name);
                          setVisible(PAGE_SIZE);
                        }}
                        className={`min-h-10 rounded-full border px-3.5 py-2 text-[14px] ${
                          isActive ? "border-black bg-am-navy text-white" : "border-black/15 bg-white text-black"
                        }`}
                      >
                        {name || "Tous"}
                      </button>
                    );
                  })}
                </div>
              )}
              <label className="relative block w-full lg:max-w-[320px]">
                <span className="sr-only">Rechercher un conseil</span>
                <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-black/50" />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setVisible(PAGE_SIZE);
                  }}
                  placeholder="Rechercher un conseil"
                  className="min-h-10 w-full rounded-full border border-black/15 bg-white py-2 pl-10 pr-4 text-[15px] text-black placeholder:text-black/50"
                />
              </label>
            </div>
          )}

          {isLoading ? (
            <div className="grid grid-cols-1 gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="flex flex-col gap-3.5">
                  <div className="animate-pulse rounded bg-am-mist/25" style={{ aspectRatio: "3/2" }} />
                  <div className="h-5 w-2/3 animate-pulse rounded bg-am-mist/25" />
                </div>
              ))}
            </div>
          ) : loadFailed ? (
            <EmptyState
              title="Les conseils sont momentanément indisponibles"
              text="Le chargement a échoué. Réessayez dans un instant."
              primary={{ label: "Réessayer", onClick: () => setReloadKey((key) => key + 1) }}
              secondary={{ label: "Nous contacter", href: "/contact-request" }}
            />
          ) : articles.length === 0 ? (
            <EmptyState
              title="Les premiers conseils arrivent bientôt"
              text="Nous les écrivons au fil de nos chantiers. En attendant, découvrez nos réalisations ou posez-nous votre question."
              primary={{ label: "Voir nos réalisations", href: "/realisations" }}
              secondary={{ label: "Nous contacter", href: "/contact-request" }}
            />
          ) : filtered.length === 0 ? (
            <EmptyState
              title="Aucun conseil ne correspond"
              text="Essayez un autre mot ou affichez tous les thèmes."
              primary={{ label: "Tout afficher", onClick: resetFilters }}
            />
          ) : (
            <>
              <p className="sr-only" role="status">
                {isFiltering ? `${filtered.length} conseil${filtered.length > 1 ? "s" : ""} trouvé${filtered.length > 1 ? "s" : ""}` : ""}
              </p>
              <div className="grid grid-cols-1 gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
                {shown.map((article) => (
                  <AdviceCard key={article.id} article={article} />
                ))}
              </div>
              {filtered.length > shown.length && (
                <div className="mt-12 flex justify-center">
                  <button type="button" onClick={() => setVisible((count) => count + PAGE_SIZE)} className={HOME_PILL_OUTLINE}>
                    Afficher plus de conseils
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        <ContactUniqueSection />
      </main>
      <Footer />
    </div>
  );
}

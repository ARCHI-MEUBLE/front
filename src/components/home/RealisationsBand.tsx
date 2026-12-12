import Link from "next/link";
import { HOME_MONO, HOME_SECTION_COMPACT } from "@/components/home/homeLayout";
import type { RealisationData } from "@/components/realisations/RealisationCard";

// Nombre de projets montrés dans le bandeau : les coups de cœur d'abord, puis les plus récents (ordre du backend)
export const HOME_REALISATIONS_COUNT = 8;

// Les projets qui ont au moins une photo, coups de cœur en tête. `sort` est stable : l'ordre du backend est conservé
// à l'intérieur de chaque groupe.
export function pickHomeRealisations(realisations: RealisationData[]): RealisationData[] {
  return realisations
    .filter((realisation) => (realisation.images?.length ?? 0) > 0)
    .sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)))
    .slice(0, HOME_REALISATIONS_COUNT);
}

function projectYear(dateProjet: string): string {
  const parsed = new Date(dateProjet);
  return isNaN(parsed.getTime()) ? dateProjet : String(parsed.getFullYear());
}

// `realisations` : null si le backend n'a pas répondu. Sans projet à montrer, la section n'apparaît pas : un bandeau
// vide ou « bientôt » sur l'accueil ferait l'effet inverse de la preuve recherchée.
export function RealisationsBand({ realisations }: { realisations: RealisationData[] | null }) {
  if (!realisations || realisations.length === 0) return null;

  return (
    <section id="realisations" aria-labelledby="realisations-title" className={HOME_SECTION_COMPACT}>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <h2 id="realisations-title" className="m-0 text-title text-black">Déjà posé chez eux.</h2>
        <Link href="/realisations" className="text-[16px] text-black underline decoration-black/30 underline-offset-4 hover:decoration-black">
          Toutes les réalisations →
        </Link>
      </div>

      {/* Bandeau qui défile à l'horizontale, par à-coups, jusqu'au bord de l'écran sur téléphone */}
      <ul
        className="m-0 -mx-[clamp(20px,4vw,48px)] flex list-none snap-x snap-mandatory gap-4 overflow-x-auto px-[clamp(20px,4vw,48px)] pb-4"
        aria-label="Réalisations récentes"
      >
        {realisations.map((realisation) => (
          <li key={realisation.id} className="w-[min(78vw,320px)] flex-none snap-start">
            <Link href={`/realisations/${realisation.id}`} className="group flex flex-col gap-3.5">
              <span className="relative block overflow-hidden rounded bg-am-mist/25" style={{ aspectRatio: "4/5" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={realisation.images?.[0]?.image_url}
                  alt={realisation.images?.[0]?.legende || `${realisation.titre}, réalisation ArchiMeuble à ${realisation.lieu}`}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none"
                />
              </span>
              <span className="flex flex-col gap-1">
                <span className="text-card-title text-black group-hover:underline group-hover:underline-offset-4">{realisation.titre}</span>
                <span className={HOME_MONO}>
                  {realisation.lieu} · {projectYear(realisation.date_projet)}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

import Link from "next/link";

export type RealisationImage = { id: number; image_url: string; legende?: string; ordre: number };

export type RealisationData = {
  id: number;
  titre: string;
  images?: RealisationImage[];
  date_projet: string;
  lieu: string;
  categorie: string;
  description?: string | null;
  dimensions?: string | null;
  materiaux?: string | null;
  finition?: string | null;
  poignees?: string | null;
  amenagements?: string | null;
  duree_fabrication?: string | null;
  featured?: boolean;
};

// Vignette de la galerie : la photo principale et le titre. Le descriptif complet (photos, lieu, dimensions,
// description) est sur la page du projet, ouverte au clic sur toute la vignette.
export function RealisationCard({ realisation }: { realisation: RealisationData }) {
  const cover = [...(realisation.images ?? [])].sort((a, b) => a.ordre - b.ordre)[0];
  const place = realisation.lieu ? ` à ${realisation.lieu}` : "";

  return (
    <Link href={`/realisations/${realisation.id}`} className="group m-0 flex flex-col gap-3.5">
      <div className="relative overflow-hidden rounded bg-am-mist/25" style={{ aspectRatio: "4/5" }}>
        {cover && (
          // eslint-disable-next-line @next/next/no-img-element -- photos du backend, tailles inconnues
          <img
            src={cover.image_url}
            alt={`${realisation.titre}, réalisation ArchiMeuble${place}`}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
        )}
        {realisation.featured && (
          <div className="pointer-events-none absolute left-3 top-3 z-10 rounded-full bg-am-navy px-3 py-1 text-xs font-medium text-am-mist">
            Coup de cœur
          </div>
        )}
      </div>
      <span className="text-card-title text-black underline-offset-4 group-hover:underline">{realisation.titre}</span>
    </Link>
  );
}

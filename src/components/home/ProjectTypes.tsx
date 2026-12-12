import Image from "next/image";
import Link from "next/link";
import { HOME_SECTION_COMPACT } from "@/components/home/homeLayout";
import { groupModelsByCategory, toModelCardData } from "@/components/models/modelGroups";
import type { Category, FurnitureModel } from "@/lib/apiClient";

export interface ProjectTile {
  slug: string;
  name: string;
  image: string | null;
}

// Photos de l'atelier pour les catégories courantes, quand l'admin n'a pas donné d'image à la catégorie
const WORKSHOP_PHOTOS: Record<string, string> = {
  dressing: "/images/accueil image/dressing.jpg",
  bibliotheque: "/images/accueil image/biblio.jpg",
  "meuble-tv": "/images/accueil image/meubletv.jpg",
  "sous-escalier": "/images/accueil image/meublesousescalier.jpg",
  bureau: "/images/accueil image/bureau.jpg",
  buffet: "/images/accueil image/buffet.jpg",
};

// Une tuile par catégorie du carrousel de /models qui a au moins un modèle, dans le même ordre et sous le même nom :
// un type sans modèle n'apparaît pas. « Autres » (modèles sans catégorie reconnue) n'est pas un type de projet.
// Image : celle de la catégorie dans l'admin, sinon la photo de l'atelier, sinon la photo d'un de ses modèles.
export function buildProjectTiles(models: FurnitureModel[], categories: Category[]): ProjectTile[] {
  return groupModelsByCategory(models.map(toModelCardData), categories)
    .filter((group) => group.models.length > 0 && group.slug !== "autres")
    .map((group) => ({
      slug: group.slug,
      name: group.label,
      image:
        categories.find((category) => category.slug === group.slug)?.image_url ||
        WORKSHOP_PHOTOS[group.slug] ||
        group.models.find((model) => model.imagePath)?.imagePath ||
        null,
    }));
}

// `tiles` : null si le backend n'a pas répondu ; la section renvoie alors vers tous les modèles
export function ProjectTypes({ tiles }: { tiles: ProjectTile[] | null }) {
  return (
    <section id="projets" aria-labelledby="projets-title" className={HOME_SECTION_COMPACT}>
      <div className="mb-9 flex flex-wrap items-end justify-between gap-4">
        <h2 id="projets-title" className="m-0 text-title text-black">Que voulez-vous aménager ?</h2>
        <p className="m-0 max-w-[36ch] text-[17px] text-black/75">
          Choisissez un point de départ. Tout se règle ensuite : taille, colonnes, portes, tiroirs, teintes.
        </p>
      </div>
      {tiles && tiles.length > 0 ? (
        <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
          {tiles.map((tile) => (
            <li key={tile.slug}>
              {/* Ouvre le carrousel des modèles sur cette catégorie */}
              <Link
                href={`/models?category=${encodeURIComponent(tile.slug)}`}
                className="group relative block aspect-[4/3] overflow-hidden rounded-2xl border border-black/15 bg-am-mist/25 text-white"
              >
                {tile.image && (
                  <Image
                    src={tile.image}
                    alt=""
                    fill
                    // Les photos de l'atelier sont optimisées par Next ; celles de l'admin viennent du backend, comme
                    // sur les cartes des modèles
                    unoptimized={!tile.image.startsWith("/images/")}
                    sizes="(min-width: 1024px) 400px, (min-width: 640px) 50vw, 100vw"
                    className="object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none"
                  />
                )}
                <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-b from-transparent to-black/65 px-5 pb-[18px] pt-12">
                  <span className="text-card-title">{tile.name}</span>
                  <span className="text-[14px]">Dessiner en 3D →</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Link href="/models" className="text-[17px] font-semibold text-black underline underline-offset-4">
          Voir tous nos modèles →
        </Link>
      )}
    </section>
  );
}

import Image from "next/image";
import Link from "next/link";
import { HOME_SECTION } from "@/components/home/homeLayout";

// Les projets que l'atelier réalise, avec le slug de catégorie des modèles (/models?category=…)
const PROJECT_TYPES = [
  { slug: "dressing", name: "Dressing", image: "/images/accueil image/dressing.jpg" },
  { slug: "bibliotheque", name: "Bibliothèque", image: "/images/accueil image/biblio.jpg" },
  { slug: "meuble-tv", name: "Meuble TV", image: "/images/accueil image/meubletv.jpg" },
  { slug: "sous-escalier", name: "Sous l'escalier", image: "/images/accueil image/meublesousescalier.jpg" },
  { slug: "bureau", name: "Bureau", image: "/images/accueil image/bureau.jpg" },
  { slug: "buffet", name: "Buffet", image: "/images/accueil image/buffet.jpg" },
];

// Où mène une tuile : les modèles de sa catégorie s'il y en a, sinon la demande de devis (photo, idée), pour ne jamais
// arriver sur une liste vide. Catégories inconnues (backend injoignable) : la page des modèles.
export function projectLink(slug: string, modelCategories: string[] | null): { href: string; action: string } {
  if (!modelCategories) return { href: "/models", action: "Voir les modèles →" };
  if (modelCategories.includes(slug)) return { href: `/models?category=${slug}`, action: "Dessiner en 3D →" };
  return { href: "/demande-devis", action: "Demander un devis →" };
}

export function ProjectTypes({ modelCategories }: { modelCategories: string[] | null }) {
  return (
    <section id="projets" aria-labelledby="projets-title" className={HOME_SECTION}>
      <div className="mb-9 flex flex-wrap items-end justify-between gap-4">
        <h2 id="projets-title" className="m-0 text-title text-black">Que voulez-vous aménager ?</h2>
        <p className="m-0 max-w-[36ch] text-[17px] text-black/75">
          Choisissez un point de départ. Tout se règle ensuite : taille, colonnes, portes, tiroirs, teintes.
        </p>
      </div>
      <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
        {PROJECT_TYPES.map((project) => {
          const { href, action } = projectLink(project.slug, modelCategories);
          return (
            <li key={project.slug}>
              <Link
                href={href}
                className="group relative block aspect-[4/3] overflow-hidden rounded-2xl border border-black/15 bg-am-mist/25 text-white"
              >
                <Image
                  src={project.image}
                  alt=""
                  fill
                  sizes="(min-width: 1024px) 400px, (min-width: 640px) 50vw, 100vw"
                  className="object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none"
                />
                <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-b from-transparent to-black/65 px-5 pb-[18px] pt-12">
                  <span className="text-card-title">{project.name}</span>
                  <span className="text-[14px]">{action}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

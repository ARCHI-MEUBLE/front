import { memo, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import type { ModelCardData } from "@/components/models/ModelCard";

// Images du site (public/images) : redimensionnées et converties par l'optimiseur de Next, au lieu de télécharger des
// originaux de plusieurs Mo pour une carte de ~250 px. Les autres (uploads servis par le backend) restent telles quelles.
const isOptimizable = (src: string) => src.startsWith("/images/");

// Format commun de toutes les vignettes : les photos sont recadrées (object-cover, centrées) dans ce cadre, pour que
// la grille reste régulière quelles que soient les images d'origine. À aligner sur le format des futures photos.
export const MODEL_TILE_ASPECT = "6 / 5";
export const MODEL_TILE_RATIO = 6 / 5;

// Légende des cartes (≈ 190 à 450 px de large selon l'écran) : elle suit la largeur de la carte elle-même (container
// queries, la carte porte `@container`), pour que le nom tienne à toutes les tailles
const CAPTION = {
  radius: "rounded-[20px]",
  caption: "gap-3 px-4 pb-3.5 @min-[300px]:px-5 @min-[300px]:pb-4 @min-[400px]:px-6 @min-[400px]:pb-5",
  title: "text-[15px] @min-[300px]:text-[17px] @min-[400px]:text-[19px]",
  action: "text-[11px] @min-[300px]:text-[12px]",
  arrow: "h-8 w-8 @min-[300px]:h-9 @min-[300px]:w-9 @min-[400px]:h-10 @min-[400px]:w-10",
};

const IMAGE_CLASS =
  "object-cover object-center transition-transform duration-[600ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]";
const CARD_SIZES = "(max-width: 640px) 90vw, (max-width: 1024px) 45vw, 30vw";

// Photo d'une vignette, recadrée dans le format commun (mêmes réglages pour les cartes et les aperçus)
function TileImage({ model, sizes }: { model: ModelCardData; sizes: string }) {
  return model.imagePath ? (
    <Image src={model.imagePath} alt="" fill unoptimized={!isOptimizable(model.imagePath)} className={IMAGE_CLASS} sizes={sizes} />
  ) : (
    <div className="absolute inset-0 flex items-start justify-center pt-[18%]">
      <span className="eyebrow text-black/40">Visuel à venir</span>
    </div>
  );
}

// Vignette d'un modèle : photo plein cadre, assombrie en douceur vers le bas seulement, où s'écrivent le nom et
// « Configurer », avec une flèche ronde qui s'éclaire au survol. Pas de bandeau : la photo du meuble porte la vignette.
function ModelTile({
  model,
  showHoverImage = false,
  children,
}: {
  model: ModelCardData;
  // Monte l'image au survol (par-dessus la photo, visible au survol de la carte)
  showHoverImage?: boolean;
  children: (content: ReactNode, className: string) => ReactNode;
}) {
  const s = CAPTION;
  const content = (
    <>
      <TileImage model={model} sizes={CARD_SIZES} />
      {showHoverImage && model.hoverImagePath && (
        // Fondu vers l'image au survol ; même cadrage et même zoom que la photo, sous le bandeau
        <Image
          src={model.hoverImagePath}
          alt=""
          fill
          unoptimized={!isOptimizable(model.hoverImagePath)}
          className={`${IMAGE_CLASS} opacity-0 transition-[opacity,transform] group-hover:opacity-100`}
          sizes={CARD_SIZES}
        />
      )}
      {/* Voile du bas : assez sombre pour lire le texte blanc, sans couvrir le meuble */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[42%] bg-gradient-to-t from-[#1f2238]/80 via-[#1f2238]/30 to-transparent transition-opacity duration-300 group-hover:opacity-90"
      />
      <div className={`absolute inset-x-0 bottom-0 flex items-end justify-between ${s.caption}`}>
        <div className="min-w-0">
          {/* Nom trop long pour la carte : coupé par des points de suspension, complet au survol */}
          <h3
            title={model.name}
            className={`m-0 truncate font-medium leading-tight tracking-[-0.02em] text-white [text-shadow:0_1px_12px_rgba(0,0,0,0.25)] ${s.title}`}
          >
            {model.name}
          </h3>
          <span className={`mt-1 block font-medium uppercase tracking-[0.14em] text-white/75 ${s.action}`}>Configurer</span>
        </div>
        <span
          aria-hidden="true"
          className={`flex flex-none items-center justify-center rounded-full border border-white/50 bg-white/15 text-white backdrop-blur-sm transition-all duration-300 group-hover:border-white group-hover:bg-white group-hover:text-am-navy ${s.arrow}`}
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </span>
      </div>
    </>
  );
  return children(
    content,
    `@container group relative block overflow-hidden bg-[#e9e7e2] shadow-[0_10px_24px_-8px_rgba(31,34,56,0.35)] ${s.radius}`,
  );
}

// Carte des carrousels de la page modèles (ordinateur et tablette), au format commun MODEL_TILE_ASPECT.
// Au survol : l'image au survol du modèle apparaît en fondu (chargée au premier survol seulement, pour ne pas
// télécharger d'avance une seconde image par carte), et la carte grossit très légèrement pendant que ses voisines
// de la rangée (`group/row`, posé par ProductCarousel) rétrécissent très légèrement.
// Mémorisée : un pas du carrousel ne redessine que les cartes dont les props changent.
export const ModelCarouselCard = memo(function ModelCarouselCard({
  model,
  focusable = true,
}: {
  model: ModelCardData;
  focusable?: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  return (
    <ModelTile model={model} showHoverImage={hovered}>
      {(content, className) => (
        <Link
          href={`/configurator/${model.id}`}
          aria-label={`Configurer : ${model.name}`}
          tabIndex={focusable ? undefined : -1}
          onPointerEnter={() => setHovered(true)}
          onFocus={() => setHovered(true)}
          style={{ aspectRatio: MODEL_TILE_ASPECT }}
          className={`${className} transition-[scale] duration-300 ease-out group-has-[a:hover]/row:scale-[0.97] hover:!scale-[1.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-am-navy`}
        >
          {content}
        </Link>
      )}
    </ModelTile>
  );
});

// Vignette des aperçus (catégories précédente et suivante) : la photo seule, au format commun, ni cliquable ni
// focusable — seule la rangée centrale se navigue. La rangée d'aperçu la coupe et la fond (ProductCarousel).
export const ModelPreviewTile = memo(function ModelPreviewTile({ model }: { model: ModelCardData | null }) {
  return (
    <div className="relative overflow-hidden rounded-[14px] bg-[#e9e7e2]" style={{ aspectRatio: MODEL_TILE_ASPECT }}>
      {model && <TileImage model={model} sizes="(max-width: 1024px) 22vw, 15vw" />}
    </div>
  );
});

// Vignette de la liste des modèles sur téléphone : même vignette et même format (MODEL_TILE_ASPECT) que sur
// ordinateur, donc photo cadrée à l'identique ; sa hauteur est calculée par la liste pour que trois tiennent à l'écran.
export const ModelRowCard = memo(function ModelRowCard({
  model,
  height,
  focusable = true,
}: {
  model: ModelCardData;
  height: number;
  focusable?: boolean;
}) {
  return (
    <ModelTile model={model}>
      {(content, className) => (
        <Link
          href={`/configurator/${model.id}`}
          aria-label={`Configurer : ${model.name}`}
          tabIndex={focusable ? undefined : -1}
          style={{ height, width: Math.round(height * MODEL_TILE_RATIO) }}
          className={`${className} mx-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-am-navy`}
        >
          {content}
        </Link>
      )}
    </ModelTile>
  );
});

import Link from "next/link";
import { HOME_MONO, HOME_SECTION_COMPACT } from "@/components/home/homeLayout";
import { TESTIMONIALS, avatarUrl } from "@/components/home/homeData";
import { RatingStars } from "@/components/shared/RatingStars";
import { useSiteRating } from "@/hooks/useSiteRating";
import { formatRating } from "@/lib/rating";

// Trois avis qui répondent aux craintes d'un projet sur mesure : le rendu, le suivi, l'ajustement à la pièce.
// Les autres sont sur /avis.
const FEATURED = ["Marie-Claire D.", "Nicolas V.", "Élodie F."];

export function TestimonialsSection() {
  const average = useSiteRating();
  const featured = TESTIMONIALS.filter((testimonial) => FEATURED.includes(testimonial.name));

  return (
    <section id="avis" aria-labelledby="avis-title" className={HOME_SECTION_COMPACT}>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-4">
          <h2 id="avis-title" className="m-0 text-title text-black">Ils l&apos;ont fait faire.</h2>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-[28px] font-semibold leading-none tracking-[-0.04em] text-black">{formatRating(average)}</span>
            <RatingStars rating={average} size={24} />
            <span className={HOME_MONO}>Avis clients de la métropole lilloise</span>
          </div>
        </div>
        <Link href="/avis" className="text-[16px] text-black underline decoration-black/30 underline-offset-4 hover:decoration-black">
          Tous les avis →
        </Link>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {featured.map((testimonial) => (
          <figure key={testimonial.name} className="m-0 flex flex-col gap-5 rounded-2xl border border-black/[0.12] bg-white p-6">
            <span role="img" aria-label={`${testimonial.rating} étoiles sur 5`} className="text-[18px] tracking-[2px] text-am-wine">
              {"★".repeat(testimonial.rating)}
              <span className="text-black/15">{"★".repeat(5 - testimonial.rating)}</span>
            </span>
            <blockquote className="m-0 text-[17px] leading-[1.55] text-black/80">{testimonial.quote}</blockquote>
            <figcaption className="mt-auto flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={avatarUrl(testimonial.name, testimonial.avatarParams)}
                alt=""
                width={44}
                height={44}
                loading="lazy"
                className="block h-11 w-11 flex-none rounded-full border border-black/15 bg-am-mist/25"
              />
              <span>
                <span className="block text-[16px] font-medium text-black">{testimonial.name}</span>
                <span className="block font-mono text-[12px] text-black/70">{testimonial.city}</span>
              </span>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

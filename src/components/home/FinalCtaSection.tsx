import Link from "next/link";
import { HOME_SECTION_COMPACT } from "@/components/home/homeLayout";

export function FinalCtaSection() {
  return (
    <section aria-labelledby="cta-title" className={HOME_SECTION_COMPACT}>
      <div className="flex flex-col gap-8 rounded-[20px] bg-black p-[clamp(32px,6vw,80px)] text-white">
        <h2 id="cta-title" className="m-0 max-w-[14ch] text-display text-white">
          Mesurez votre mur. On s&apos;occupe du reste.
        </h2>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2.5">
            <Link
              href="/models"
              className="inline-flex min-h-[52px] items-center justify-center rounded-full bg-am-mist px-7 py-4 text-[16px] font-medium text-black transition-transform duration-200 hover:-translate-y-0.5"
            >
              Dessiner mon meuble →
            </Link>
            <Link
              href="/demande-devis"
              className="inline-flex min-h-[52px] items-center justify-center rounded-full border border-white/60 px-7 py-4 text-[16px] text-white transition-colors duration-200 hover:bg-white/10"
            >
              Demander un devis
            </Link>
          </div>
          <a href="tel:+33601062867" className="border-b border-white py-1 font-mono text-[15px] text-white">
            06 01 06 28 67
          </a>
        </div>
      </div>
    </section>
  );
}

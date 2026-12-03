import Link from "next/link";
import { HOME_SECTION } from "@/components/home/homeLayout";

export function FinalCtaSection() {
  return (
    <section aria-labelledby="cta-title" className={HOME_SECTION}>
      <div className="flex flex-col gap-10 rounded-[20px] border border-black bg-am-wine p-[clamp(32px,6vw,80px)]">
        <h2 id="cta-title" className="m-0 max-w-[13ch] text-display-xl text-white">
          Prêt à créer votre meuble unique ?
        </h2>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/demande-devis"
              className="inline-flex min-h-[52px] items-center justify-center rounded-full border border-black bg-am-mist px-7 py-4 text-[16px] font-medium text-black transition-transform duration-200 hover:-translate-y-0.5"
            >
              Commencer maintenant →
            </Link>
            {/* Même destination que le bouton du bandeau d'accueil : le configurateur part d'un modèle choisi sur /models */}
            <Link
              href="/models"
              className="inline-flex min-h-[52px] items-center justify-center rounded-full border border-white/70 px-7 py-4 text-[16px] font-medium text-white transition-colors duration-200 hover:bg-white/10"
            >
              Configurer mon meuble →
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

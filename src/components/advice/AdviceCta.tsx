import Link from "next/link";
import { HOME_PILL_DARK, HOME_PILL_OUTLINE, HOME_SECTION } from "@/components/home/homeLayout";

// Bas d'article : du conseil au projet
export function AdviceCta() {
  return (
    <section aria-labelledby="advice-cta-title" className={HOME_SECTION}>
      <div
        className="flex flex-col items-start gap-8 rounded-[20px] bg-am-mist/25 lg:flex-row lg:items-end lg:justify-between"
        style={{ padding: "clamp(28px,5vw,64px)" }}
      >
        <div className="flex flex-col gap-4">
          <h2 id="advice-cta-title" className="m-0 text-heading text-black">
            Un projet de meuble sur mesure ?
          </h2>
          <p className="m-0 max-w-[46ch] text-lead text-black/85">
            Choisissez un modèle et ajustez-le en 3D, ou parlez-en à Gauthier : il vous conseille à l&apos;atelier, à Lille.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href="/models" className={HOME_PILL_DARK}>
            Configurer mon meuble
          </Link>
          <Link href="/demande-devis" className={HOME_PILL_OUTLINE}>
            Demander un devis
          </Link>
        </div>
      </div>
    </section>
  );
}

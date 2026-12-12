import { HOME_BODY, HOME_SECTION_NO_TOP } from "@/components/home/homeLayout";

export function RealisationsHero() {
  return (
    <section
      aria-labelledby="real-title"
      className={HOME_SECTION_NO_TOP}
      style={{ paddingTop: "clamp(24px,3.5vw,56px)" }}
    >
      <div className="grid grid-cols-1 items-end gap-x-[clamp(32px,5vw,80px)] gap-y-3 lg:grid-cols-[1.2fr_1fr]">
        <h1 id="real-title" className="m-0 text-heading text-black">
          Nos réalisations <span className="am-highlight">sur mesure</span>
        </h1>
        <p className={`m-0 max-w-[52ch] text-[15px] leading-[1.5] sm:text-[17px] ${HOME_BODY}`}>
          Dressings, bibliothèques, meubles TV : chaque projet est conçu, fabriqué et posé par notre atelier lillois.
        </p>
      </div>
    </section>
  );
}

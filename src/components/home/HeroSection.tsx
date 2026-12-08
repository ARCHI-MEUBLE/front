import Image from "next/image";
import Link from "next/link";
import { HOME_MONO, HOME_MONO_SM, HOME_PILL_OUTLINE, HOME_PILL_WINE, HOME_SECTION_NO_TOP } from "@/components/home/homeLayout";

// Repères lus d'un coup d'œil sous le bandeau : ce qui distingue un meuble sur mesure d'un meuble de magasin
const KEY_FACTS = [
  { label: "Dimensions", value: "Au millimètre, jusqu'à 5 m" },
  { label: "Fabrication", value: "Dans notre atelier à Lille" },
  { label: "Délai", value: "Environ 30 jours" },
  { label: "Pose", value: "Chez vous, ou en kit" },
];

// Ligne de cote bordeaux, comme sur un plan : traits d'extrémité, libellé au milieu
function DimensionLine({ label, vertical = false }: { label: string; vertical?: boolean }) {
  const tick = vertical ? "h-px w-3" : "h-3 w-px";
  const line = vertical ? "w-px flex-1" : "h-px flex-1";
  return (
    <div aria-hidden="true" className={`flex items-center gap-2 text-am-wine ${vertical ? "h-full flex-col" : "w-full"}`}>
      <span className={`${tick} bg-am-wine`} />
      <span className={`${line} bg-am-wine`} />
      <span className={`font-mono text-[12px] ${vertical ? "rotate-180 [writing-mode:vertical-rl]" : ""}`}>{label}</span>
      <span className={`${line} bg-am-wine`} />
      <span className={`${tick} bg-am-wine`} />
    </div>
  );
}

export function HeroSection() {
  return (
    <section aria-labelledby="hero-title">
      <div className={`${HOME_SECTION_NO_TOP} grid grid-cols-1 items-center gap-[clamp(32px,5vw,72px)] pt-[clamp(40px,6vw,88px)] lg:grid-cols-2`}>
        <div>
          <p className={`m-0 mb-5 ${HOME_MONO}`}>Menuisier · Atelier au 30 rue Henri Regnault, Lille</p>
          <h1 id="hero-title" className="m-0 text-title text-black">
            Le meuble qui fait <span className="am-highlight">exactement</span> la taille de votre mur.
          </h1>
          <p className="mb-0 mt-6 max-w-[40ch] text-lead text-black/85">
            Vous le dessinez au millimètre dans notre configurateur 3D. Nous le fabriquons dans notre atelier lillois,
            puis nous venons le poser chez vous.
          </p>
          <div className="mt-8 flex flex-wrap gap-2.5">
            <Link href="/models" className={HOME_PILL_WINE}>Dessiner mon meuble →</Link>
            <Link href="#commencer" className={HOME_PILL_OUTLINE}>J&apos;ai une photo ou une idée</Link>
          </div>
        </div>

        {/* La photo encadrée de cotes : le meuble est fait aux dimensions du mur du client */}
        <figure className="relative m-0 grid grid-cols-[22px_1fr] grid-rows-[22px_auto] gap-3">
          <div className="col-start-2"><DimensionLine label="votre largeur" /></div>
          <div className="row-start-2"><DimensionLine label="votre hauteur" vertical /></div>
          <div className="relative col-start-2 row-start-2 aspect-[4/3.4] overflow-hidden rounded-2xl border border-black/15 bg-am-mist/25">
            <Image
              src="/images/accueil image/img.png"
              alt="Bibliothèque sur mesure ArchiMeuble"
              fill
              sizes="(min-width: 1024px) 600px, 100vw"
              className="object-cover"
              preload
            />
            <figcaption className="absolute bottom-4 left-4 flex max-w-[calc(100%-2rem)] flex-col gap-0.5 rounded-[10px] border border-black bg-am-paper px-3.5 py-2.5">
              <span className={HOME_MONO_SM}>Réalisation</span>
              <span className="text-[15px] font-medium leading-tight text-black">Bibliothèque sur mesure, Lille, 2024</span>
            </figcaption>
          </div>
        </figure>
      </div>

      <div className={`${HOME_SECTION_NO_TOP} pt-[clamp(40px,5vw,64px)]`}>
        <dl className="m-0 grid grid-cols-2 border-y border-black/15 lg:grid-cols-4">
          {KEY_FACTS.map((fact) => (
            <div key={fact.label} className="py-5 pr-4">
              <dt className={HOME_MONO_SM}>{fact.label}</dt>
              <dd className="m-0 mt-1.5 text-[17px] font-medium text-black">{fact.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

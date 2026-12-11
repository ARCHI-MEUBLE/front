import Image from "next/image";
import { HOME_PILL_DARK, HOME_SECTION_COMPACT } from "@/components/home/homeLayout";
import { CITIES } from "@/components/home/homeData";

// Qui et où : l'interlocuteur unique, l'atelier, les villes où l'on pose. Tout ce qu'il faut pour appeler.
export function WorkshopSection() {
  return (
    <section id="atelier" aria-labelledby="atelier-title" className={HOME_SECTION_COMPACT}>
      <div className="grid grid-cols-1 gap-[clamp(28px,4vw,56px)] rounded-[20px] bg-am-mist/30 p-[clamp(28px,4vw,56px)] lg:grid-cols-2">
        <div className="flex flex-col items-start gap-5">
          <h2 id="atelier-title" className="m-0 text-heading text-black">Un artisan lillois, un seul interlocuteur.</h2>
          <div className="flex items-center gap-4">
            <Image
              src="/images/gauthier-hue.jpeg"
              alt="Gauthier"
              width={64}
              height={64}
              className="h-16 w-16 flex-none rounded-full border border-black/20 object-cover"
            />
            <p className="m-0 max-w-[36ch] text-[17px] leading-[1.5] text-black">
              Gauthier suit votre projet de la maquette 3D jusqu&apos;à la pose.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <a href="tel:+33601062867" className={HOME_PILL_DARK}>Appeler : 06 01 06 28 67</a>
            <a
              href="https://wa.me/33601062867"
              target="_blank"
              rel="noopener"
              className="inline-flex items-center justify-center rounded-full border border-black px-6 py-3.5 text-[15px] text-black transition-colors duration-200 hover:bg-white/50"
            >
              WhatsApp
            </a>
          </div>
          <p className="m-0 font-mono text-[13px] text-black/70">Atelier : 30 rue Henri Regnault, 59000 Lille</p>
        </div>
        <div>
          <h3 className="m-0 mb-4 text-xl text-black">Nous posons à Lille et dans la métropole</h3>
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
            {CITIES.map((city) => (
              <li key={city} className="rounded-full border border-black/15 bg-white px-4 py-2 text-[16px] text-black">
                {city}
              </li>
            ))}
          </ul>
          <p className="m-0 mt-4 text-[15px] text-black/70">
            Votre ville n&apos;y est pas ? Appelez-nous : il est possible que nous nous déplacions tout de même.
          </p>
        </div>
      </div>
    </section>
  );
}

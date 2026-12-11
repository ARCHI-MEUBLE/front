import Link from "next/link";
import { HOME_MONO, HOME_PILL_WINE, HOME_SECTION_COMPACT } from "@/components/home/homeLayout";

const FILE_TYPES = ["JPG", "PNG", "HEIC", "MP4", "MOV", "AVI"];

// Juste sous le bandeau : d'abord la photo et le devis, le chemin conseillé ; le configurateur ensuite, pour qui veut
// gagner du temps (retour du client, décembre 2026)
export function StartPaths() {
  return (
    <section id="commencer" aria-labelledby="commencer-title" className={HOME_SECTION_COMPACT}>
      <h2 id="commencer-title" className="m-0 mb-8 text-title text-black">Deux façons de commencer.</h2>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-[18px] rounded-[20px] bg-am-navy p-[clamp(28px,4vw,48px)] text-white">
          <p className="eyebrow-lg m-0 text-white/80">Vous avez une idée, une photo</p>
          <h3 className="m-0 text-heading text-white">J&apos;envoie une photo, on me fait un devis</h3>
          <p className="m-0 max-w-[44ch] text-[17px] leading-[1.5] text-white/85">
            Un meuble vu en magasin, un croquis, une photo de votre pièce : envoyez-la, nous vous préparons une maquette
            3D et un devis détaillé.
          </p>
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0" aria-label="Formats acceptés">
            {FILE_TYPES.map((type) => (
              <li key={type} className="eyebrow rounded-full border border-white/30 px-2.5 py-1 text-white/80">{type}</li>
            ))}
          </ul>
          <Link
            href="/demande-devis"
            className="mt-auto inline-flex min-h-[52px] items-center justify-center self-start rounded-full border border-black bg-am-mist px-7 py-4 text-[16px] font-medium text-black transition-transform duration-200 hover:-translate-y-0.5"
          >
            Demander un devis →
          </Link>
        </div>
        <div className="flex flex-col gap-[18px] rounded-[20px] border border-black/15 bg-white p-[clamp(28px,4vw,48px)]">
          <p className={`m-0 ${HOME_MONO}`}>Vous voulez gagner du temps ?</p>
          <h3 className="m-0 text-heading text-black">Je configure directement mon meuble en 3D</h3>
          <p className="m-0 max-w-[44ch] text-[17px] leading-[1.5] text-black/75">
            Partez d&apos;un modèle, réglez chaque cote, chaque porte, chaque teinte, et voyez le prix estimé changer en
            direct.
          </p>
          <Link href="/models" className={`mt-auto self-start ${HOME_PILL_WINE}`}>Ouvrir le configurateur →</Link>
        </div>
      </div>
    </section>
  );
}

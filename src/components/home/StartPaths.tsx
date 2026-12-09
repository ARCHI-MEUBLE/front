import Link from "next/link";
import { HOME_MONO, HOME_MONO_SM, HOME_PILL_DARK, HOME_SECTION } from "@/components/home/homeLayout";

const FILE_TYPES = ["JPG", "PNG", "HEIC", "MP4", "MOV", "AVI"];

// Le moment du choix, après avoir compris le métier et le déroulé : dessiner soi-même, ou confier une photo, une idée
export function StartPaths() {
  return (
    <section id="commencer" aria-labelledby="commencer-title" className={HOME_SECTION}>
      <h2 id="commencer-title" className="m-0 mb-8 text-title text-black">Deux façons de commencer.</h2>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-[18px] rounded-[20px] bg-am-wine p-[clamp(28px,4vw,48px)] text-white">
          <p className="eyebrow-lg m-0 text-white/80">Vous savez ce que vous voulez</p>
          <h3 className="m-0 text-heading text-white">Je dessine mon meuble en 3D</h3>
          <p className="m-0 max-w-[44ch] text-[17px] leading-[1.5] text-white/85">
            Partez d&apos;un modèle, réglez chaque cote, chaque porte, chaque teinte, et voyez le prix estimé changer en
            direct.
          </p>
          <Link
            href="/models"
            className="mt-auto inline-flex min-h-[52px] items-center justify-center self-start rounded-full border border-black bg-am-mist px-7 py-4 text-[16px] font-medium text-black transition-transform duration-200 hover:-translate-y-0.5"
          >
            Ouvrir le configurateur →
          </Link>
        </div>
        <div className="flex flex-col gap-[18px] rounded-[20px] border border-black/15 bg-white p-[clamp(28px,4vw,48px)]">
          <p className={`m-0 ${HOME_MONO}`}>Vous avez une idée, une photo</p>
          <h3 className="m-0 text-heading text-black">J&apos;envoie une photo, on me fait un devis</h3>
          <p className="m-0 max-w-[44ch] text-[17px] leading-[1.5] text-black/75">
            Un meuble vu en magasin, un croquis, une photo de votre pièce : envoyez-la, nous vous préparons une maquette
            3D et un devis détaillé.
          </p>
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0" aria-label="Formats acceptés">
            {FILE_TYPES.map((type) => (
              <li key={type} className={`rounded-full border border-black/25 px-2.5 py-1 ${HOME_MONO_SM}`}>{type}</li>
            ))}
          </ul>
          <Link href="/demande-devis" className={`mt-auto self-start ${HOME_PILL_DARK}`}>Demander un devis →</Link>
        </div>
      </div>
    </section>
  );
}

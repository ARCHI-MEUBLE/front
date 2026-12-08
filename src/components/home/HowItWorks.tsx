import Link from "next/link";
import { Hammer, MousePointerClick, Truck, type LucideIcon } from "lucide-react";
import { HOME_SECTION } from "@/components/home/homeLayout";

// Le métier en trois étapes, juste sous le haut de page : quoi (un meuble à vos dimensions), où (notre atelier à Lille),
// comment (vous dessinez, nous fabriquons, nous posons)
const STEPS: { title: string; text: string; Icon: LucideIcon }[] = [
  {
    title: "Vous dessinez",
    text: "Dans le configurateur 3D : dimensions au millimètre, colonnes, portes, tiroirs et teintes. Le prix s'affiche au fur et à mesure.",
    Icon: MousePointerClick,
  },
  {
    title: "Nous fabriquons",
    text: "Dans notre atelier du 30 rue Henri Regnault, à Lille. Un seul interlocuteur suit votre projet du premier appel à la pose.",
    Icon: Hammer,
  },
  {
    title: "Nous posons",
    text: "Livraison et installation chez vous, dans toute la métropole lilloise. Ou livraison en kit, si vous préférez monter vous-même.",
    Icon: Truck,
  },
];

export function HowItWorks() {
  return (
    <section aria-labelledby="how-title" className={HOME_SECTION}>
      <div className="flex flex-wrap items-end justify-between gap-6">
        <h2 id="how-title" className="m-0 max-w-[16ch] text-title text-black">
          Sur mesure, du dessin à la pose.
        </h2>
        <Link
          href="/models"
          className="text-[15px] text-black underline decoration-black/30 underline-offset-4 hover:decoration-black"
        >
          Commencer par un modèle →
        </Link>
      </div>
      <ol className="m-0 mt-10 grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-3">
        {STEPS.map(({ title, text, Icon }, index) => (
          <li key={title} className="flex flex-col gap-4 rounded-2xl border border-black/15 bg-white/50 p-6">
            <div className="flex items-center justify-between">
              <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-[10px] bg-am-mist">
                <Icon className="h-6 w-6 text-black" strokeWidth={1.6} />
              </span>
              <span className="eyebrow text-black/45">Étape {index + 1}</span>
            </div>
            <h3 className="m-0 text-subheading text-black">{title}</h3>
            <p className="m-0 text-[16px] text-black/80">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

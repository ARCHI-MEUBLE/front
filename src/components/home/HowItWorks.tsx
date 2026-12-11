import { HOME_MONO, HOME_SECTION_COMPACT } from "@/components/home/homeLayout";

// Le déroulé d'un projet, tel que la FAQ le décrit : dessin (ou photo), maquette et devis puis mesures sur place,
// fabrication, pose. Aucun délai chiffré : il est donné sur le devis
const STEPS = [
  {
    when: "En ligne",
    title: "Vous dessinez",
    text: "Dans le configurateur 3D, ou en nous envoyant une photo. Le prix estimé s'affiche au fur et à mesure.",
  },
  {
    when: "Avec vous",
    title: "Nous vérifions",
    text: "Votre interlocuteur vous envoie une maquette 3D et un devis détaillé, puis prend les mesures sur place.",
  },
  {
    when: "À l'atelier",
    title: "Nous fabriquons",
    text: "Découpes et perçages en usine, à vos cotes, une fois le devis validé.",
  },
  {
    when: "Chez vous",
    title: "Nous posons",
    text: "Pose et finitions sur place, dans toute la métropole lilloise. Ou livraison en kit, à monter vous-même.",
  },
];

export function HowItWorks() {
  return (
    <section id="etapes" aria-labelledby="etapes-title" className={HOME_SECTION_COMPACT}>
      <h2 id="etapes-title" className="m-0 mb-10 max-w-[16ch] text-title text-black">
        Du dessin à la pose, en quatre étapes.
      </h2>
      <ol className="m-0 grid list-none grid-cols-1 gap-x-4 gap-y-8 p-0 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((step, index) => (
          <li key={step.title} className="border-t-2 border-black pt-5">
            <p className={`m-0 ${HOME_MONO} !text-am-wine`}>
              {String(index + 1).padStart(2, "0")} · {step.when}
            </p>
            <h3 className="m-0 mt-3 text-card-title text-black">{step.title}</h3>
            <p className="m-0 mt-2.5 text-[16px] leading-[1.55] text-black/75">{step.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

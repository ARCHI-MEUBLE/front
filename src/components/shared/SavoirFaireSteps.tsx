import { Hammer, PaintRoller, Ruler, type LucideIcon } from "lucide-react";

const SAVOIR_FAIRE_STEPS: { title: string; text: string; Icon: LucideIcon }[] = [
  { title: "Fabrication", text: "Atelier français", Icon: Hammer },
  { title: "Finitions", text: "Qualité artisanale", Icon: PaintRoller },
  { title: "Installation", text: "Pose soignée", Icon: Ruler },
];

// Une bande de trois repères côte à côte (empilés sur mobile) : icône, titre, précision
export function SavoirFaireStepsList() {
  return (
    <ul className="m-0 grid list-none grid-cols-1 gap-5 p-0 sm:grid-cols-3 sm:gap-8">
      {SAVOIR_FAIRE_STEPS.map(({ title, text, Icon }) => (
        <li key={title} className="flex items-center gap-4">
          <span aria-hidden="true" className="flex h-12 w-12 flex-none items-center justify-center rounded-[10px] bg-am-mist">
            <Icon className="h-6 w-6 text-black" strokeWidth={1.6} />
          </span>
          <div className="flex flex-col gap-0.5">
            <h3 className="m-0 text-card-title text-black">{title}</h3>
            <p className="m-0 text-[15px] text-black/75">{text}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

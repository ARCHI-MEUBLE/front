import { useId, useState } from "react";
import Link from "next/link";
import { HOME_MONO, HOME_PILL_WINE, HOME_SECTION } from "@/components/home/homeLayout";

// « Essayez » : le visiteur règle la largeur de son mur et voit le meuble la prendre, colonnes comprises. On comprend
// en un geste ce que veut dire sur mesure. Plan indicatif : le configurateur règle ensuite chaque colonne.

const MIN_MM = 600;
const MAX_MM = 6000;
const START_MM = 3120;
const MAX_COLUMN_MM = 800;
const VIEW_W = 560;
const PLAN_MAX_W = 500;
const TOP = 60;
const HEIGHT = 200;
const SHELVES = [0.33, 0.66];

export const columnsFor = (widthMm: number) => Math.max(1, Math.ceil(widthMm / MAX_COLUMN_MM));

// 3120 → « 3,12 m », 850 → « 85 cm »
export function wallLabel(widthMm: number): string {
  if (widthMm < 1000) return `${Math.round(widthMm / 10)} cm`;
  return `${(widthMm / 1000).toFixed(2).replace(".", ",")} m`;
}

const formatMm = (mm: number) => `${mm.toLocaleString("fr-FR")} mm`;

export function SurMesureTry() {
  const [widthMm, setWidthMm] = useState(START_MM);
  const inputId = useId();
  const columns = columnsFor(widthMm);
  const width = Math.max(40, (widthMm / MAX_MM) * PLAN_MAX_W);
  const left = (VIEW_W - width) / 2;
  const right = left + width;
  const dividers = Array.from({ length: columns - 1 }, (_, i) => left + (width * (i + 1)) / columns);

  return (
    <section aria-labelledby="essai-title" className={HOME_SECTION}>
      <div className="grid grid-cols-1 items-center gap-[clamp(28px,4vw,56px)] rounded-[20px] border border-black/10 bg-white p-[clamp(24px,4vw,56px)] lg:grid-cols-2">
        <div>
          <p className={`m-0 ${HOME_MONO} !text-am-wine`}>Essayez</p>
          <h2 id="essai-title" className="m-0 mt-3.5 text-heading text-black">
            Votre mur fait <span className="whitespace-nowrap tabular-nums">{wallLabel(widthMm)}</span> ? Votre meuble aussi.
          </h2>
          <p className="m-0 mt-4 max-w-[46ch] text-[17px] leading-[1.5] text-black/75">
            Pas de tailles standard : vous entrez vos cotes, le meuble s&apos;adapte. Vous choisissez ensuite colonnes,
            portes et tiroirs, et le prix estimé suit chaque changement.
          </p>
          <label htmlFor={inputId} className={`mt-7 block ${HOME_MONO}`}>Largeur du mur</label>
          <input
            id={inputId}
            type="range"
            min={MIN_MM}
            max={MAX_MM}
            step={10}
            value={widthMm}
            onChange={(event) => setWidthMm(Number(event.target.value))}
            aria-valuetext={wallLabel(widthMm)}
            className="h-11 w-full cursor-pointer accent-am-wine"
          />
          <div className="flex justify-between font-mono text-[12px] text-black/60">
            <span>60 cm</span>
            <span>6 m</span>
          </div>
          <Link href="/models" className={`mt-7 ${HOME_PILL_WINE}`}>Dessiner le mien →</Link>
        </div>

        <figure className="m-0 rounded-[14px] border border-black/[0.08] bg-am-paper px-3 py-6 sm:px-5">
          {/* La cote en texte de page et non dans le dessin : elle reste lisible quand le plan rétrécit (téléphone) */}
          <figcaption className="text-center font-mono text-[13px] tabular-nums text-am-wine">
            {formatMm(widthMm)} · {columns} {columns > 1 ? "colonnes" : "colonne"}
          </figcaption>
          <svg viewBox={`0 26 ${VIEW_W} 244`} aria-hidden="true" className="mt-2 block h-auto w-full">
            {/* Le sol et le mur : repère fixe, le meuble s'élargit dessus */}
            <line x1={20} y1={TOP + HEIGHT} x2={VIEW_W - 20} y2={TOP + HEIGHT} stroke="#000" strokeOpacity={0.35} strokeDasharray="4 5" />
            <rect x={left} y={TOP} width={width} height={HEIGHT} fill="#fff" stroke="#111" strokeWidth={2} />
            {dividers.map((x) => (
              <line key={x} x1={x} y1={TOP} x2={x} y2={TOP + HEIGHT} stroke="#111" strokeWidth={1.5} />
            ))}
            {SHELVES.map((at) => (
              <line key={at} x1={left} y1={TOP + HEIGHT * at} x2={right} y2={TOP + HEIGHT * at} stroke="#111" strokeOpacity={0.3} />
            ))}
            <g stroke="var(--am-wine)" strokeWidth={1.5}>
              <line x1={left} y1={34} x2={right} y2={34} />
              <line x1={left} y1={26} x2={left} y2={42} />
              <line x1={right} y1={26} x2={right} y2={42} />
            </g>
          </svg>
        </figure>
      </div>
    </section>
  );
}

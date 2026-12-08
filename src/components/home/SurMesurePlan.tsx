import { useEffect, useState } from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";

// Plan coté animé du haut de l'accueil : le même meuble change de largeur sous les yeux du visiteur, ses colonnes et ses
// cotes suivent. On comprend sans lire que les dimensions se choisissent. Animation douce, arrêtée si le visiteur
// demande moins de mouvement (le plan reste alors sur 1,80 m).

const SIZES = [
  { widthMm: 1200, columns: 2 },
  { widthMm: 1800, columns: 3 },
  { widthMm: 2400, columns: 4 },
] as const;

const HEIGHT_MM = 1800;
const SCALE = 0.135; // px par mm : 2,40 m et la cote de hauteur tiennent dans le cadre
const LEFT = 40;
const TOP = 58;
const SHELVES = [0.27, 0.52, 0.76];
const STEP_MS = 2600;
const ease = [0.65, 0, 0.35, 1] as const;

const formatMm = (mm: number) => `${mm.toLocaleString("fr-FR")} mm`;

export function SurMesurePlan({ className = "" }: { className?: string }) {
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(1);

  useEffect(() => {
    if (reduceMotion) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % SIZES.length), STEP_MS);
    return () => clearInterval(timer);
  }, [reduceMotion]);

  const { widthMm, columns } = SIZES[index];
  // La cote défile avec le meuble : elle ne saute pas à la valeur finale pendant qu'il s'élargit
  const shownMm = useMotionValue<number>(widthMm);
  const widthLabel = useTransform(shownMm, (mm) => formatMm(Math.round(mm / 10) * 10));
  useEffect(() => {
    const controls = animate(shownMm, widthMm, { duration: reduceMotion ? 0 : 0.9, ease });
    return () => controls.stop();
  }, [shownMm, widthMm, reduceMotion]);
  const width = widthMm * SCALE;
  const height = HEIGHT_MM * SCALE;
  const right = LEFT + width;
  const transition = { duration: reduceMotion ? 0 : 0.9, ease };
  const columnX = Array.from({ length: 3 }, (_, i) => LEFT + (width * (i + 1)) / columns);

  return (
    <figure className={`m-0 ${className}`}>
      <svg
        viewBox="0 0 470 330"
        role="img"
        aria-label="Plan d'un meuble sur mesure dont la largeur s'ajuste : 1 200, 1 800 puis 2 400 mm"
        className="h-auto w-full text-black"
      >
        {/* Cote de largeur, au-dessus du meuble */}
        <g className="text-am-wine" stroke="currentColor" strokeWidth={1.25}>
          <line x1={LEFT} y1={TOP - 26} x2={LEFT} y2={TOP - 8} />
          <motion.line y1={TOP - 26} y2={TOP - 8} initial={false} animate={{ x1: right, x2: right }} transition={transition} />
          <motion.line y1={TOP - 17} y2={TOP - 17} x1={LEFT} initial={false} animate={{ x2: right }} transition={transition} />
        </g>
        <motion.text
          y={TOP - 24}
          textAnchor="middle"
          className="fill-am-wine font-mono"
          fontSize={13}
          initial={false}
          animate={{ x: LEFT + width / 2 }}
          transition={transition}
        >
          {widthLabel}
        </motion.text>

        {/* Le meuble : caisson, colonnes et étagères */}
        <motion.rect
          x={LEFT}
          y={TOP}
          height={height}
          rx={2}
          fill="#fff"
          fillOpacity={0.55}
          stroke="currentColor"
          strokeWidth={1.75}
          initial={false}
          animate={{ width }}
          transition={transition}
        />
        {columnX.map((x, i) => (
          <motion.line
            key={i}
            y1={TOP}
            y2={TOP + height}
            stroke="currentColor"
            strokeOpacity={0.55}
            strokeWidth={1.25}
            initial={false}
            animate={{ x1: x, x2: x, opacity: i < columns - 1 ? 1 : 0 }}
            transition={transition}
          />
        ))}
        {SHELVES.map((at) => (
          <motion.line
            key={at}
            x1={LEFT}
            y1={TOP + height * at}
            y2={TOP + height * at}
            stroke="currentColor"
            strokeOpacity={0.35}
            initial={false}
            animate={{ x2: right }}
            transition={transition}
          />
        ))}

        {/* Cote de hauteur, qui suit le bord droit */}
        <motion.g initial={false} animate={{ x: width }} transition={transition}>
          <g stroke="currentColor" strokeOpacity={0.5} strokeWidth={1}>
            <line x1={LEFT + 10} y1={TOP} x2={LEFT + 28} y2={TOP} />
            <line x1={LEFT + 10} y1={TOP + height} x2={LEFT + 28} y2={TOP + height} />
            <line x1={LEFT + 19} y1={TOP} x2={LEFT + 19} y2={TOP + height} />
          </g>
          <text
            x={LEFT + 34}
            y={TOP + height / 2}
            className="font-mono"
            fontSize={12}
            fillOpacity={0.6}
            fill="currentColor"
            dominantBaseline="middle"
          >
            {formatMm(HEIGHT_MM)}
          </text>
        </motion.g>
      </svg>
      <figcaption className="mt-2 text-center text-[14px] text-black/65">
        Largeur, hauteur, profondeur, colonnes : vous choisissez, au millimètre.
      </figcaption>
    </figure>
  );
}

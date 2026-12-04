import { Fragment, type CSSProperties } from 'react';
import { PLANK_THICKNESS_MM, type PerimeterSide } from '@/lib/configurator/planPlanks';

// Planches du plan 2D : une bande hachurée à l'échelle sur chaque planche et une pastille portant son épaisseur.
// Ce sont des repères posés sur le plan : ils ne captent jamais le pointeur (sélection et glissement des cloisons
// restent ceux des cases).

// Même navy que les cotes (am-navy)
const HATCH: CSSProperties = {
    backgroundColor: 'rgba(59, 62, 88, 0.14)',
    backgroundImage: 'repeating-linear-gradient(45deg, rgba(59, 62, 88, 0.45) 0 1px, transparent 1px 4px)',
};

// Une planche de 19 mm sur un très grand meuble ne ferait que 2 ou 3 pixels : on la garde visible
const MIN_STRIP_PX = 3;
// Sous cette longueur de planche à l'écran, la pastille n'a plus sa place (elle recouvrirait les cases voisines)
export const PLANK_LABEL_MIN_LENGTH_PX = 56;

const stripPx = (thicknessMm: number, pxPerMm: number) => Math.max(MIN_STRIP_PX, thicknessMm * pxPerMm);

function PlankLabel({ thicknessMm, style }: { thicknessMm: number; style: CSSProperties }) {
    return (
        <span
            role="img"
            aria-label={`Planche de ${thicknessMm} mm`}
            data-plank-label={thicknessMm}
            className="pointer-events-none absolute z-[21] rounded-full bg-white px-1 py-px font-mono text-[9px] leading-none text-am-navy shadow-sm ring-1 ring-am-navy/40"
            style={style}
        >
            {thicknessMm}
        </span>
    );
}

// Largeur d'une pastille (« 19 » en 9 px, avec sa marge) : deux pastilles côte à côte ne doivent pas se chevaucher
const LABEL_WIDTH_PX = 21;

// Contour des deux planches d'une cloison double : sans lui, elles se liraient comme une seule bande épaisse
const PLANK_OUTLINE = 'inset 0 0 0 1px rgba(59, 62, 88, 0.45)';

// Cloison ou étagère : posée dans le bloc de l'enfant qui la précède, centrée sur son bord de fin (à droite pour une
// cloison, en bas pour une étagère), comme la poignée de glissement. `count` vaut 2 pour la cloison double entre deux
// caissons : deux bandes l'une contre l'autre, chacune avec son « 19 ». Une étagère n'est jamais double.
export function PlankMark({
    orientation,
    thicknessMm = PLANK_THICKNESS_MM,
    count = 1,
    pxPerMm,
    lengthPx,
}: {
    orientation: 'vertical' | 'horizontal';
    // Épaisseur de chaque planche
    thicknessMm?: number;
    count?: 1 | 2;
    pxPerMm: number;
    // Longueur de la planche à l'écran
    lengthPx: number;
}) {
    const thickness = stripPx(thicknessMm, pxPerMm);
    const vertical = orientation === 'vertical';
    const planks = vertical ? count : 1;
    const showLabels = lengthPx >= PLANK_LABEL_MIN_LENGTH_PX;
    // Double : pastilles de part et d'autre de la ligne centrale, chacune du côté de sa planche
    const labelOffset = Math.max(LABEL_WIDTH_PX / 2, thickness / 2);

    return (
        <>
            {vertical ? (
                <div
                    className="pointer-events-none absolute z-[11] flex"
                    style={{ top: 0, bottom: 0, right: 0, width: thickness * planks, transform: 'translateX(50%)' }}
                >
                    {Array.from({ length: planks }, (_, index) => (
                        <div
                            key={index}
                            aria-hidden="true"
                            data-plank="separator-v"
                            className="pointer-events-none h-full flex-1"
                            style={{ ...HATCH, ...(planks === 2 ? { boxShadow: PLANK_OUTLINE } : null) }}
                        />
                    ))}
                </div>
            ) : (
                <div
                    aria-hidden="true"
                    data-plank="separator-h"
                    className="pointer-events-none absolute z-[11]"
                    style={{ ...HATCH, left: 0, right: 0, bottom: 0, height: thickness, transform: 'translateY(50%)' }}
                />
            )}
            {showLabels &&
                (vertical ? (
                    Array.from({ length: planks }, (_, index) => {
                        const centre = planks === 2 ? `calc(50% ${index === 0 ? '-' : '+'} ${labelOffset}px)` : '50%';
                        return (
                            <PlankLabel
                                key={index}
                                thicknessMm={thicknessMm}
                                style={{ right: 0, top: '25%', transform: `translate(${centre}, -50%)` }}
                            />
                        );
                    })
                ) : (
                    <PlankLabel thicknessMm={thicknessMm} style={{ bottom: 0, left: '25%', transform: 'translate(-50%, 50%)' }} />
                ))}
        </>
    );
}

// Les quatre côtés du meuble, en bande le long de chaque bord à l'intérieur du caisson. Les pastilles sont à un quart
// de la longueur (gauche et haut) ou aux trois quarts (droite et bas), loin du centre des cases où leur texte se lit.
// Gauche et droite : centrées sur la bande, car le texte d'une case étroite va jusqu'à son bord. Haut et bas : juste
// à l'intérieur, car à l'extérieur elles tomberaient sur les cotes des colonnes, qui sont au centre de chacune.
export function PerimeterPlanks({
    widthPx,
    heightPx,
    pxPerMm,
    hiddenSides,
    thicknessMm = PLANK_THICKNESS_MM,
}: {
    widthPx: number;
    heightPx: number;
    pxPerMm: number;
    hiddenSides?: ReadonlySet<PerimeterSide>;
    thicknessMm?: number;
}) {
    const thickness = stripPx(thicknessMm, pxPerMm);
    const inside = thickness + 3;
    const sides: Array<{ side: PerimeterSide; strip: CSSProperties; label: CSSProperties; lengthPx: number }> = [
        {
            side: 'left',
            strip: { top: 0, bottom: 0, left: 0, width: thickness },
            label: { left: thickness / 2, top: '25%', transform: 'translate(-50%, -50%)' },
            lengthPx: heightPx,
        },
        {
            side: 'right',
            strip: { top: 0, bottom: 0, right: 0, width: thickness },
            label: { right: thickness / 2, top: '75%', transform: 'translate(50%, -50%)' },
            lengthPx: heightPx,
        },
        {
            side: 'top',
            strip: { left: 0, right: 0, top: 0, height: thickness },
            label: { top: inside, left: '25%', transform: 'translateX(-50%)' },
            lengthPx: widthPx,
        },
        {
            side: 'bottom',
            strip: { left: 0, right: 0, bottom: 0, height: thickness },
            label: { bottom: inside, left: '75%', transform: 'translateX(-50%)' },
            lengthPx: widthPx,
        },
    ];

    return (
        <>
            {sides
                .filter(({ side }) => !hiddenSides?.has(side))
                .map(({ side, strip, label, lengthPx }) => (
                    <Fragment key={side}>
                        <div
                            aria-hidden="true"
                            data-plank={`side-${side}`}
                            className="pointer-events-none absolute z-[11]"
                            style={{ ...HATCH, ...strip }}
                        />
                        {lengthPx >= PLANK_LABEL_MIN_LENGTH_PX && <PlankLabel thicknessMm={thicknessMm} style={label} />}
                    </Fragment>
                ))}
        </>
    );
}

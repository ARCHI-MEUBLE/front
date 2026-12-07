// Pictogrammes des volets de l'étape Division. Chacun dessine le meuble de face en trait léger et, en trait plein,
// ce que le volet ajoute : la partie concernée est teintée, pour qu'on voie où l'ajout se fait.
import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

const FAINT = 0.5;
const TINT = 0.2;
const THIN = '1.5';
const BOLD = '2.4';

function Frame({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" {...props}>
      {/* Le meuble de face, posé sur ses pieds */}
      <rect x="2.5" y="3" width="19" height="15.5" rx="1" strokeWidth={THIN} opacity={FAINT} />
      <path d="M5 18.5v2M19 18.5v2" strokeWidth={THIN} opacity={FAINT} />
      {children}
    </svg>
  );
}

// Le meuble coupé en trois caissons par deux séparations verticales
export function CaissonsIcon(props: IconProps) {
  return (
    <Frame {...props}>
      <path d="M8.8 3v15.5M15.2 3v15.5" strokeWidth={BOLD} />
    </Frame>
  );
}

// Un caisson (teinté) qui reçoit deux étagères
export function ShelvesIcon(props: IconProps) {
  return (
    <Frame {...props}>
      <rect x="8.8" y="3" width="6.4" height="15.5" fill="currentColor" stroke="none" opacity={TINT} />
      <path d="M8.8 3v15.5M15.2 3v15.5" strokeWidth={THIN} opacity={FAINT} />
      <path d="M8.8 8.2h6.4M8.8 13.3h6.4" strokeWidth={BOLD} />
    </Frame>
  );
}

// Une étagère (teintée) coupée en compartiments par deux petites séparations
export function CompartmentsIcon(props: IconProps) {
  return (
    <Frame {...props}>
      <rect x="2.5" y="8.2" width="19" height="5.1" fill="currentColor" stroke="none" opacity={TINT} />
      <path d="M2.5 8.2h19M2.5 13.3h19" strokeWidth={THIN} opacity={FAINT} />
      <path d="M8.8 8.2v5.1M15.2 8.2v5.1" strokeWidth={BOLD} />
    </Frame>
  );
}

import { parsePlinthHeight } from '@/lib/configurator/plinth';
import type { ZoneStats } from '@/lib/configurator/zoneStats';
import { displayColorName, displayMaterialName } from '@/lib/displayNames';
import { formatPrice } from '@/lib/format';
import { formatPriceRange, installationLabel, type PriceEstimate } from '@/lib/pricing';
import type { MountingStyle } from './MountingStyleSelector';

interface ConfigRecapProps {
  width: number;
  depth: number;
  height: number;
  finish: string;
  colorLabel: string;
  colorHex: string;
  colorImage?: string | null;
  // Renseigné seulement si les façades ont une autre couleur que la structure
  facadeColorLabel?: string | null;
  mountingStyle: MountingStyle;
  socle: string;
  // Hauteur (mm) du caisson bois, quand c'est le socle choisi
  socleHeight?: number;
  // Plateau de meuble posé sur le dessus (étape Division)
  worktop?: boolean;
  stats: ZoneStats;
  // Poignées posées (summarizeHandles) ; null : aucune porte ni aucun tiroir à poignée
  handles?: string | null;
  // Pose et montage chez le client choisis (Finitions) : compris dans le prix du meuble
  installation?: boolean;
  // Prix du meuble (estimation du backend) et livraison, ajoutée à part au panier. Sur téléphone, la barre du bas
  // n'affiche que la fourchette : le récapitulatif donne le prix central et la livraison.
  estimate?: PriceEstimate | null;
  priceError?: string | null;
}

const SOCLE_LABELS: Record<string, string> = {
  none: 'Posé au sol',
  wood: 'Caisson bois',
  metal: 'Pieds métal',
};

function plural(count: number, singular: string, pluralForm = `${singular}s`) {
  return `${count} ${count > 1 ? pluralForm : singular}`;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-black/10 py-2 last:border-b-0">
      <dt className="text-xs text-black/65">{label}</dt>
      <dd className="text-right text-xs font-medium text-black">{children}</dd>
    </div>
  );
}

export default function ConfigRecap({
  width,
  depth,
  height,
  finish,
  colorLabel,
  colorHex,
  colorImage,
  facadeColorLabel,
  mountingStyle,
  socle,
  socleHeight,
  worktop = false,
  stats,
  handles,
  installation = false,
  estimate = null,
  priceError = null,
}: ConfigRecapProps) {
  const equipment = [
    stats.doors > 0 && plural(stats.doors, 'porte'),
    stats.drawers > 0 && plural(stats.drawers, 'tiroir'),
    stats.niches > 0 && plural(stats.niches, 'niche'),
    stats.lights > 0 && `${stats.lights} × éclairage LED`,
    stats.cableHoles > 0 && plural(stats.cableHoles, 'passe-câble'),
    stats.movableShelves > 0 && plural(stats.movableShelves, 'tablette mobile'),
    stats.dressings > 0 && plural(stats.dressings, 'penderie'),
  ].filter(Boolean) as string[];

  return (
    <div className="border border-black/10 bg-white" style={{ borderRadius: '2px' }}>
      <dl className="px-4 py-1">
        <Row label="Dimensions">
          <span className="font-mono">
            {width} × {depth} × {height} mm
          </span>
        </Row>
        <Row label="Matière">{displayMaterialName(finish)}</Row>
        <Row label="Couleur">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-3.5 w-3.5 border border-black/10"
              style={{
                backgroundColor: colorHex,
                backgroundImage: colorImage ? `url(${colorImage})` : undefined,
                backgroundSize: 'cover',
              }}
            />
            {displayColorName(colorLabel)}
          </span>
        </Row>
        {facadeColorLabel && <Row label="Façades">{displayColorName(facadeColorLabel)}</Row>}
        <Row label="Compartiments">{stats.compartments}</Row>
        <Row label="Montage">{mountingStyle === 'encastre' ? 'Encastré' : 'En applique'}</Row>
        {handles && <Row label="Poignées">{handles}</Row>}
        <Row label="Socle">
          {socle === 'wood' ? `${SOCLE_LABELS.wood}, ${parsePlinthHeight(socleHeight)} mm` : SOCLE_LABELS[socle] ?? socle}
        </Row>
        <Row label="Plateau">{worktop ? 'Oui, sur le dessus' : 'Sans'}</Row>
        <Row label="Équipements">{equipment.length > 0 ? equipment.join(' · ') : 'Aucun'}</Row>
        <Row label="Kit ou pose">{installationLabel(installation, estimate?.installation ?? null)}</Row>
        {priceError ? (
          <Row label="Prix du meuble">
            <span className="text-am-wine">Prix indisponible</span>
          </Row>
        ) : (
          estimate && (
            <>
              <Row label="Prix du meuble">
                {formatPrice(estimate.price)}
                <span className="block font-normal text-black/65">estimation {formatPriceRange(estimate)}</span>
              </Row>
              {estimate.delivery !== null && (
                <Row label="Livraison">
                  {estimate.delivery > 0 ? `${formatPrice(estimate.delivery)}, ajoutée au panier` : 'Offerte'}
                </Row>
              )}
            </>
          )
        )}
      </dl>
    </div>
  );
}

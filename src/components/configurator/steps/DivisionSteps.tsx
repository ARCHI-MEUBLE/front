import type { ComponentType } from 'react';
import { ChevronDown, Columns3, Rows3 } from 'lucide-react';
import { CaissonsIcon, CompartmentsIcon, ShelvesIcon } from './DivisionIcons';
import type { Zone } from '../ZoneEditor/types';
import { DivisionStepper } from '../ZoneEditor/ZoneControls';
import { PANEL_THICKNESS_MM, partSize, rootInteriorSize, splitAvailability } from '@/lib/configurator/constraints';
import { getDivisionCount, isShelfGrid, setDivisionCount, shelfColumnWidths, type DivisionDirection } from '@/lib/configurator/zoneDivision';
import { getZoneInteriorSizeMm } from '@/lib/configurator/zoneBounds';
import { dimensionFieldHandlers, setActiveDimension } from '@/lib/configurator/activeDimension';
import { useEffect } from 'react';
import { useLimitRules } from '../LimitRulesContext';

// Le plan 2D éclaire, dans la zone sélectionnée, la cote que change le compteur : largeur des caissons et des
// compartiments, hauteur des casiers
const widthGlow = dimensionFieldHandlers({ scope: 'zone', axis: 'width' });
const heightGlow = dimensionFieldHandlers({ scope: 'zone', axis: 'height' });

interface DivisionStepsProps {
  rootZone: Zone;
  selectedZoneIds: string[];
  width: number;
  height: number;
  // Le socle (de hauteur `plinthHeightMm`, 100 mm sans valeur) et le plateau réduisent la hauteur du caisson
  hasSocle?: boolean;
  plinthHeightMm?: number;
  hasWorktop?: boolean;
  onRootZoneChange: (zone: Zone) => void;
  onSelectedZoneIdsChange: (ids: string[]) => void;
  // Volet ouvert (1 à 4) : il détermine le type d'élément sélectionnable sur le meuble
  openStep: DivisionLevel | null;
  onOpenStepChange: (step: DivisionLevel | null) => void;
}

export type DivisionLevel = 1 | 2 | 3 | 4;

const cm = (mm: number) => `${Math.round(mm / 10)} cm`;

// Chemin de la racine jusqu'à la zone (racine comprise)
function pathTo(zone: Zone, id: string): Zone[] | null {
  if (zone.id === id) return [zone];
  for (const child of zone.children ?? []) {
    const sub = pathTo(child, id);
    if (sub) return [zone, ...sub];
  }
  return null;
}

// Enfant de `zone` situé sur le chemin de la sélection, sinon le premier
function childOnPath(zone: Zone, path: Zone[]): Zone | null {
  if (!zone.children?.length) return null;
  return zone.children.find((child) => path.some((p) => p.id === child.id)) ?? zone.children[0];
}

// Les quatre niveaux du meuble : caisson (colonne) > étagère (casier) > compartiment
function resolveLevels(root: Zone, selectedId: string) {
  const path = pathTo(root, selectedId) ?? [root];
  const caisson = root.type === 'vertical' ? childOnPath(root, path) ?? root : root;
  const shelf = caisson.type === 'horizontal' ? childOnPath(caisson, path) ?? caisson : caisson;
  const compartment = shelf.type === 'vertical' ? childOnPath(shelf, path) : null;
  return { caisson, shelf, compartment };
}

// Zone du niveau demandé (meuble, caisson, étagère ou compartiment) qui contient la zone cliquée
export function zoneAtLevel(root: Zone, clickedId: string, level: DivisionLevel): Zone {
  const { caisson, shelf, compartment } = resolveLevels(root, clickedId);
  if (level === 1) return root;
  if (level === 2) return caisson;
  if (level === 3) return shelf;
  return compartment ?? shelf;
}

// Pictogramme du meuble montrant ce qu'ajoute le volet (DivisionIcons) : plus parlant qu'un numéro
function Accordion({
  icon: Icon,
  title,
  summary,
  open,
  onToggle,
  children,
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  summary: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="border border-[#E8E6E3] bg-[#FAFAF9]" style={{ borderRadius: '2px' }}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-4 py-3 text-left"
      >
        <span
          aria-hidden="true"
          className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-md ${
            open ? 'bg-[#1A1917] text-white' : 'border border-[#E8E6E3] bg-white text-[#1A1917]'
          }`}
        >
          <Icon className="h-7 w-7" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-[#1A1917]">{title}</span>
          <span className="block truncate text-[11px] text-[#706F6C]">{summary}</span>
        </span>
        <ChevronDown className={`h-4 w-4 flex-shrink-0 text-[#706F6C] transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="space-y-3 border-t border-[#E8E6E3] px-4 py-4">{children}</div>}
    </div>
  );
}

export default function DivisionSteps({
  rootZone,
  selectedZoneIds,
  width,
  height,
  hasSocle = false,
  plinthHeightMm,
  hasWorktop = false,
  onRootZoneChange,
  onSelectedZoneIdsChange,
  openStep,
  onOpenStepChange,
}: DivisionStepsProps) {
  const { caisson, shelf, compartment } = resolveLevels(rootZone, selectedZoneIds[0] ?? 'root');
  const limitRules = useLimitRules();
  useEffect(() => () => setActiveDimension(null), []);

  // Toutes les limites se jugent sur la taille intérieure (planches déduites)
  const rootInterior = rootInteriorSize(width, height, hasSocle, hasWorktop, plinthHeightMm);
  const sizeOf = (zone: Zone) => getZoneInteriorSizeMm(rootZone, zone.id, width, height, hasSocle, hasWorktop, plinthHeightMm) ?? rootInterior;
  // Caissons : double planche entre chacun
  const caissonGap = PANEL_THICKNESS_MM * 2;
  const caissonSize = sizeOf(caisson);
  const shelfSize = sizeOf(shelf);

  const apply = (zone: Zone, direction: DivisionDirection, count: number) => {
    onRootZoneChange(setDivisionCount(rootZone, zone.id, direction, count));
    onSelectedZoneIdsChange([zone.id]);
  };
  const toggle = (step: DivisionLevel) => onOpenStepChange(openStep === step ? null : step);

  // Niveau 1 : caissons dans le meuble
  const caissonCount = getDivisionCount(rootZone, 'vertical');
  const caissonsSplit = splitAvailability('vertical', rootInterior.width, rootInterior.height, caissonGap);

  // Niveau 2 : étagères dans le caisson (chaque colonne imbriquée reçoit le même nombre)
  const shelvesGrid = isShelfGrid(caisson);
  const shelfCount = getDivisionCount(caisson, 'horizontal');
  const shelvesSplit = shelvesGrid
    ? shelfColumnWidths(caisson, caissonSize.width)
        .map((w) => splitAvailability('horizontal', w, caissonSize.height, PANEL_THICKNESS_MM, limitRules))
        .reduce((a, b) => (b.maxParts < a.maxParts ? b : a))
    : { maxParts: 1, reason: '' };

  // Niveau 3 : séparations verticales dans l'étagère sélectionnée
  const dividerCount = getDivisionCount(shelf, 'vertical');
  const dividersSplit = splitAvailability('vertical', shelfSize.width, shelfSize.height);

  const shelfIndex = caisson.type === 'horizontal' ? (caisson.children?.findIndex((c) => c.id === shelf.id) ?? 0) + 1 : 1;
  const caissonIndex = rootZone.type === 'vertical' ? (rootZone.children?.findIndex((c) => c.id === caisson.id) ?? 0) + 1 : 1;
  const compartmentIndex = shelf.type === 'vertical' && compartment ? (shelf.children?.findIndex((c) => c.id === compartment.id) ?? 0) + 1 : 1;

  const caissonLabel = `Caisson ${caissonIndex}`;
  const shelfLabel = `Étagère ${shelfIndex}`;

  return (
    <div className="space-y-2.5">
      <Accordion
        icon={CaissonsIcon}
        title="Diviser en caissons"
        summary={caissonCount ? `${caissonCount} caisson${caissonCount > 1 ? 's' : ''}` : 'Division personnalisée'}
        open={openStep === 1}
        onToggle={() => toggle(1)}
      >
        <div {...widthGlow}>
          <DivisionStepper
            icon={Columns3}
            label="Caissons"
            value={caissonCount}
            max={Math.max(caissonsSplit.maxParts, caissonCount ?? 1)}
            sizeLabel={caissonCount ? `Caissons de ${cm(partSize(rootInterior.width, caissonCount, caissonGap))} de large` : undefined}
            reason={caissonsSplit.reason}
            onChange={(count) => apply(rootZone, 'vertical', count)}
          />
        </div>
      </Accordion>

      <Accordion
        icon={ShelvesIcon}
        title="Ajout d'étagères"
        summary={`${caissonLabel} · ${shelfCount ?? '–'} étagère${(shelfCount ?? 0) > 1 ? 's' : ''}`}
        open={openStep === 2}
        onToggle={() => toggle(2)}
      >
        <p className="text-xs text-[#706F6C]">Cliquez sur un caisson du meuble pour le sélectionner.</p>
        <div {...heightGlow}>
          <DivisionStepper
            icon={Rows3}
            label="Étagères dans ce caisson"
            value={shelfCount}
            max={Math.max(shelvesSplit.maxParts, shelfCount ?? 1)}
            sizeLabel={shelfCount ? `Casiers de ${cm(partSize(caissonSize.height, shelfCount))} de haut` : undefined}
            reason={shelvesSplit.reason}
            blockedReason={shelvesGrid ? undefined : 'Ce caisson contient des groupes imbriqués : sélectionnez-en une colonne.'}
            onChange={(count) => apply(caisson, 'horizontal', count)}
          />
        </div>
      </Accordion>

      <Accordion
        icon={CompartmentsIcon}
        title="Ajout de compartiments"
        summary={`${shelfLabel} · ${dividerCount ?? '–'} compartiment${(dividerCount ?? 0) > 1 ? 's' : ''}`}
        open={openStep === 3}
        onToggle={() => toggle(3)}
      >
        <p className="text-xs text-[#706F6C]">Cliquez sur une étagère du meuble pour la sélectionner.</p>
        <div {...widthGlow}>
          <DivisionStepper
            icon={Columns3}
            label="Compartiments dans cette étagère"
            value={dividerCount}
            max={Math.max(dividersSplit.maxParts, dividerCount ?? 1)}
            sizeLabel={dividerCount ? `Compartiments de ${cm(partSize(shelfSize.width, dividerCount))} de large` : undefined}
            reason={dividersSplit.reason}
            onChange={(count) => apply(shelf, 'vertical', count)}
          />
        </div>
      </Accordion>


      <p className="text-[11px] leading-relaxed text-[#706F6C]">
        Astuce : glissez les séparateurs du plan, ou les poignées des planches dans la vue 3D, pour ajuster la taille des compartiments.
      </p>
    </div>
  );
}

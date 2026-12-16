import { useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Lightbulb, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { BACK_PANEL_GROOVE_M, BACK_PANEL_RENDER_THICKNESS_M } from '@/lib/configurator/drawerFacade';
import { PLANK_THICKNESS_MM } from '@/lib/configurator/planPlanks';
import { typeset } from '../steps/helpContent';
import { usePhone } from '../steps/StepHelp';

// Bulle « ? » à côté du titre « Plan du meuble » : elle explique comment lire les mesures du plan 2D (intérieur,
// extérieur, planches, profondeur). Même bulle que celle des étapes, mais propre au plan : on n'y feuillette rien.

// Le fond du meuble glisse dans une rainure, en retrait de cette distance (mm) de l'arrière réel (RAINURE_FOND_MM dans
// procedure_real.py du back, backPanelGroove dans ThreeCanvas) : la profondeur utile d'un tiroir s'en déduit
const BACK_PANEL_SETBACK_MM = Math.round(BACK_PANEL_GROOVE_M * 1000);
// Épaisseur du fond tel que le dessine la scène 3D
const BACK_PANEL_BOARD_MM = Math.round(BACK_PANEL_RENDER_THICKNESS_M * 1000);

// Exemple chiffré : une case de 529 mm de large à l'intérieur, entourée de deux planches
const EXAMPLE_INSIDE_MM = 529;
const EXAMPLE_OUTSIDE_MM = EXAMPLE_INSIDE_MM + 2 * PLANK_THICKNESS_MM;

// [terme, explication] : le terme est affiché en gras devant l'explication
type Entry = [term: string, text: string];

interface HelpSection {
  title: string;
  entries: Entry[];
}

const sections = (editable: boolean): HelpSection[] => [
  {
    title: 'Où lire les mesures',
    entries: [
      ['Dans une case', 'la taille intérieure : la place utile pour ranger, planches déduites.'],
      [
        'Autour du plan',
        `la taille extérieure de chaque caisson ou niveau, planches comprises : l'intérieur plus ${2 * PLANK_THICKNESS_MM} mm de planches. Par exemple ${EXAMPLE_INSIDE_MM} mm dedans, ${EXAMPLE_OUTSIDE_MM} mm dehors.`,
      ],
      ['Lignes en haut et à gauche', 'la largeur et la hauteur totales du meuble, socle, plateau et arrondis compris.'],
      ['Socle, plateau, arrondis', 'des bandes à part, à la même échelle, avec leur propre mesure.'],
    ],
  },
  {
    title: 'Les planches',
    entries: [
      ['Bandes hachurées', `les planches du meuble, de ${PLANK_THICKNESS_MM} mm d'épaisseur : côtés, dessus, dessous, cloisons et étagères.`],
      ['Entre deux caissons', `la cloison est double (2 × ${PLANK_THICKNESS_MM} mm) : chaque caisson a sa propre paroi.`],
      ['Dans un caisson', `une étagère ou une cloison est simple (${PLANK_THICKNESS_MM} mm). Deux tiroirs l'un sur l'autre n'ont pas de planche entre eux.`],
    ],
  },
  {
    title: 'La profondeur',
    entries: [
      ['Où la lire', "vu de face, le plan ne peut pas la dessiner : elle est écrite en haut à droite du plan, suivie de la profondeur utile. La première est la mesure totale du meuble, de l'avant à l'arrière."],
      [
        'Le fond',
        `il n'est pas collé à l'arrière : il glisse dans une rainure, en retrait de ${BACK_PANEL_SETBACK_MM} mm. La profondeur utile à l'intérieur est donc plus courte que la profondeur du meuble : elle va de l'avant du meuble au début de la plaque du fond, soit ${BACK_PANEL_SETBACK_MM} mm de rainure et ${BACK_PANEL_BOARD_MM} mm de fond en moins. C'est elle qui limite la longueur d'un tiroir.`,
      ],
      ...(editable
        ? ([['Changer une mesure', "double-cliquez (ou touchez deux fois) un nombre. Dans une case, tapez la taille intérieure ; sur une mesure extérieure, la taille extérieure : le plan retire les planches pour vous."]] as Entry[])
        : []),
    ],
  },
];

const TIPS = [
  "Une étagère simple compte pour les deux niveaux qu'elle sépare : la somme des hauteurs extérieures peut donc dépasser la hauteur totale du meuble.",
];

function PlanHelpPanel({ editable, sheet, onClose }: { editable: boolean; sheet: boolean; onClose: () => void }) {
  const Heading = sheet ? DialogPrimitive.Title : 'h4';
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className={`min-h-0 flex-1 overflow-y-auto px-4 pb-4 ${sheet ? 'pt-4' : 'pt-3'}`}>
        <div className="flex items-start justify-between gap-3">
          <p className="eyebrow pt-1 text-black/65">Aide · Plan 2D</p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer l’aide"
            className={`-mr-2 flex flex-none items-center justify-center text-black/65 transition-colors hover:text-black ${sheet ? 'h-10 w-10 -mt-2' : 'h-7 w-7'}`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <Heading className="text-base text-black">Lire le plan du meuble</Heading>
        <p className="mt-1 text-xs leading-relaxed text-black/65">
          {typeset("Le plan montre le meuble vu de face, à l'échelle. Toutes les mesures ne sont pas prises au même endroit : voici comment les lire.")}
        </p>

        {sections(editable).map((section) => (
          <div key={section.title}>
            <p className="eyebrow mt-4 text-black/65">{section.title}</p>
            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-black">
              {section.entries.map(([term, text]) => (
                <li key={term}>
                  <span className="font-medium">{typeset(term)}</span>
                  <span className="text-black/65">&nbsp;: {typeset(text)}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}

        <div className="mt-4 flex gap-2.5 border border-black/10 bg-am-mist/15 px-3 py-2.5" style={{ borderRadius: '2px' }}>
          <Lightbulb aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 flex-none text-am-navy" />
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-black">Bon à savoir</p>
            <ul className="mt-1 space-y-1 text-[11px] leading-relaxed text-black/65">
              {TIPS.map((tip) => (
                <li key={tip}>{typeset(tip)}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function PlanHelp({ editable = false }: { editable?: boolean }) {
  const [open, setOpen] = useState(false);
  const phone = usePhone();

  // Même bouton rond que celui des étapes
  const trigger = (
    <button
      type="button"
      aria-label="Aide : comment lire le plan du meuble"
      title="Comment lire le plan"
      className={`relative flex h-5 w-5 flex-none items-center justify-center border text-[11px] font-semibold leading-none transition-colors before:absolute before:-inset-2.5 before:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-am-navy focus-visible:ring-offset-2 ${
        open
          ? 'border-am-navy bg-am-navy text-white'
          : 'border-black/20 bg-white text-black/65 hover:border-am-navy hover:text-black'
      }`}
      style={{ borderRadius: '50%' }}
    >
      <span aria-hidden="true">?</span>
    </button>
  );

  const panel = <PlanHelpPanel editable={editable} sheet={phone} onClose={() => setOpen(false)} />;

  if (phone) {
    return (
      <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
        <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40" />
          <DialogPrimitive.Content
            aria-describedby={undefined}
            className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col border-t border-black/10 bg-white pb-[env(safe-area-inset-bottom)] text-black shadow-lg outline-none motion-safe:animate-[am-sheet-up_220ms_ease-out]"
          >
            {panel}
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="start"
        sideOffset={8}
        collisionPadding={12}
        aria-label="Aide du plan 2D"
        className="flex max-h-[min(36rem,var(--radix-popover-content-available-height))] w-[min(22rem,calc(100vw_-_1.5rem))] flex-col rounded-[2px] border-black/10 bg-white p-0 text-black shadow-lg"
      >
        {panel}
      </PopoverContent>
    </Popover>
  );
}

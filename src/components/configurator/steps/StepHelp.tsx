import { useEffect, useState, type KeyboardEvent } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { ArrowRight, BookOpen, ChevronLeft, ChevronRight, Lightbulb, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { CONFIG_STEPS, type ConfigStep } from './steps';
import { BASICS_HELP, STEP_HELP, type Gesture } from './helpContent';

// Bulle « ? » à côté du titre de l'étape : elle explique l'étape en cours, et l'on peut feuilleter les autres
// (et les bases du configurateur) sans quitter celle où l'on est.
type HelpPage = 'basics' | ConfigStep;
const PAGES: HelpPage[] = ['basics', ...CONFIG_STEPS.map((step) => step.id)];

// La bulle attire l'œil jusqu'à sa première ouverture, retenue d'une visite à l'autre
const HELP_SEEN_KEY = 'archimeuble:configurator-help-seen';

// Téléphone : une bulle n'y laisse que quelques lignes lisibles, l'aide s'ouvre en panneau par le bas
const PHONE_QUERY = '(max-width: 639px)';

const pad = (n: number) => String(n).padStart(2, '0');

export function usePhone() {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const media = window.matchMedia?.(PHONE_QUERY);
    if (!media) return;
    const update = () => setPhone(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return phone;
}

interface StepHelpProps {
  activeStep: ConfigStep;
  onGoToStep: (step: ConfigStep) => void;
}

export default function StepHelp({ activeStep, onGoToStep }: StepHelpProps) {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState<HelpPage>(activeStep);
  const [attention, setAttention] = useState(false);
  const phone = usePhone();

  useEffect(() => {
    try {
      setAttention(localStorage.getItem(HELP_SEEN_KEY) !== '1');
    } catch {}
  }, []);

  const changeOpen = (next: boolean) => {
    // Chaque ouverture explique l'étape où l'on est
    if (next) {
      setPage(activeStep);
      setAttention(false);
      try {
        localStorage.setItem(HELP_SEEN_KEY, '1');
      } catch {}
    }
    setOpen(next);
  };

  const trigger = (
    <button
      type="button"
      aria-label="Aide : comment faire cette étape"
      title="Aide sur cette étape"
      className={`relative flex h-5 w-5 flex-none items-center justify-center border text-[11px] font-semibold leading-none transition-colors before:absolute before:-inset-2.5 before:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-am-navy focus-visible:ring-offset-2 ${
        open || attention
          ? 'border-am-navy bg-am-navy text-white'
          : 'border-black/20 bg-white text-black/65 hover:border-am-navy hover:text-black'
      }`}
      style={{ borderRadius: '50%' }}
    >
      {attention && (
        <span aria-hidden="true" className="absolute inset-0 bg-am-navy/40 motion-safe:animate-ping" style={{ borderRadius: '50%' }} />
      )}
      <span aria-hidden="true" className="relative">
        ?
      </span>
    </button>
  );

  const panel = (
    <HelpPanel
      page={page}
      onPageChange={setPage}
      activeStep={activeStep}
      onGoToStep={onGoToStep}
      onClose={() => setOpen(false)}
      sheet={phone}
    />
  );

  if (phone) {
    return (
      <DialogPrimitive.Root open={open} onOpenChange={changeOpen}>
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
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="start"
        sideOffset={8}
        collisionPadding={12}
        aria-label="Aide du configurateur"
        className="flex max-h-[min(36rem,var(--radix-popover-content-available-height))] w-[min(22rem,calc(100vw_-_1.5rem))] flex-col rounded-[2px] border-black/10 bg-white p-0 text-black shadow-lg"
      >
        {panel}
      </PopoverContent>
    </Popover>
  );
}

interface HelpPanelProps {
  page: HelpPage;
  onPageChange: (page: HelpPage) => void;
  activeStep: ConfigStep;
  onGoToStep: (step: ConfigStep) => void;
  onClose: () => void;
  // Panneau du bas sur téléphone : son titre est celui de la fenêtre pour les lecteurs d'écran
  sheet: boolean;
}

function HelpPanel({ page, onPageChange, activeStep, onGoToStep, onClose, sheet }: HelpPanelProps) {
  const index = PAGES.indexOf(page);
  const turnPage = (offset: number) => {
    const next = PAGES[index + offset];
    if (next !== undefined) onPageChange(next);
  };
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      turnPage(event.key === 'ArrowLeft' ? -1 : 1);
    }
  };

  const step = page === 'basics' ? null : CONFIG_STEPS[page - 1];
  const content = page === 'basics' ? BASICS_HELP : STEP_HELP[page];
  const title = step ? step.title : BASICS_HELP.title;
  // Étape feuilletée qui n'est pas celle où l'on est : on propose d'y aller
  const otherStep = step && step.id !== activeStep ? step : null;
  const Heading = sheet ? DialogPrimitive.Title : 'h4';

  return (
    <div className="flex min-h-0 flex-1 flex-col" onKeyDown={handleKeyDown}>
      <div className={`min-h-0 flex-1 overflow-y-auto px-4 pb-4 ${sheet ? 'pt-4' : 'pt-3'}`}>
        <div className="flex items-start justify-between gap-3">
          <p className="eyebrow pt-1 text-black/65">
            {step ? `Aide · Étape ${pad(step.id)} / ${pad(CONFIG_STEPS.length)}` : 'Aide · Les bases'}
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer l’aide"
            className={`-mr-2 flex flex-none items-center justify-center text-black/65 transition-colors hover:text-black ${sheet ? 'h-10 w-10 -mt-2' : 'h-7 w-7'}`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <Heading className="text-base text-black">{title}</Heading>
        <p className="mt-1 text-xs leading-relaxed text-black/65">{content.purpose}</p>

        <p className="eyebrow mt-4 text-black/65">Comment faire</p>
        <ol className="mt-2 space-y-2">
          {content.actions.map((action, i) => (
            <li key={action} className="flex gap-2.5 text-xs leading-relaxed text-black">
              <span
                aria-hidden="true"
                className="mt-px flex h-[18px] w-[18px] flex-none items-center justify-center border border-am-navy font-mono text-[10px] text-am-navy"
                style={{ borderRadius: '50%' }}
              >
                {i + 1}
              </span>
              <span>{action}</span>
            </li>
          ))}
        </ol>

        {page === 'basics' && (
          <>
            <p className="eyebrow mt-4 text-black/65">Dans la vue 3D</p>
            <GestureList items={BASICS_HELP.gestures.mouse} className="pointer-coarse:hidden" />
            <GestureList items={BASICS_HELP.gestures.touch} className="hidden pointer-coarse:block" />
          </>
        )}

        {content.tips && content.tips.length > 0 && (
          <div className="mt-4 flex gap-2.5 border border-black/10 bg-am-mist/15 px-3 py-2.5" style={{ borderRadius: '2px' }}>
            <Lightbulb aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 flex-none text-am-navy" />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-black">Bon à savoir</p>
              <ul className="mt-1 space-y-1 text-[11px] leading-relaxed text-black/65">
                {content.tips.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>

      {/* Hors de la zone qui défile : le bouton reste visible même quand l'aide est longue */}
      {otherStep && (
        <div className="flex-none border-t border-black/10 px-4 pt-3">
          <button
            type="button"
            onClick={() => onGoToStep(otherStep.id)}
            className="flex w-full items-center justify-center gap-1.5 bg-am-navy px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-am-navy/90"
            style={{ borderRadius: '2px' }}
          >
            Aller à l’étape {otherStep.id}&nbsp;: {otherStep.label}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <nav
        aria-label="Pages de l’aide"
        className={`flex flex-none items-center justify-between gap-1 px-1.5 py-1.5 ${otherStep ? '' : 'border-t border-black/10'}`}
      >
        <button
          type="button"
          onClick={() => turnPage(-1)}
          disabled={index === 0}
          aria-label="Page précédente de l’aide"
          className="flex h-9 w-9 flex-none items-center justify-center text-black/65 transition-colors hover:text-black disabled:cursor-not-allowed disabled:opacity-30"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <ol className="flex items-center gap-0.5">
          {PAGES.map((item) => {
            const shown = item === page;
            const current = item === activeStep;
            const label =
              item === 'basics'
                ? 'Les bases'
                : `Étape ${item} : ${CONFIG_STEPS[item - 1].label}${current ? ' (étape en cours)' : ''}`;
            return (
              <li key={item}>
                <button
                  type="button"
                  onClick={() => onPageChange(item)}
                  aria-label={label}
                  aria-current={shown ? 'page' : undefined}
                  title={label}
                  className={`flex h-[22px] w-[22px] items-center justify-center border font-mono text-[10px] transition-colors ${
                    shown
                      ? 'border-am-navy bg-am-navy text-white'
                      : current
                        ? 'border-am-navy bg-white text-black'
                        : 'border-transparent text-black/65 hover:border-black/20 hover:text-black'
                  }`}
                  style={{ borderRadius: '50%' }}
                >
                  {item === 'basics' ? <BookOpen aria-hidden="true" className="h-3 w-3" /> : item}
                </button>
              </li>
            );
          })}
        </ol>

        <button
          type="button"
          onClick={() => turnPage(1)}
          disabled={index === PAGES.length - 1}
          aria-label="Page suivante de l’aide"
          className="flex h-9 w-9 flex-none items-center justify-center text-black/65 transition-colors hover:text-black disabled:cursor-not-allowed disabled:opacity-30"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </nav>
    </div>
  );
}

function GestureList({ items, className }: { items: Gesture[]; className: string }) {
  return (
    <ul className={`mt-2 space-y-1 text-xs leading-relaxed text-black ${className}`}>
      {items.map(([gesture, effect]) => (
        <li key={gesture}>
          <span className="font-medium">{gesture}</span>
          <span className="text-black/65">&nbsp;: {effect}</span>
        </li>
      ))}
    </ul>
  );
}

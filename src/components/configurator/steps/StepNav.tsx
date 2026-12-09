/* ****************************************
 * 
 * Navigation between the steps of the configurator.
 * 
 * ******************************************/


import { Check } from 'lucide-react';
import type { ConfigStep, StepDefinition } from './steps';

interface StepNavProps {
  steps: StepDefinition[];
  activeStep: ConfigStep;
  visited: ReadonlySet<ConfigStep>;
  onSelect: (step: ConfigStep) => void;
}

export default function StepNav({ steps, activeStep, visited, onSelect }: StepNavProps) {
  const activeIndex = Math.max(0, steps.findIndex((step) => step.id === activeStep));
  const inset = 50 / steps.length;
  const progress = steps.length > 1 ? (activeIndex / (steps.length - 1)) * 100 : 0;

  return (
    <nav aria-label="Étapes de configuration">
      <ol className="relative grid" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
        <span
          aria-hidden="true"
          className="absolute top-[15px] h-px bg-black/10"
          style={{ left: `${inset}%`, right: `${inset}%` }}
        >
          <span
            className="block h-full bg-am-navy transition-[width] duration-300 ease-out"
            style={{ width: `${progress}%` }}
          />
        </span>

        {steps.map((step) => {
          const Icon = step.icon;
          const isActive = step.id === activeStep;
          const isDone = !isActive &&  visited.has(step.id);

          return (
            <li key={step.id} className="relative flex justify-center">
              <button
                type="button"
                onClick={() => onSelect(step.id)}
                aria-current={isActive ? 'step' : undefined}
                className="group flex w-full flex-col items-center gap-1.5 px-0.5 pb-1 outline-none"
              >
                <span
                  className={`relative z-10 flex h-[30px] w-[30px] items-center justify-center border font-mono text-[11px] transition-all duration-200 group-focus-visible:ring-2 group-focus-visible:ring-am-navy group-focus-visible:ring-offset-2 ${
                    isActive
                      ? 'scale-110 border-am-navy bg-am-navy text-white shadow-sm'
                      : isDone
                        ? 'border-am-navy bg-white text-black'
                        : 'border-black/10 bg-white text-black/45 group-hover:border-am-navy group-hover:text-black'
                  }`}
                  style={{ borderRadius: '50%' }}
                >
                  {Icon ? <Icon aria-hidden="true" className="h-[15px] w-[15px]" strokeWidth={1.75} /> : step.id}
                </span>
                <span
                  className={`text-center text-[10px] leading-tight transition-colors sm:text-[11px] ${
                    isActive ? 'font-semibold text-black' : 'font-medium text-black/65 group-hover:text-black'
                  }`}
                >
                  {/* Le numéro reste dit aux lecteurs d'écran : le pictogramme ne le montre plus */}
                  {Icon && <span className="sr-only">Étape {step.id} : </span>}
                  {step.label}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

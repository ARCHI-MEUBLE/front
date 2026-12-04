import type { ReactNode } from 'react';
import type { StepDefinition } from './steps';

interface StepIntroProps {
  step: StepDefinition;
  total: number;
  // Bulle d'aide posée à côté du titre (configurateur de meuble)
  help?: ReactNode;
}

export default function StepIntro({ step, total, help }: StepIntroProps) {
  const pad = (n: number) => String(n).padStart(2, '0');

  return (
    <div>
      <p className="eyebrow text-black/65">
        Étape {pad(step.id)} / {pad(total)}
      </p>
      <div className="mt-1 flex items-center gap-2.5">
        <h3 className="text-lg text-black">{step.title}</h3>
        {help}
      </div>
      <p className="mt-1 text-xs leading-relaxed text-black/65">{step.hint}</p>
    </div>
  );
}

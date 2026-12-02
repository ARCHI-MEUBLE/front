import { Check } from 'lucide-react';
import type { ProgressStep } from '@/lib/orderProgress';

// Étapes de suivi d'une commande (devis accepté ou commande du panier), cochées au fur et à mesure
export function OrderProgressSteps({ steps }: { steps: ProgressStep[] }) {
  return (
    <ol className="flex flex-col gap-3">
      {steps.map((step) => (
        <li key={step.label} className="flex items-center gap-3">
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${step.done ? 'border-am-navy bg-am-navy text-white' : 'border-black/20 text-transparent'}`}
          >
            <Check className="h-4 w-4" />
          </span>
          <span className={step.done ? 'font-medium' : 'text-black/65'}>{step.label}</span>
          {step.detail && <span className="text-sm text-black/60">{step.detail}</span>}
        </li>
      ))}
    </ol>
  );
}

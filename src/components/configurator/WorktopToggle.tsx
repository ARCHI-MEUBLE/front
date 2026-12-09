import { PanelTop } from 'lucide-react';
import { WORKTOP_THICKNESS_M } from '@/lib/configurator/zoneBounds';
import type { MountingStyle, WorktopJoint } from '@/lib/configurator/worktop';

const WORKTOP_THICKNESS_MM = Math.round(WORKTOP_THICKNESS_M * 1000);

interface WorktopToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  // Montage des façades : la jonction avec les façades ne se choisit qu'en applique
  mountingStyle: MountingStyle;
  joint: WorktopJoint;
  onJointChange: (joint: WorktopJoint) => void;
}

// Vues de côté (l'avant du meuble est à droite) : le caisson, une porte posée devant lui et le plateau dessus
const JOINTS: { id: WorktopJoint; label: string; description: string; visual: React.ReactNode }[] = [
  {
    id: 'overhang',
    label: 'Plateau avancé',
    description: 'Il recouvre les façades par le haut',
    visual: (
      <svg width="40" height="30" viewBox="0 0 32 24" fill="none" aria-hidden="true">
        <rect x="4" y="9" width="18" height="13" stroke="currentColor" strokeWidth="1.5" />
        <rect x="22" y="9" width="3" height="13" fill="currentColor" opacity="0.3" />
        <rect x="22" y="9" width="3" height="13" stroke="currentColor" strokeWidth="1.5" />
        <rect x="2" y="5" width="25" height="4" fill="currentColor" opacity="0.6" />
        <rect x="2" y="5" width="25" height="4" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    ),
  },
  {
    id: 'tall-doors',
    label: 'Façades plus hautes',
    description: 'Elles couvrent le côté du plateau',
    visual: (
      <svg width="40" height="30" viewBox="0 0 32 24" fill="none" aria-hidden="true">
        <rect x="4" y="9" width="18" height="13" stroke="currentColor" strokeWidth="1.5" />
        <rect x="4" y="5" width="18" height="4" fill="currentColor" opacity="0.6" />
        <rect x="4" y="5" width="18" height="4" stroke="currentColor" strokeWidth="1.5" />
        <rect x="22" y="5" width="3" height="17" fill="currentColor" opacity="0.3" />
        <rect x="22" y="5" width="3" height="17" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    ),
  },
];

// Plateau de meuble : un seul interrupteur pour tout le meuble, sous le montage des façades (étape Portes & tiroirs).
// Activé, une planche se pose sur le dessus, comme un plan de travail de cuisine (voir lib/configurator/worktop.ts).
// En applique, un mini sous-menu propose comment elle rejoint les façades (portes et tiroirs). Même présentation que la pose et le
// montage (InstallationToggle) pour l'interrupteur, et que le montage des façades pour les deux pictogrammes.
export default function WorktopToggle({ checked, onChange, mountingStyle, joint, onJointChange }: WorktopToggleProps) {
  return (
    <div className="space-y-2.5">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`flex w-full items-center gap-3 border-2 p-3 text-left transition-colors duration-200 ${
          checked ? 'border-am-navy bg-am-navy/5' : 'border-black/10 bg-white hover:border-am-navy'
        }`}
        style={{ borderRadius: '2px' }}
      >
        <PanelTop className={`h-5 w-5 flex-none ${checked ? 'text-am-navy' : 'text-black/65'}`} aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-semibold leading-tight text-black">Plateau de meuble</span>
          <span className="mt-0.5 block text-[11px] leading-snug text-black/65">
            {checked
              ? `Une planche de ${WORKTOP_THICKNESS_MM} mm couvre le dessus, comme un plan de travail, comprise dans la hauteur totale.`
              : 'Ajoutez une planche sur le dessus du meuble, comme un plan de travail de cuisine.'}
          </span>
        </span>
        <span
          aria-hidden="true"
          className={`relative inline-flex h-5 w-9 flex-none items-center rounded-full transition-colors ${checked ? 'bg-am-navy' : 'bg-black/20'}`}
        >
          <span
            className={`block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${checked ? 'translate-x-[18px]' : 'translate-x-0.5'}`}
          />
        </span>
      </button>

      {checked && mountingStyle === 'applique' && (
        <div role="radiogroup" aria-label="Jonction du plateau avec les façades" className="grid grid-cols-2 gap-2.5">
          {JOINTS.map((option) => {
            const isActive = joint === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={isActive}
                onClick={() => onJointChange(option.id)}
                className={`flex flex-col items-center gap-2 border-2 p-3 transition-all ${
                  isActive
                    ? 'border-am-navy bg-am-navy text-white'
                    : 'border-black/10 bg-white text-black hover:border-am-navy'
                }`}
                style={{ borderRadius: '4px' }}
              >
                <span className="opacity-90">{option.visual}</span>
                <span className="text-center">
                  <span className="block text-[13px] font-semibold leading-tight">{option.label}</span>
                  <span className={`mt-0.5 block text-[11px] leading-tight ${isActive ? 'text-white/70' : 'text-black/65'}`}>
                    {option.description}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

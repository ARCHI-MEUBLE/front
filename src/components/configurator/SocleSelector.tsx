/* ****************************************
 *
 * Socle and foot selection.
 *
 *
 * ******************************************/

import { useEffect, useState } from 'react';
import { PLINTH_HEIGHTS_MM, parsePlinthHeight } from '@/lib/configurator/plinth';

// Accès désactivé pour l'instant (aucune géométrie 3D derrière) : la fonction reste en place,
// prête à être réactivée, mais le panneau ne s'affiche plus tant que c'est à false.
const DEFONCE_PLINTHE_ENABLED = false;

// Pieds métal désactivés : la tuile n'est plus proposée, mais le rendu 3D, le récap et le texte de génération
// restent en place pour les configurations déjà enregistrées. À true, la tuile redevient choisissable.
const METAL_FEET_ENABLED = false;

// Largeur (profondeur) de la défonce : jamais plus que 50 mm
const DEFONCE_MAX_WIDTH_MM = 50;

interface SocleSelectorProps {
  value: string;
  onChange: (value: string) => void;
  // Hauteur (mm) du caisson bois : une des PLINTH_HEIGHTS_MM, choisie avec le slider qui apparaît sous « Caisson bois »
  height: number;
  onHeightChange: (value: number) => void;
  // Défonce pour plinthe (mm) : n'a de sens que pour un caisson bois ('wood')
  defonceHeight: number;
  defonceWidth: number;
  onDefonceHeightChange: (value: number) => void;
  onDefonceWidthChange: (value: number) => void;
}

const SOCLE_OPTIONS = [
  {
    id: 'none',
    label: 'Posé au sol',
    description: 'Sans pieds',
    visual: (
      <svg viewBox="0 0 80 50" className="h-full w-full">
        <rect x="10" y="10" width="60" height="35" fill="currentColor" opacity="0.1" stroke="currentColor" strokeWidth="1.5" />
        <line x1="10" y1="45" x2="70" y2="45" stroke="currentColor" strokeWidth="2" />
      </svg>
    ),
  },
  {
    id: 'wood',
    label: 'Caisson bois',
    description: 'Plinthe assortie',
    visual: (
      <svg viewBox="0 0 80 50" className="h-full w-full">
        <rect x="10" y="5" width="60" height="30" fill="currentColor" opacity="0.1" stroke="currentColor" strokeWidth="1.5" />
        <rect x="10" y="35" width="60" height="10" fill="currentColor" opacity="0.2" stroke="currentColor" strokeWidth="1.5" />
        <line x1="10" y1="45" x2="70" y2="45" stroke="currentColor" strokeWidth="2" />
      </svg>
    ),
  },
  {
    id: 'metal',
    label: 'Pieds métal',
    description: 'Métal noir',
    visual: (
      <svg viewBox="0 0 80 50" className="h-full w-full">
        <rect x="10" y="5" width="60" height="30" fill="currentColor" opacity="0.1" stroke="currentColor" strokeWidth="1.5" />
        <rect x="15" y="35" width="4" height="12" fill="currentColor" />
        <rect x="61" y="35" width="4" height="12" fill="currentColor" />
        <line x1="10" y1="47" x2="70" y2="47" stroke="currentColor" strokeWidth="1" strokeDasharray="2" opacity="0.3" />
      </svg>
    ),
  },
];

// Champ mm éditable à la main : on garde la saisie en cours en local, on ne la valide (et clampe à
// un entier entre 0 et `max`) qu'à la sortie du champ, pour ne pas gêner la frappe (effacer, retaper...).
function MmField({ label, value, onChange, max }: { label: string; value: number; onChange: (value: number) => void; max: number }) {
  const [text, setText] = useState(String(value));

  useEffect(() => {
    setText(String(value));
  }, [value]);

  const commit = () => {
    const parsed = parseInt(text, 10);
    if (!isNaN(parsed)) {
      const clamped = Math.min(max, Math.max(0, parsed));
      onChange(clamped);
      setText(String(clamped));
    } else {
      setText(String(value));
    }
  };

  return (
    <label className="flex items-center justify-between gap-2">
      <span className="text-[11px] font-medium text-black">{label}</span>
      <span className="flex items-center gap-1.5">
        <input
          type="text"
          inputMode="numeric"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          className="w-16 border-2 border-black/10 bg-white px-1.5 py-1 text-right font-mono text-[12px] text-black outline-none transition-colors hover:border-am-navy focus:border-am-navy"
          style={{ borderRadius: '2px' }}
        />
        <span className="text-[10px] text-black/65">mm</span>
      </span>
    </label>
  );
}

// Slider à crans : une position par hauteur proposée (80, 100, 120, 150 mm), pas de valeur intermédiaire. Les hauteurs
// sont aussi cliquables sous le curseur, alignées sur les crans.
function PlinthHeightSlider({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const current = parsePlinthHeight(value);
  const index = PLINTH_HEIGHTS_MM.indexOf(current);
  const last = PLINTH_HEIGHTS_MM.length - 1;
  // Le centre du curseur (20 px de large) ne va jamais jusqu'au bord de la piste : repères calés sur ses crans
  const notch = (position: number) => `calc(10px + (100% - 20px) * ${position / last})`;

  return (
    <div className="border border-black/10 bg-white p-3" style={{ borderRadius: '2px' }}>
      <div className="mb-2 flex items-center justify-between">
        <label htmlFor="plinth-height" className="text-[13px] font-semibold text-black">
          Hauteur du caisson
        </label>
        <span className="font-mono text-[12px] text-black">{current} mm</span>
      </div>

      <div className="relative py-1">
        <input
          id="plinth-height"
          type="range"
          min={0}
          max={last}
          step={1}
          value={index}
          onChange={(e) => onChange(PLINTH_HEIGHTS_MM[parseInt(e.target.value, 10)] ?? current)}
          aria-valuetext={`${current} mm`}
          className="plinth-slider w-full"
        />
        <div
          className="pointer-events-none absolute left-0 top-1/2 h-1 -translate-y-1/2 bg-am-navy"
          style={{ width: notch(index), borderRadius: '2px' }}
        />
      </div>

      <div className="relative mt-1 h-4">
        {PLINTH_HEIGHTS_MM.map((height, position) => (
          <button
            key={height}
            type="button"
            onClick={() => onChange(height)}
            aria-label={`Hauteur de ${height} mm`}
            className={`absolute -translate-x-1/2 text-[11px] leading-none transition-colors ${
              height === current ? 'font-semibold text-am-navy' : 'text-black/65 hover:text-am-navy'
            }`}
            style={{ left: notch(position) }}
          >
            {height}
          </button>
        ))}
      </div>

      <style jsx>{`
        .plinth-slider {
          -webkit-appearance: none;
          appearance: none;
          height: 4px;
          background: rgba(0, 0, 0, 0.12);
          border-radius: 2px;
          cursor: pointer;
        }
        .plinth-slider::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 20px;
          height: 20px;
          background: var(--am-navy);
          border: 2px solid #ffffff;
          border-radius: 3px;
          cursor: pointer;
          box-shadow: 0 2px 4px rgba(0, 0, 0, 0.15);
          transition: transform 150ms ease;
        }
        .plinth-slider::-webkit-slider-thumb:hover {
          transform: scale(1.1);
        }
        .plinth-slider::-moz-range-thumb {
          width: 20px;
          height: 20px;
          background: var(--am-navy);
          border: 2px solid #ffffff;
          border-radius: 3px;
          cursor: pointer;
          box-shadow: 0 2px 4px rgba(0, 0, 0, 0.15);
        }
        .plinth-slider::-moz-range-track {
          height: 6px;
          background: transparent;
        }
      `}</style>
    </div>
  );
}

export default function SocleSelector({ value, onChange, height, onHeightChange, defonceHeight, defonceWidth, onDefonceHeightChange, onDefonceWidthChange }: SocleSelectorProps) {
  // Une configuration déjà posée sur des pieds métal garde sa tuile (active), sinon rien ne dirait ce qui est appliqué
  const options = SOCLE_OPTIONS.filter((option) => option.id !== 'metal' || METAL_FEET_ENABLED || value === 'metal');

  return (
    <div className="space-y-2.5">
      <div className={`grid gap-2.5 ${options.length > 2 ? 'grid-cols-3' : 'grid-cols-2'}`}>
        {options.map((option) => {
          const isActive = value === option.id;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => onChange(option.id)}
              aria-pressed={isActive}
              className={`flex flex-col items-center border-2 p-3 transition-all duration-200 ${
                isActive
                  ? 'border-am-navy bg-am-navy text-white'
                  : 'border-black/10 bg-white text-black hover:border-am-navy'
              }`}
              style={{ borderRadius: '2px' }}
            >
              <div className={`mb-2 h-8 w-12 ${isActive ? 'text-white' : 'text-black'}`}>
                {option.visual}
              </div>
              <span className="text-[13px] font-semibold leading-tight">{option.label}</span>
              <span className={`mt-0.5 text-[11px] leading-tight ${isActive ? 'text-white/70' : 'text-black/65'}`}>
                {option.description}
              </span>
            </button>
          );
        })}
      </div>

      {value === 'wood' && <PlinthHeightSlider value={height} onChange={onHeightChange} />}

      {DEFONCE_PLINTHE_ENABLED && value === 'wood' && (
        <div className="border border-black/10 bg-white p-3" style={{ borderRadius: '2px' }}>
          <p className="mb-2 text-[13px] font-semibold text-black">Défonce pour plinthe</p>
          <div className="space-y-2">
            {/* Hauteur de la défonce : jamais plus que la hauteur choisie du caisson bois, sinon elle en sortirait */}
            <MmField label="Hauteur" value={defonceHeight} onChange={onDefonceHeightChange} max={parsePlinthHeight(height)} />
            <MmField label="Largeur" value={defonceWidth} onChange={onDefonceWidthChange} max={DEFONCE_MAX_WIDTH_MM} />
          </div>
        </div>
      )}
    </div>
  );
}

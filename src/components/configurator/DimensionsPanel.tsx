import { useCallback, useEffect, useState } from 'react';
import { DIMENSION_LIMITS, PANEL_MAX_LENGTH_MM } from '@/lib/configurator/constraints';
import { dimensionFieldHandlers, setActiveDimension, type DimensionAxis } from '@/lib/configurator/activeDimension';

/* ****************************************
 * 
 * A panel for adjusting the dimensions.
 * It includes inputs for width, depth, and height, each with a slider and a text input.
 *
 * 
 * ******************************************/
interface DimensionInputProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step: number;
  unit: string;
  hint?: string;
  // Cote du plan 2D éclairée pendant le réglage (la profondeur n'y figure pas : vue de face)
  axis?: DimensionAxis;
}

function DimensionInput({ label, value, onChange, min, max, step, unit, hint, axis }: DimensionInputProps) {
  const [inputValue, setInputValue] = useState(String(value));
  const glow = axis ? dimensionFieldHandlers({ scope: 'furniture', axis }) : {};

  useEffect(() => {
    if (!axis) return;
    return () => setActiveDimension(null);
  }, [axis]);

  useEffect(() => {
    setInputValue(String(value));
  }, [value]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setInputValue(raw);
  };

  const handleInputBlur = () => {
    const parsed = parseInt(inputValue, 10);
    if (!isNaN(parsed)) {
      const clamped = Math.max(min, Math.min(max, parsed));
      onChange(clamped);
      setInputValue(String(clamped));
    } else {
      setInputValue(String(value));
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      (e.target as HTMLInputElement).blur();
    }
  };

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newValue = parseInt(e.target.value, 10);
    onChange(newValue);
  };

  const percentage = Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));

  return (
    <div className="space-y-1.5" {...glow}>
      <div className="flex items-center justify-between">
        <label className="text-[11px] font-medium text-black">{label}</label>
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            inputMode="numeric"
            value={inputValue}
            onChange={handleInputChange}
            onBlur={handleInputBlur}
            onKeyDown={handleKeyDown}
            className="w-14 border-2 border-black/10 bg-white px-1.5 py-0.5 text-right font-mono text-[11px] text-black outline-none transition-colors hover:border-am-navy focus:border-am-navy"
            style={{ borderRadius: '2px' }}
          />
          <span className="text-[10px] text-black/65">{unit}</span>
        </div>
      </div>

      <div className="relative py-1">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={handleSliderChange}
          className="dimension-slider w-full"
        />
        <div
          className="pointer-events-none absolute top-1/2 left-0 h-1 -translate-y-1/2 bg-am-navy"
          style={{ width: `${percentage}%`, borderRadius: '2px' }}
        />
      </div>
      {hint && <p className="text-[10px] text-black/65">{hint}</p>}

      <style jsx>{`
        .dimension-slider {
          -webkit-appearance: none;
          appearance: none;
          height: 4px;
          background: rgba(0, 0, 0, 0.12);
          border-radius: 2px;
          cursor: pointer;
        }
        .dimension-slider::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 20px;
          height: 20px;
          background: var(--am-navy);
          border: 2px solid #FFFFFF;
          border-radius: 3px;
          cursor: pointer;
          box-shadow: 0 2px 4px rgba(0,0,0,0.15);
          transition: transform 150ms ease;
        }
        .dimension-slider::-webkit-slider-thumb:hover {
          transform: scale(1.1);
        }
        .dimension-slider::-moz-range-thumb {
          width: 20px;
          height: 20px;
          background: var(--am-navy);
          border: 2px solid #FFFFFF;
          border-radius: 3px;
          cursor: pointer;
          box-shadow: 0 2px 4px rgba(0,0,0,0.15);
        }
        .dimension-slider::-moz-range-track {
          height: 6px;
          background: transparent;
        }
      `}</style>
    </div>
  );
}

interface DimensionsPanelProps {
  width: number;
  depth: number;
  height: number;
  onWidthChange: (value: number) => void;
  onDepthChange: (value: number) => void;
  onHeightChange: (value: number) => void;
}

export default function DimensionsPanel({
  width,
  depth,
  height,
  onWidthChange,
  onDepthChange,
  onHeightChange,
}: DimensionsPanelProps) {
  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between border-b border-black/10 pb-2">
        <h3 className="text-xs text-black">Dimensions extérieures</h3>
        <span className="font-mono text-[10px] text-black/65">{width} × {depth} × {height} mm</span>
      </div>

      <DimensionInput
        label="Largeur"
        axis="width"
        value={width}
        onChange={onWidthChange}
        min={DIMENSION_LIMITS.width.min}
        max={DIMENSION_LIMITS.width.max}
        step={10}
        unit="mm"
        hint={`De ${DIMENSION_LIMITS.width.min} à ${DIMENSION_LIMITS.width.max} mm. Au-delà de ${PANEL_MAX_LENGTH_MM} mm, le dessus et le dessous sont en plusieurs panneaux, joints au-dessus d'une séparation.`}
      />

      <DimensionInput
        label="Profondeur"
        value={depth}
        onChange={onDepthChange}
        min={DIMENSION_LIMITS.depth.min}
        max={DIMENSION_LIMITS.depth.max}
        step={10}
        unit="mm"
        hint={`De ${DIMENSION_LIMITS.depth.min} à ${DIMENSION_LIMITS.depth.max} mm.`}
      />

      <DimensionInput
        label="Hauteur"
        axis="height"
        value={height}
        onChange={onHeightChange}
        min={DIMENSION_LIMITS.height.min}
        max={DIMENSION_LIMITS.height.max}
        step={10}
        unit="mm"
        hint={`Hauteur totale, pieds compris : ${DIMENSION_LIMITS.height.max} mm maximum.`}
      />
    </div>
  );
}

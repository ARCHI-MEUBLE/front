import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ScreenHtml } from './ScreenHtml';
import type { Zone } from '@/components/configurator/ZoneEditor/types';
import { getZoneBox, type FurnitureLayout } from '@/lib/configurator/zoneBounds';
import { parsePlanLength } from '@/lib/configurator/planDimensions';
import type { ResizeAxis } from '@/lib/configurator/zoneResize';

// Cotes intérieures (largeur L, hauteur H) de la partie sélectionnée, dessinées sur sa face avant comme sur un plan :
// la place réellement disponible, d'un panneau à l'autre. Un clic sur une cote permet de taper la valeur voulue
// (« 40 cm », « 400 », « 0,4 m ») quand l'étape le permet ; la saisie suit les mêmes règles que le plan 2D.

const COLOR = '#3B3E58';
const LINE = 0.004;
const TICK = 0.03;
// Retrait des lignes de cote depuis les bords intérieurs, et avancée devant les façades
const INSET = 0.035;
const FRONT = 0.04;

interface SelectionDimensionsProps {
  rootZone: Zone;
  zoneId: string;
  layout: FurnitureLayout;
  onResize?: (zoneId: string, axis: ResizeAxis, interiorMm: number) => void;
}

// Trait de cote : toujours visible, même derrière une porte fermée
function Bar({ position, size }: { position: [number, number, number]; size: [number, number, number] }) {
  return (
    <mesh position={position} renderOrder={20}>
      <boxGeometry args={size} />
      <meshBasicMaterial color={COLOR} depthTest={false} transparent opacity={0.9} toneMapped={false} />
    </mesh>
  );
}

function DimensionValue({ axis, valueMm, onCommit }: { axis: ResizeAxis; valueMm: number; onCommit?: (mm: number) => void }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const [invalid, setInvalid] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const letter = axis === 'width' ? 'L' : 'H';
  const name = axis === 'width' ? 'Largeur intérieure' : 'Hauteur intérieure';

  useEffect(() => {
    if (editing) input.current?.select();
  }, [editing]);

  const commit = () => {
    const value = parsePlanLength(text);
    if (value === null) {
      setInvalid(true);
      return;
    }
    setEditing(false);
    if (value !== valueMm) onCommit?.(value);
  };

  const handleKey = (event: KeyboardEvent<HTMLInputElement>) => {
    event.stopPropagation();
    if (event.key === 'Enter') commit();
    if (event.key === 'Escape') setEditing(false);
  };

  if (editing) {
    return (
      <span className="flex items-center gap-1 rounded-sm bg-white px-1.5 py-1 shadow-lg ring-2 ring-am-navy">
        <span className="font-mono text-[11px] text-black/60">{letter}</span>
        <input
          ref={input}
          aria-label={`${name} (mm, cm ou m)`}
          aria-invalid={invalid || undefined}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setInvalid(false);
          }}
          onKeyDown={handleKey}
          onBlur={() => setEditing(false)}
          className={`w-[72px] bg-transparent font-mono text-[12px] outline-none ${invalid ? 'text-red-700' : 'text-black'}`}
        />
      </span>
    );
  }

  const label = `${letter} ${valueMm} mm`;
  if (!onCommit) {
    return (
      <span className="whitespace-nowrap rounded-sm bg-am-navy px-1.5 py-0.5 font-mono text-[11px] text-white shadow" title={name}>
        {label}
      </span>
    );
  }
  return (
    <button
      type="button"
      title={`${name} : cliquez pour saisir une valeur`}
      aria-label={`${name} : ${valueMm} mm, cliquez pour modifier`}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        setText(String(valueMm));
        setInvalid(false);
        setEditing(true);
      }}
      className="whitespace-nowrap rounded-sm bg-am-navy px-1.5 py-0.5 font-mono text-[11px] text-white shadow underline decoration-white/40 decoration-dotted underline-offset-2 hover:bg-black"
    >
      {label}
    </button>
  );
}

export function SelectionDimensions({ rootZone, zoneId, layout, onResize }: SelectionDimensionsProps) {
  const box = useMemo(() => getZoneBox(rootZone, zoneId, layout), [rootZone, zoneId, layout]);
  if (!box) return null;

  const [cx, cy] = box.center;
  const [w, h] = box.size;
  const z = layout.depth / 2 + FRONT;
  const left = cx - w / 2;
  const bottom = cy - h / 2;
  const widthMm = Math.round(w * 1000);
  const heightMm = Math.round(h * 1000);
  // Lignes posées à l'intérieur de la case, près du bas et du bord gauche
  const yLine = bottom + Math.min(INSET, h / 4);
  const xLine = left + Math.min(INSET, w / 4);

  return (
    <group>
      <Bar position={[cx, yLine, z]} size={[w, LINE, LINE]} />
      <Bar position={[left + LINE / 2, yLine, z]} size={[LINE, TICK, LINE]} />
      <Bar position={[left + w - LINE / 2, yLine, z]} size={[LINE, TICK, LINE]} />
      <Bar position={[xLine, cy, z]} size={[LINE, h, LINE]} />
      <Bar position={[xLine, bottom + LINE / 2, z]} size={[TICK, LINE, LINE]} />
      <Bar position={[xLine, bottom + h - LINE / 2, z]} size={[TICK, LINE, LINE]} />

      {/* Les deux valeurs dans la case, au-dessus du milieu : les poignées des cloisons sont à mi-hauteur, celles des
          étagères au milieu des planches, et le bas de la vue porte les boutons de la pièce */}
      <ScreenHtml position={[cx, cy + h / 4, z]} zIndexRange={[12, 0]}>
        <div className="flex items-center gap-1" style={{ transform: 'translate(-50%, -50%)' }}>
          <DimensionValue axis="width" valueMm={widthMm} onCommit={onResize && ((mm) => onResize(zoneId, 'width', mm))} />
          <span aria-hidden="true" className="text-[11px] font-semibold text-am-navy">×</span>
          <DimensionValue axis="height" valueMm={heightMm} onCommit={onResize && ((mm) => onResize(zoneId, 'height', mm))} />
        </div>
      </ScreenHtml>
    </group>
  );
}

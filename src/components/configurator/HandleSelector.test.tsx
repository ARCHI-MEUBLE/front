import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import HandleSelector, { type HandleOpeningType } from './HandleSelector';
import { DEFAULT_HANDLE_DEFAULTS, type HandleModel } from '@/lib/configurator/handles';
import type { Zone } from './ZoneEditor/types';

// Les vignettes de poignées chargent la 3D ; ces tests n'ouvrent que le choix du type et le panneau du système push lâche
vi.mock('@/components/handles/HandleModelPreview', () => ({ HandleModelPreview: () => null }));

const MODELS: HandleModel[] = [
  { id: 1, name: 'Barre ronde noire', shape: 'bar', finish_hex: '#1C1C1C', length_mm: 160, image_url: null, position: 1 },
];

const leaf = (id: string, content: Zone['content']): Zone => ({ id, type: 'leaf', content });
const furniture = (...children: Zone[]): Zone => ({ id: 'root', type: 'vertical', children });

function renderSelector({
  root,
  selected = null,
  openingType = null,
  defaults = DEFAULT_HANDLE_DEFAULTS,
}: {
  root: Zone;
  selected?: Zone | null;
  openingType?: HandleOpeningType | null;
  defaults?: typeof DEFAULT_HANDLE_DEFAULTS;
}) {
  const onOpeningTypeChange = vi.fn();
  const onRootZoneChange = vi.fn();
  const onDefaultsChange = vi.fn();
  render(
    <HandleSelector
      rootZone={root}
      selectedZone={selected}
      models={MODELS}
      defaults={defaults}
      onDefaultsChange={onDefaultsChange}
      onRootZoneChange={onRootZoneChange}
      openingType={openingType}
      onOpeningTypeChange={onOpeningTypeChange}
    />
  );
  return { onOpeningTypeChange, onRootZoneChange, onDefaultsChange };
}

const tile = () => screen.getByRole('button', { name: 'Système push lâche' });

describe('HandleSelector : système push lâche', () => {
  it('offers the system under its new name, and no longer the old one', () => {
    renderSelector({ root: furniture(leaf('a', 'door'), leaf('b', 'drawer')) });
    expect(tile()).toBeEnabled();
    expect(screen.queryByText('Système sans poignée')).toBeNull();
  });

  it('chooses it on a furniture with ordinary doors', () => {
    const { onOpeningTypeChange } = renderSelector({ root: furniture(leaf('a', 'door'), leaf('b', 'sliding_door')) });
    fireEvent.click(tile());
    expect(onOpeningTypeChange).toHaveBeenCalledWith('none');
  });

  it('refuses it when every front is a sliding door, and says why', () => {
    const { onOpeningTypeChange } = renderSelector({ root: furniture(leaf('a', 'sliding_door'), leaf('b', 'sliding_door')) });
    expect(tile()).toBeDisabled();
    expect(tile()).toHaveAttribute('title', expect.stringContaining('garde sa poignée encastrée'));
    expect(screen.getByText(/Système push lâche impossible ici/)).toBeInTheDocument();
    fireEvent.click(tile());
    expect(onOpeningTypeChange).not.toHaveBeenCalled();
  });

  it('refuses it for the sliding door that is selected, though other fronts could take it', () => {
    const sliding = leaf('b', 'sliding_door');
    renderSelector({ root: furniture(leaf('a', 'door'), sliding), selected: sliding });
    expect(tile()).toBeDisabled();
  });

  it('keeps the sliding doors of a furniture that goes without handles, and says so', () => {
    renderSelector({
      root: furniture(leaf('a', 'door'), leaf('b', 'sliding_door')),
      openingType: 'none',
      defaults: { ...DEFAULT_HANDLE_DEFAULTS, noHandles: true },
    });
    expect(screen.getByText(/Les portes coulissantes gardent leur poignée encastrée/)).toBeInTheDocument();
  });

  it('offers no removal on a selected sliding door', () => {
    const sliding = leaf('b', 'sliding_door');
    renderSelector({ root: furniture(leaf('a', 'door'), sliding), selected: sliding, openingType: 'none' });
    expect(screen.queryByRole('button', { name: 'Retirer la poignée de cette façade' })).toBeNull();
    expect(screen.getByText(/Une porte coulissante ne s’ouvre pas d’une pression/)).toBeInTheDocument();
  });

  it('removes the handle of an ordinary selected door', () => {
    const door = leaf('a', 'door');
    const { onRootZoneChange } = renderSelector({ root: furniture(door, leaf('b', 'sliding_door')), selected: door, openingType: 'none' });
    fireEvent.click(screen.getByRole('button', { name: 'Retirer la poignée de cette façade' }));
    const next = onRootZoneChange.mock.calls[0][0] as Zone;
    expect(next.children![0].handleHidden).toBe(true);
  });
});

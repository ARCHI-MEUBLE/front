import type { ComponentProps } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ZoneControls from './ZoneControls';
import type { Zone } from './types';

function renderAccessories(zone: Zone, extra: Partial<ComponentProps<typeof ZoneControls>> = {}) {
  const handlers = { onToggleLight: vi.fn(), onSetLightColor: vi.fn(), onToggleMovableShelf: vi.fn() };
  render(
    <ZoneControls
      selectedZone={zone}
      selectedZoneIds={[zone.id]}
      parentZone={null}
      onSplitZone={() => {}}
      onSetContent={() => {}}
      onResetZone={() => {}}
      onSetSplitRatio={() => {}}
      sections={['accessories']}
      {...handlers}
      {...extra}
    />
  );
  return handlers;
}

describe('ZoneControls LED housing colour', () => {
  it('offers white and black only once the compartment has its LED', () => {
    renderAccessories({ id: 'a', type: 'leaf', content: 'empty' });
    expect(screen.getByRole('button', { name: /Éclairage LED/ })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByRole('radiogroup', { name: 'Couleur du boîtier' })).toBeNull();
  });

  it('selects white by default and reports the colour that is clicked', () => {
    const { onSetLightColor } = renderAccessories({ id: 'a', type: 'leaf', content: 'empty', hasLight: true });
    expect(screen.getByRole('radiogroup', { name: 'Couleur du boîtier' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Blanc' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: 'Noir' })).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(screen.getByRole('radio', { name: 'Noir' }));
    expect(onSetLightColor).toHaveBeenCalledWith('a', 'black');
  });

  it('shows the colour saved on the compartment', () => {
    renderAccessories({ id: 'a', type: 'leaf', content: 'empty', hasLight: true, lightColor: 'black' });
    expect(screen.getByRole('radio', { name: 'Noir' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: 'Blanc' })).toHaveAttribute('aria-checked', 'false');
  });

  it('says what the LED is: a flat 88 × 67 mm spot', () => {
    renderAccessories({ id: 'a', type: 'leaf', content: 'empty' });
    expect(screen.getByText('Spot plat 88 × 67 mm')).toBeInTheDocument();
  });
});

describe('ZoneControls tablette mobile', () => {
  const zone: Zone = { id: 'b', type: 'leaf', content: 'empty' };

  it('offers one switch per shelf around the compartment, each for its own shelf', () => {
    const { onToggleMovableShelf } = renderAccessories(zone, {
      adjacentShelves: { above: { zoneId: 'a', mobile: false }, below: { zoneId: 'b', mobile: true } },
    });
    const above = screen.getByRole('button', { name: /Tablette mobile · étagère du dessus/ });
    const below = screen.getByRole('button', { name: /Tablette mobile · étagère du dessous/ });
    expect(above).toHaveAttribute('aria-pressed', 'false');
    expect(below).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(above);
    expect(onToggleMovableShelf).toHaveBeenLastCalledWith('a');
    fireEvent.click(below);
    expect(onToggleMovableShelf).toHaveBeenLastCalledWith('b');
  });

  it('greys out a shelf that cannot be mobile, with the reason, and does not toggle it', () => {
    const reason = 'Pour une tablette mobile, le compartiment du dessus doit être vide ou sans fond (ni tiroir, porte, niche, penderie, éclairage ou autre compartiment dedans).';
    const { onToggleMovableShelf } = renderAccessories(zone, {
      adjacentShelves: { above: { zoneId: 'a', mobile: false, blockedReason: reason }, below: { zoneId: 'b', mobile: false } },
    });
    const above = screen.getByRole('button', { name: /Tablette mobile · étagère du dessus/ });
    expect(above).toBeDisabled();
    expect(above).toHaveAttribute('title', reason);
    expect(screen.getByText(reason)).toBeInTheDocument();

    fireEvent.click(above);
    expect(onToggleMovableShelf).not.toHaveBeenCalled();
    // L'autre étagère n'est pas concernée
    expect(screen.getByRole('button', { name: /Tablette mobile · étagère du dessous/ })).toBeEnabled();
  });

  it('offers only the shelf that exists on the top or bottom compartment', () => {
    renderAccessories(zone, { adjacentShelves: { above: null, below: { zoneId: 'b', mobile: false } } });
    expect(screen.queryByRole('button', { name: /étagère du dessus/ })).toBeNull();
    expect(screen.getByRole('button', { name: /étagère du dessous/ })).toBeEnabled();
  });

  it('says there is no shelf to make mobile, and how to add one', () => {
    renderAccessories(zone, { adjacentShelves: { above: null, below: null } });
    const row = screen.getByRole('button', { name: /Tablette mobile/ });
    expect(row).toBeDisabled();
    expect(screen.getByText(/ajoutez-en à l'étape Division/)).toBeInTheDocument();
  });

  it('is not offered where the shelves are unknown', () => {
    renderAccessories(zone);
    expect(screen.queryByRole('button', { name: /Tablette mobile/ })).toBeNull();
  });
});

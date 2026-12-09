import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ZoneControls from './ZoneControls';
import type { Zone } from './types';

function renderAccessories(zone: Zone) {
  const handlers = { onToggleLight: vi.fn(), onSetLightColor: vi.fn() };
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

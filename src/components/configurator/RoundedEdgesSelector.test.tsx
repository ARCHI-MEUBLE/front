import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import RoundedEdgesSelector, { roundedEdgeIconPath } from './RoundedEdgesSelector';

function renderSelector(overrides: Partial<Parameters<typeof RoundedEdgesSelector>[0]> = {}) {
  const props = {
    left: true,
    leftWidth: 60,
    leftDepth: 60,
    onLeftChange: vi.fn(),
    onLeftWidthChange: vi.fn(),
    onLeftDepthChange: vi.fn(),
    right: false,
    rightWidth: 60,
    rightDepth: 60,
    onRightChange: vi.fn(),
    onRightWidthChange: vi.fn(),
    onRightDepthChange: vi.fn(),
    furnitureDepthMm: 500,
    ...overrides,
  };
  const view = render(<RoundedEdgesSelector {...props} />);
  return { ...props, ...view };
}

describe('gabarits de bord arrondi', () => {
  it('sont des pictogrammes : le nom n\'est plus écrit, il reste en libellé accessible', () => {
    renderSelector();

    for (const name of ['Petit arrondi', 'Demi-arrondi', 'Arrondi élancé']) {
      const button = screen.getByRole('button', { name });
      expect(button.textContent).toBe('');
      expect(button.querySelector('svg path')).not.toBeNull();
    }
  });

  it('appliquent la largeur et la profondeur du gabarit choisi, le petit arrondi étant celui actif', () => {
    const { onLeftWidthChange, onLeftDepthChange } = renderSelector();

    expect(screen.getByRole('button', { name: 'Petit arrondi' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Demi-arrondi' }).getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: 'Arrondi élancé' }));
    expect(onLeftWidthChange).toHaveBeenCalledWith(250);
    expect(onLeftDepthChange).toHaveBeenCalledWith(500);
  });

  it('dessinent le bord droit en miroir du bord gauche', () => {
    const { container } = renderSelector({ left: false, right: true });

    const mirrored = container.querySelector('svg g[transform]');
    expect(mirrored?.getAttribute('transform')).toBe('translate(72 0) scale(-1 1)');
  });

  it('dessinent le bord gauche sans miroir', () => {
    const { container } = renderSelector();

    expect(container.querySelector('svg g[transform]')).toBeNull();
  });
});

describe('roundedEdgeIconPath', () => {
  // Demi-arrondi d'un meuble de 500 mm : 250 mm de large et de profond, soit la moitié de la profondeur dessinée (40)
  it('dépasse du côté du meuble de la largeur du gabarit et se courbe sur sa profondeur', () => {
    expect(roundedEdgeIconPath(250, 250, 500)).toBe('M 30 48 L 30 8 L 10 8 L 10 28 A 20 20 0 0 0 30 48 Z');
  });

  it('se courbe sur toute la profondeur pour l\'arrondi élancé', () => {
    expect(roundedEdgeIconPath(250, 500, 500)).toBe('M 30 48 L 30 8 L 10 8 L 10 8 A 20 40 0 0 0 30 48 Z');
  });

  it('reste dans le cadre du pictogramme sur un meuble très peu profond', () => {
    const path = roundedEdgeIconPath(100, 100, 200);
    expect(path).toBe('M 30 48 L 30 8 L 10 8 L 10 28 A 20 20 0 0 0 30 48 Z');
    expect(roundedEdgeIconPath(1000, 1000, 100)).toContain('L 6 8');
  });
});

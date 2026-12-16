import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PlanHelp from './PlanHelp';

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
});

afterEach(() => vi.unstubAllGlobals());

const open = (editable = false) => {
  render(<PlanHelp editable={editable} />);
  fireEvent.click(screen.getByRole('button', { name: 'Aide : comment lire le plan du meuble' }));
};

// Testing Library ramène les espaces insécables du texte affiché à des espaces simples
const text = (value: string) => value.replace(/\s+/g, ' ');

describe('PlanHelp', () => {
  it('stays closed until the button is pressed', () => {
    render(<PlanHelp />);
    expect(screen.queryByRole('heading', { name: 'Lire le plan du meuble' })).not.toBeInTheDocument();
  });

  it('tells inside sizes from outside sizes, with the planks in between', () => {
    open();
    expect(screen.getByRole('heading', { name: 'Lire le plan du meuble' })).toBeInTheDocument();
    expect(screen.getByText('Dans une case')).toBeInTheDocument();
    expect(screen.getByText(/la taille intérieure : la place utile pour ranger/)).toBeInTheDocument();
    expect(screen.getByText('Autour du plan')).toBeInTheDocument();
    // 529 + 2 × 19
    expect(screen.getByText(new RegExp(text('la taille extérieure de chaque caisson ou niveau.*529 mm dedans, 567 mm dehors')))).toBeInTheDocument();
  });

  it('explains the real depth against the back panel', () => {
    open();
    expect(screen.getByText('Le fond')).toBeInTheDocument();
    expect(screen.getByText(/en retrait de 20 mm/)).toBeInTheDocument();
    expect(screen.getByText(/La profondeur utile à l'intérieur est donc plus courte/)).toBeInTheDocument();
    expect(screen.getByText(/au début de la plaque du fond, soit 20 mm de rainure et 4 mm de fond en moins/)).toBeInTheDocument();
  });

  it('only mentions changing a measure when the plan can change it', () => {
    open(false);
    expect(screen.queryByText('Changer une mesure')).not.toBeInTheDocument();
  });

  it('explains how to change a measure on an editable plan', () => {
    open(true);
    expect(screen.getByText('Changer une mesure')).toBeInTheDocument();
  });

  it('closes with its own button', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Fermer l’aide' }));
    expect(screen.queryByRole('heading', { name: 'Lire le plan du meuble' })).not.toBeInTheDocument();
  });
});

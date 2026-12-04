import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { FacadeConfig, HingeConfig } from '@/types/facade';
import FacadeViewer from './FacadeViewer';

// La scène 3D ne se dessine pas sous jsdom : seuls les boutons posés au-dessus du canevas sont testés
vi.mock('@react-three/fiber', () => ({ Canvas: () => null, useFrame: () => {}, useThree: () => ({}) }));
vi.mock('@react-three/drei', () => ({ OrbitControls: () => null, ContactShadows: () => null, useTexture: () => null }));

const config = (hinges: Partial<HingeConfig>): FacadeConfig => ({
  width: 600,
  height: 800,
  depth: 19,
  material: { id: 0, name: 'Blanc', color_hex: '#FFFFFF', texture_url: null, price_per_m2: 0 } as FacadeConfig['material'],
  hinges: { type: 'hole-with-applied-hinge', count: 2, direction: 'right', ...hinges },
  drillings: [],
});

const showOnCabinet = () => fireEvent.click(screen.getByRole('button', { name: 'Voir sur un meuble' }));

describe('FacadeViewer door button', () => {
  it('opens and closes a hinged door on the example cabinet', () => {
    render(<FacadeViewer config={config({})} />);
    expect(screen.queryByRole('button', { name: 'Ouvrir la porte' })).toBeNull();

    showOnCabinet();
    const door = screen.getByRole('button', { name: 'Ouvrir la porte' });
    expect(door).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(door);
    expect(screen.getByRole('button', { name: 'Fermer la porte' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('keeps the button without hinges and explains why the door stays shut', () => {
    render(<FacadeViewer config={config({ type: 'no-hole-no-hinge' })} />);
    showOnCabinet();

    const door = screen.getByRole('button', { name: 'Ouvrir la porte' });
    expect(door).toHaveAttribute('aria-disabled', 'true');
    // Pas d'infobulle du navigateur : l'explication passe par le repère du bas
    expect(door).not.toHaveAttribute('title');
    expect(screen.queryByText(/Sans perçage/)).toBeNull();

    fireEvent.focus(door);
    expect(screen.getByText(/Sans perçage/)).toBeInTheDocument();
    fireEvent.blur(door);
    expect(screen.queryByText(/Sans perçage/)).toBeNull();

    fireEvent.click(door);
    expect(screen.getByRole('button', { name: 'Ouvrir la porte' })).toBeInTheDocument();
    expect(screen.getByText(/Sans perçage, la porte ne s'ouvre pas.+charnières à l'étape.3/)).toBeInTheDocument();

    // Revenir à la façade seule efface l'explication
    fireEvent.click(screen.getByRole('button', { name: 'Façade seule' }));
    expect(screen.queryByText(/Sans perçage/)).toBeNull();
  });
});

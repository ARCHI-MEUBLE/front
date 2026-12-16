import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import ZoneEditor, { type Zone } from './index';

beforeAll(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
});

const leaf = (id: string, extra: Partial<Zone> = {}): Zone => ({ id, type: 'leaf', content: 'empty', ...extra });
const stack = (...children: Zone[]): Zone => ({ id: 'root', type: 'horizontal', children });

// Le panneau d'accessoires du compartiment `selected`, dans le vrai éditeur (c'est lui qui trouve les étagères voisines)
function renderControls(rootZone: Zone, selected: string) {
  const onRootZoneChange = vi.fn();
  render(
    <ZoneEditor
      rootZone={rootZone}
      selectedZoneIds={[selected]}
      onRootZoneChange={onRootZoneChange}
      onSelectedZoneIdsChange={() => {}}
      width={1000}
      height={1000}
      depth={500}
      hideCanvas
      controlSections={['accessories']}
    />
  );
  return { onRootZoneChange };
}

const below = () => screen.getByRole('button', { name: /Tablette mobile · étagère du dessous/ });
const above = () => screen.getByRole('button', { name: /Tablette mobile · étagère du dessus/ });

describe('tablette mobile : seulement entre deux compartiments vides ou sans fond', () => {
  it('can be set between two empty compartments', () => {
    const { onRootZoneChange } = renderControls(stack(leaf('a'), leaf('b')), 'a');
    expect(below()).toBeEnabled();
    fireEvent.click(below());
    expect(onRootZoneChange).toHaveBeenCalledTimes(1);
    expect(onRootZoneChange.mock.calls[0][0].children[0].movableShelfBelow).toBe(true);
  });

  it('can be set when a compartment only has its back removed', () => {
    renderControls(stack(leaf('a', { noBack: true }), leaf('b', { noBack: true })), 'a');
    expect(below()).toBeEnabled();
  });

  it('is refused under the shelf of the selected compartment when the one below holds a drawer', () => {
    renderControls(stack(leaf('a'), leaf('b', { content: 'drawer' })), 'a');
    expect(below()).toBeDisabled();
    expect(screen.getByText(/le compartiment du dessous doit être vide ou sans fond/)).toBeInTheDocument();
  });

  it('is refused over the shelf of the selected compartment when the one above holds a door', () => {
    renderControls(stack(leaf('a', { content: 'door' }), leaf('b')), 'b');
    expect(above()).toBeDisabled();
    expect(screen.getByText(/le compartiment du dessus doit être vide ou sans fond/)).toBeInTheDocument();
  });

  it('is refused on both shelves when the selected compartment itself holds a niche', () => {
    renderControls(stack(leaf('a'), leaf('b', { content: 'niche' }), leaf('c')), 'b');
    expect(above()).toBeDisabled();
    expect(below()).toBeDisabled();
    expect(screen.getAllByText(/ce compartiment doit être vide ou sans fond/)).toHaveLength(2);
  });

  it('is refused next to a sliding door', () => {
    renderControls(stack(leaf('a'), leaf('b', { content: 'sliding_door' })), 'a');
    expect(below()).toBeDisabled();
  });

  it('is refused when the level below is split into columns', () => {
    const split: Zone = { id: 'split', type: 'vertical', children: [leaf('x'), leaf('y')] };
    renderControls(stack(leaf('a'), split), 'a');
    expect(below()).toBeDisabled();
  });

  it('does not show a choice left on a shelf that became impossible, and keeps the other shelf available', () => {
    renderControls(stack(leaf('a', { movableShelfBelow: true }), leaf('b', { content: 'drawer' }), leaf('c')), 'b');
    expect(above()).toBeDisabled();
    expect(above()).toHaveAttribute('aria-pressed', 'false');
  });

  it('shows a shelf that is already mobile as on, and lets it be switched off', () => {
    const { onRootZoneChange } = renderControls(stack(leaf('a', { movableShelfBelow: true }), leaf('b')), 'a');
    expect(below()).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(below());
    expect(onRootZoneChange.mock.calls[0][0].children[0]).not.toHaveProperty('movableShelfBelow');
  });
});

import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import ZoneEditor, { type Zone } from './index';

vi.mock('react-hot-toast', () => ({ default: vi.fn() }));

beforeAll(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
  // jsdom ne mesure rien : sans largeur, le plan tomberait à 1 px et masquerait ses pastilles
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1200 });
});

const TWO_COLUMNS: Zone = {
  id: 'root',
  type: 'vertical',
  splitRatio: 50,
  children: [
    { id: 'root-0', type: 'leaf', content: 'door_double' },
    { id: 'root-1', type: 'leaf', content: 'door_double' },
  ],
};

const TWO_DRAWERS: Zone = {
  id: 'root',
  type: 'horizontal',
  splitRatio: 50,
  children: [
    { id: 'root-0', type: 'leaf', content: 'drawer' },
    { id: 'root-1', type: 'leaf', content: 'drawer' },
  ],
};

function renderPlan(rootZone: Zone, overrides: Partial<Parameters<typeof ZoneEditor>[0]> = {}) {
  render(
    <ZoneEditor
      rootZone={rootZone}
      selectedZoneIds={[]}
      onRootZoneChange={() => {}}
      onSelectedZoneIdsChange={() => {}}
      onSelectZone={() => {}}
      width={1510}
      height={1060}
      depth={500}
      hasSocle
      canvasMaxHeight={600}
      hideControls
      {...overrides}
    />
  );
}

const labels = () => Array.from(document.querySelectorAll('[data-plank-label]')).map((label) => label.textContent);
const strips = (kind: string) => document.querySelectorAll(`[data-plank^="${kind}"]`).length;

describe('épaisseur des planches sur le plan 2D', () => {
  it('shows 19 mm on the four sides, and a double line with 19 on each between two caissons', () => {
    renderPlan(TWO_COLUMNS);
    // 4 côtés + les deux planches de la cloison double
    expect(labels()).toEqual(['19', '19', '19', '19', '19', '19']);
    expect(strips('side-')).toBe(4);
    expect(strips('separator-v')).toBe(2);
    expect(strips('separator-h')).toBe(0);
    expect(screen.getAllByRole('img', { name: 'Planche de 19 mm' })).toHaveLength(6);
  });

  it('keeps the two labels of a double line apart, one on each side of it', () => {
    renderPlan(TWO_COLUMNS);
    const [left, right] = Array.from(document.querySelectorAll<HTMLElement>('[data-plank-label]')).filter((label) =>
      label.style.transform.includes('calc(50% ')
    );
    expect(left.style.transform).toMatch(/calc\(50% - \d/);
    expect(right.style.transform).toMatch(/calc\(50% \+ \d/);
  });

  it('draws a single line for a partition inside a caisson', () => {
    renderPlan({
      ...TWO_COLUMNS,
      children: [
        TWO_COLUMNS.children![0],
        {
          id: 'root-1',
          type: 'vertical',
          splitRatio: 50,
          children: [
            { id: 'root-1-0', type: 'leaf', content: 'empty' },
            { id: 'root-1-1', type: 'leaf', content: 'empty' },
          ],
        },
      ],
    });
    // Cloison double à la racine (2) + cloison simple dans le second caisson (1)
    expect(strips('separator-v')).toBe(3);
    expect(labels()).toHaveLength(4 + 3);
  });

  it('shows a shelf between two levels', () => {
    renderPlan({ ...TWO_DRAWERS, children: [TWO_DRAWERS.children![0], { id: 'root-1', type: 'leaf', content: 'empty' }] });
    expect(strips('separator-h')).toBe(1);
    expect(labels()).toHaveLength(5);
  });

  it('draws no plank between two neighbouring drawers', () => {
    renderPlan(TWO_DRAWERS);
    expect(strips('separator-h')).toBe(0);
    expect(labels()).toHaveLength(4);
  });

  it('keeps the plank between two drawers when the customer asked for it', () => {
    renderPlan({ ...TWO_DRAWERS, keepDividers: true });
    expect(strips('separator-h')).toBe(1);
    expect(labels()).toHaveLength(5);
  });

  it('leaves out a panel removed with the 3D tool', () => {
    renderPlan(TWO_COLUMNS, { deletedPanelIds: new Set(['separator-v-v0-0', 'panel-left-0']) });
    expect(strips('separator-v')).toBe(0);
    expect(strips('side-')).toBe(3);
    expect(document.querySelector('[data-plank="side-left"]')).toBeNull();
    expect(labels()).toHaveLength(3);
  });

  it('can be hidden with the button, and shown again', () => {
    renderPlan(TWO_COLUMNS);
    const toggle = screen.getByRole('button', { name: 'Épaisseurs' });
    expect(toggle).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(document.querySelectorAll('[data-plank]')).toHaveLength(0);
    expect(labels()).toHaveLength(0);

    fireEvent.click(toggle);
    expect(labels()).toHaveLength(6);
  });

  it('never gets in the way of selecting a cell', () => {
    renderPlan(TWO_COLUMNS);
    const marks = document.querySelectorAll('[data-plank], [data-plank-label]');
    expect(marks.length).toBeGreaterThan(0);
    marks.forEach((mark) => expect(mark.className).toContain('pointer-events-none'));
  });
});

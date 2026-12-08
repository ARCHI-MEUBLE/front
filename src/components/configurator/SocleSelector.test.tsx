import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import SocleSelector from './SocleSelector';
import ConfigRecap from './steps/ConfigRecap';

const STATS = { compartments: 2, doors: 1, drawers: 0, niches: 1, lights: 0, cableHoles: 0, dressings: 0 } as never;

function renderSelector(value: string, height = 100) {
  const handlers = { onChange: vi.fn(), onHeightChange: vi.fn() };
  render(
    <SocleSelector
      value={value}
      height={height}
      defonceHeight={80}
      defonceWidth={40}
      onDefonceHeightChange={() => {}}
      onDefonceWidthChange={() => {}}
      {...handlers}
    />
  );
  return handlers;
}

describe('SocleSelector plinth height', () => {
  it('shows the slider only for the wood box', () => {
    for (const value of ['none', 'metal']) {
      const { unmount } = render(
        <SocleSelector
          value={value}
          onChange={() => {}}
          height={100}
          onHeightChange={() => {}}
          defonceHeight={80}
          defonceWidth={40}
          onDefonceHeightChange={() => {}}
          onDefonceWidthChange={() => {}}
        />
      );
      expect(screen.queryByRole('slider')).toBeNull();
      unmount();
    }
    renderSelector('wood');
    expect(screen.getByRole('slider', { name: 'Hauteur du caisson' })).toBeInTheDocument();
  });

  it('has four notches, 80, 100, 120 and 150 mm, and shows the chosen one', () => {
    renderSelector('wood', 120);
    const slider = screen.getByRole('slider') as HTMLInputElement;
    expect(slider.min).toBe('0');
    expect(slider.max).toBe('3');
    expect(slider.step).toBe('1');
    expect(slider.value).toBe('2');
    expect(slider.getAttribute('aria-valuetext')).toBe('120 mm');
    expect(screen.getAllByRole('button', { name: /^Hauteur de \d+ mm$/ }).map((button) => button.textContent)).toEqual(['80', '100', '120', '150']);
  });

  it('chooses a height by moving the slider or clicking a height', () => {
    const { onHeightChange } = renderSelector('wood');
    fireEvent.change(screen.getByRole('slider'), { target: { value: '3' } });
    expect(onHeightChange).toHaveBeenLastCalledWith(150);
    fireEvent.change(screen.getByRole('slider'), { target: { value: '0' } });
    expect(onHeightChange).toHaveBeenLastCalledWith(80);
    fireEvent.click(screen.getByRole('button', { name: 'Hauteur de 120 mm' }));
    expect(onHeightChange).toHaveBeenLastCalledWith(120);
  });

  it('falls back on 100 mm when the value is not one of the four', () => {
    renderSelector('wood', 95);
    expect((screen.getByRole('slider') as HTMLInputElement).value).toBe('1');
  });
});

describe('ConfigRecap base row', () => {
  const recap = (socle: string, socleHeight?: number) =>
    render(
      <ConfigRecap
        width={1700}
        depth={500}
        height={730}
        finish="Aggloméré"
        colorLabel="Chêne naturel"
        colorHex="#D8C7A1"
        mountingStyle="applique"
        socle={socle}
        socleHeight={socleHeight}
        stats={STATS}
      />
    );

  it('gives the height of the wood box', () => {
    recap('wood', 150);
    expect(screen.getByText('Socle').nextSibling?.textContent).toBe('Caisson bois, 150 mm');
  });

  it('does not give one for metal feet or no base', () => {
    const { unmount } = recap('metal', 150);
    expect(screen.getByText('Socle').nextSibling?.textContent).toBe('Pieds métal');
    unmount();
    recap('none');
    expect(screen.getByText('Socle').nextSibling?.textContent).toBe('Posé au sol');
  });
});

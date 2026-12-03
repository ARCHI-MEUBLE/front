import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StepHelp from './StepHelp';
import { CONFIG_STEPS, STEP, type ConfigStep } from './steps';
import { BASICS_HELP, STEP_HELP } from './helpContent';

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

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

function openHelp(activeStep: ConfigStep) {
  const onGoToStep = vi.fn();
  render(<StepHelp activeStep={activeStep} onGoToStep={onGoToStep} />);
  fireEvent.click(screen.getByRole('button', { name: 'Aide : comment faire cette étape' }));
  return { onGoToStep };
}

describe('StepHelp', () => {
  it('has help for every step of the configurator', () => {
    CONFIG_STEPS.forEach((step) => {
      expect(STEP_HELP[step.id].purpose).not.toBe('');
      expect(STEP_HELP[step.id].actions.length).toBeGreaterThan(0);
    });
  });

  it('never lets a line of help start with a closing guillemet or a colon', () => {
    const texts = [BASICS_HELP, ...CONFIG_STEPS.map((step) => STEP_HELP[step.id])].flatMap((help) => [
      help.purpose,
      ...help.actions,
      ...(help.tips ?? []),
    ]);
    texts.forEach((text) => expect(text).not.toMatch(/« | [»:?!;]/));
  });

  it('explains the step the customer is on', () => {
    openHelp(STEP.DIVISION);

    expect(screen.getByRole('heading', { name: "Divisez l'intérieur" })).toBeInTheDocument();
    // Testing Library ramène les espaces insécables du texte affiché à des espaces simples
    expect(screen.getByText(STEP_HELP[STEP.DIVISION].actions[0].replace(/\s+/g, ' '))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Aller à l’étape/ })).not.toBeInTheDocument();
  });

  it('browses the next step without leaving the current one, then goes to it on request', () => {
    const { onGoToStep } = openHelp(STEP.DIVISION);

    fireEvent.click(screen.getByRole('button', { name: 'Page suivante de l’aide' }));
    expect(screen.getByRole('heading', { name: 'Portes & tiroirs' })).toBeInTheDocument();
    expect(onGoToStep).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Aller à l’étape 4/ }));
    expect(onGoToStep).toHaveBeenCalledWith(STEP.DOORS);
  });

  it('opens the basics before the first step, with the arrow keys too', () => {
    openHelp(STEP.DIMENSIONS);

    fireEvent.keyDown(screen.getByRole('button', { name: 'Fermer l’aide' }), { key: 'ArrowLeft' });
    expect(screen.getByRole('heading', { name: BASICS_HELP.title })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Page précédente de l’aide' })).toBeDisabled();
  });

  it('jumps to any step from the page numbers', () => {
    openHelp(STEP.DIMENSIONS);

    fireEvent.click(screen.getByRole('button', { name: 'Étape 7 : Finitions' }));
    expect(screen.getByRole('heading', { name: 'Accessoires & finitions' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Page suivante de l’aide' })).toBeDisabled();
  });

  it('opens as a panel from the bottom of the screen on a phone', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: true,
      media: query,
      addEventListener() {},
      removeEventListener() {},
    }));
    openHelp(STEP.MATERIALS);

    expect(screen.getByRole('dialog', { name: 'Matières & couleurs' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Fermer l’aide' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('stops drawing attention once the help has been opened', () => {
    openHelp(STEP.DIMENSIONS);

    expect(localStorage.getItem('archimeuble:configurator-help-seen')).toBe('1');
  });
});

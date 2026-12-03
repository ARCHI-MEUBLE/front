import { describe, expect, it } from 'vitest';
import { CONFIG_STEPS, LAST_STEP, STEP } from './steps';

describe('configurator steps', () => {
  it('gives the openings their own step 6, before the finishes in step 7', () => {
    expect(CONFIG_STEPS.map((step) => step.label)).toEqual([
      'Dimensions',
      'Base & bords',
      'Division',
      'Portes & tiroirs',
      'Matières',
      'Ouvertures',
      'Finitions',
    ]);
    expect(STEP.OPENINGS).toBe(6);
    expect(STEP.FINISHES).toBe(7);
    expect(LAST_STEP).toBe(STEP.FINISHES);
  });

  it('numbers the steps 1 to 7 in order, as the page reads CONFIG_STEPS[step - 1]', () => {
    CONFIG_STEPS.forEach((step, index) => expect(step.id).toBe(index + 1));
  });
});

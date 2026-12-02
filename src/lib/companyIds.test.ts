import { describe, expect, it } from 'vitest';
import { sirenError, sirenOf, vatNumberError, vatNumberFor } from './companyIds';

describe('companyIds', () => {
  it('accepts a SIREN or SIRET whose control key is right, spaces included', () => {
    expect(sirenOf('732 829 320')).toBe('732829320');
    expect(sirenOf('732 829 320 00074')).toBe('732829320');
    expect(sirenOf('123 456 789')).toBeNull();
    expect(sirenOf('732 829 320 00075')).toBeNull();
    expect(sirenOf('7328293')).toBeNull();
  });

  it('applies the La Poste rule to its SIRET numbers', () => {
    expect(sirenOf('356 000 000 49837')).toBe('356000000');
    expect(sirenOf('356 000 000 00048')).toBeNull();
  });

  it('computes the French VAT number from the SIREN, like the official example', () => {
    expect(vatNumberFor('303265045')).toBe('FR40303265045');
    expect(vatNumberFor('732829320')).toBe('FR44732829320');
  });

  it('explains what is wrong, and says nothing about an empty field', () => {
    expect(sirenError('')).toBeNull();
    expect(sirenError('123456789')).toMatch(/clé de contrôle/);
    expect(vatNumberError('', '732829320')).toBeNull();
    expect(vatNumberError('FR 44 732 829 320', '732 829 320')).toBeNull();
    expect(vatNumberError('FR123', '')).toMatch(/11 chiffres/);
    expect(vatNumberError('FR45732829320', '')).toMatch(/clé ne correspond pas/);
    expect(vatNumberError('FR40303265045', '732829320')).toBe('Le n° de TVA ne correspond pas au SIREN saisi (attendu : FR44732829320).');
  });
});

import { describe, expect, it } from 'vitest';
import { formatDate, quoteSchedule } from './quoteApi';

describe('quoteSchedule', () => {
  it('splits the total like the backend: deposit rounded to the cent, balance is the rest', () => {
    expect(quoteSchedule(2070, 30)).toEqual([
      { label: "Acompte de 30 % à l'acceptation du devis", amount: 621, type: 'deposit' },
      { label: 'Solde avant la livraison', amount: 1449, type: 'balance' },
    ]);
    const [deposit, balance] = quoteSchedule(1999.99, 33.3);
    expect(deposit.amount + balance.amount).toBeCloseTo(1999.99, 2);
    expect(deposit.label).toContain('33,3 %');
  });

  it('asks for the whole amount when there is no deposit', () => {
    expect(quoteSchedule(1500, 0)).toEqual([{ label: "Paiement intégral à l'acceptation du devis", amount: 1500, type: 'full' }]);
  });
});

describe('formatDate', () => {
  it('reads PostgreSQL dates and timestamps', () => {
    expect(formatDate('2026-12-30')).toBe('30/12/2026');
    expect(formatDate('2026-11-30 13:16:58.595257', true)).toMatch(/^30\/11\/2026 13:16/);
    expect(formatDate(null)).toBe('');
  });
});

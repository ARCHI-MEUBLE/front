import { describe, expect, it } from 'vitest';
import { duePayment, orderSteps, type ProgressOrder } from './orderProgress';

// Intl met des espaces insécables : on les ramène à des espaces simples pour comparer
const plain = (value: string) => value.replace(/[  ]/g, ' ');
const first = [{ label: 'Commande passée', done: true, detail: '1 décembre 2026' }];

const FULL: ProgressOrder = { status: 'pending', payment_status: 'pending', payment_strategy: 'full', total: '942.40' };
const DEPOSIT: ProgressOrder = {
  status: 'confirmed',
  payment_status: 'pending',
  payment_strategy: 'deposit',
  deposit_payment_status: 'pending',
  balance_payment_status: 'pending',
  deposit_amount: '621.00',
  remaining_amount: '1449.00',
  total: '2070.00',
};

describe('orderSteps', () => {
  it('suit une commande payée en une fois : paiement, fabrication, livraison', () => {
    const steps = orderSteps({ ...FULL, payment_status: 'paid', status: 'in_production' }, { first, makingLabel: 'Fabrication' });
    expect(steps.map((s) => [s.label, s.done])).toEqual([
      ['Commande passée', true],
      ['Commande payée', true],
      ['Fabrication', true],
      ['Livraison', false],
    ]);
    expect(plain(steps[1].detail)).toBe('942,40 €');
    expect(steps[2].detail).toBe('en cours');
  });

  it('suit une commande avec acompte : acompte, fabrication, solde, livraison', () => {
    const steps = orderSteps({ ...DEPOSIT, deposit_payment_status: 'paid', status: 'shipped' }, { first, makingLabel: 'Fabrication', deliveryDetail: '' });
    expect(steps.map((s) => [s.label, s.done])).toEqual([
      ['Commande passée', true],
      ['Acompte payé', true],
      ['Fabrication', true],
      ['Solde payé', false],
      ['Livraison', false],
    ]);
    expect(plain(steps[1].detail)).toBe('621 €');
    expect(plain(steps[3].detail)).toBe('1 449 €');
    expect(steps[4].detail).toBe('en route');
  });

  it("affiche « Gratuit » pour une commande à 0 € et la date de livraison quand elle est connue", () => {
    const steps = orderSteps(
      { ...FULL, total: 0, payment_status: 'paid', status: 'delivered' },
      { first, makingLabel: 'Préparation', deliveryDetail: '3 décembre 2026' }
    );
    expect(steps[1]).toEqual({ label: 'Commande payée', done: true, detail: 'Gratuit' });
    expect(steps[2]).toEqual({ label: 'Préparation', done: true, detail: '' });
    expect(steps[3]).toEqual({ label: 'Livraison', done: true, detail: '3 décembre 2026' });
  });
});

describe('duePayment', () => {
  it('demande la commande entière tant qu’elle n’est pas payée', () => {
    expect(duePayment(FULL)).toEqual({ type: 'full', amount: 942.4 });
  });

  it("demande l'acompte, puis le solde une fois l'acompte payé", () => {
    expect(duePayment(DEPOSIT)).toEqual({ type: 'deposit', amount: 621 });
    expect(duePayment({ ...DEPOSIT, deposit_payment_status: 'paid', payment_status: 'partially_paid' })).toEqual({ type: 'balance', amount: 1449 });
  });

  it('ne demande rien pour une commande payée, remboursée, annulée ou gratuite', () => {
    expect(duePayment({ ...FULL, payment_status: 'paid' })).toBeNull();
    expect(duePayment({ ...FULL, payment_status: 'refunded' })).toBeNull();
    expect(duePayment({ ...FULL, status: 'cancelled' })).toBeNull();
    expect(duePayment({ ...FULL, total: 0 })).toBeNull();
    expect(duePayment({ ...DEPOSIT, deposit_payment_status: 'paid', balance_payment_status: 'paid' })).toBeNull();
  });
});

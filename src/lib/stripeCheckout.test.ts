import { describe, expect, it, vi } from 'vitest';
import { isStripeCheckoutUrl } from './stripeCheckout';
import { startPaymentLinkCheckout } from './paymentLinkCheckout';

const STRIPE_URL = 'https://checkout.stripe.com/c/pay/cs_test_a1B2c3#fidkdWxOYHwnPyd1blpxYHZxWjA0';

describe('isStripeCheckoutUrl', () => {
  it('accepts the Stripe Checkout page only', () => {
    expect(isStripeCheckoutUrl(STRIPE_URL)).toBe(true);
    expect(isStripeCheckoutUrl('http://checkout.stripe.com/c/pay/cs_test_1')).toBe(false);
    expect(isStripeCheckoutUrl('https://checkout.stripe.com.evil.example/c/pay')).toBe(false);
    expect(isStripeCheckoutUrl('https://evil.example/?u=https://checkout.stripe.com/')).toBe(false);
    expect(isStripeCheckoutUrl('https://user:pass@checkout.stripe.com/c/pay')).toBe(false);
    expect(isStripeCheckoutUrl('javascript:alert(1)')).toBe(false);
    expect(isStripeCheckoutUrl('/paiement/confirmation')).toBe(false);
    expect(isStripeCheckoutUrl(null)).toBe(false);
  });
});

describe('startPaymentLinkCheckout', () => {
  const req = { headers: {}, socket: { remoteAddress: '203.0.113.9' } } as never;
  const answer = (body: unknown, status = 200) => vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));

  it('asks the backend for a Checkout session and returns the Stripe address', async () => {
    const fetchMock = answer({ success: true, data: { url: STRIPE_URL } });

    await expect(startPaymentLinkCheckout('jeton123', req, fetchMock)).resolves.toEqual({ status: 'redirect', url: STRIPE_URL });
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/backend\/api\/payment-link\/checkout-session\.php$/);
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ token: 'jeton123' });
  });

  it('never redirects anywhere but Stripe', async () => {
    const fetchMock = answer({ success: true, data: { url: 'https://evil.example/pay' } });
    await expect(startPaymentLinkCheckout('jeton123', req, fetchMock)).resolves.toEqual({ status: 'unavailable' });
  });

  it('shows the backend message when the link cannot be used', async () => {
    const fetchMock = answer({ success: false, error: 'Ce lien de paiement a expiré' }, 400);
    await expect(startPaymentLinkCheckout('jeton123', req, fetchMock)).resolves.toEqual({ status: 'invalid', message: 'Ce lien de paiement a expiré' });
  });

  it('hides technical errors (Stripe not configured, backend down)', async () => {
    await expect(startPaymentLinkCheckout('jeton123', req, answer({ success: false, error: 'Clé Stripe non configurée' }, 500))).resolves.toEqual({
      status: 'unavailable',
    });
    await expect(startPaymentLinkCheckout('jeton123', req, vi.fn().mockRejectedValue(new TypeError('fetch failed')))).resolves.toEqual({
      status: 'unavailable',
    });
    await expect(startPaymentLinkCheckout('jeton123', req, vi.fn().mockResolvedValue(new Response('<html>502</html>', { status: 502 })))).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('rejects an empty token without calling the backend', async () => {
    const fetchMock = vi.fn();
    await expect(startPaymentLinkCheckout('', req, fetchMock)).resolves.toMatchObject({ status: 'invalid' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

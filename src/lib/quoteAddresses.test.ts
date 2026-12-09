import { describe, expect, it } from 'vitest';
import { EMPTY_QUOTE_ADDRESSES, quoteAddressError, quoteAddressFields } from './quoteAddresses';

describe('quoteAddresses', () => {
  it('asks where the furniture goes, then the home address only when it is elsewhere', () => {
    expect(quoteAddressError(EMPTY_QUOTE_ADDRESSES)).toContain('posé');
    expect(quoteAddressError({ ...EMPTY_QUOTE_ADDRESSES, installation: 'Lille' })).toBeNull();
    expect(quoteAddressError({ installation: 'Berck', livesElsewhere: true, home: '  ' })).toContain('votre adresse');
  });

  it('sends no home address when the customer lives where the furniture goes', () => {
    expect(quoteAddressFields({ installation: ' Lille ', livesElsewhere: false, home: 'ignorée' })).toEqual({
      installation_address: 'Lille',
      customer_address: '',
    });
    expect(quoteAddressFields({ installation: 'Berck', livesElsewhere: true, home: ' 12 rue de Lille, 59000 Lille ' })).toEqual({
      installation_address: 'Berck',
      customer_address: '12 rue de Lille, 59000 Lille',
    });
  });
});

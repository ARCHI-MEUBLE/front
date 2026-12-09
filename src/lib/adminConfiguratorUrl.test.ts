import { describe, expect, it } from 'vitest';
import { adminConfiguratorUrl, adminShareViewUrl } from './adminConfiguratorUrl';

describe('adminConfiguratorUrl', () => {
  it('opens a saved configuration read-only from the admin', () => {
    expect(adminConfiguratorUrl({ id: 12, model_id: 3 })).toBe('/configurator/3?mode=view&configId=12&fromAdmin=true');
    expect(adminConfiguratorUrl({ id: 12, prompt: 'M2(1000,400,800)' }, 'edit')).toBe('/configurator/M2?mode=edit&configId=12&fromAdmin=true');
  });
});

describe('adminShareViewUrl', () => {
  it('opens a shared furniture read-only, keeping its share code', () => {
    expect(adminShareViewUrl('/configurator/1?partage=AB12CD34')).toBe('/configurator/1?partage=AB12CD34&mode=view&fromAdmin=true');
    expect(adminShareViewUrl('/configurator/1?partage=AB12CD34&mode=edit')).toBe('/configurator/1?partage=AB12CD34&mode=view&fromAdmin=true');
  });
});

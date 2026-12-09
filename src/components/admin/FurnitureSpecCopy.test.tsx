import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { adminHandleModels, adminSamples } = vi.hoisted(() => ({
  adminHandleModels: vi.fn(),
  adminSamples: vi.fn(),
}));

vi.mock('@/lib/handleModelsApi', () => ({ handleModelsApi: { adminList: adminHandleModels } }));
vi.mock('@/lib/apiClient', () => ({ samplesApi: { adminList: adminSamples } }));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }));

const CONFIG = {
  dimensions: { width: 1200, depth: 400, height: 700 },
  styling: { materialKey: 'agglomere', color: '#d6c5b2', colorLabel: 'Chene naturel', colorId: 3, socle: 'none' },
  features: { mountingStyle: 'applique', installation: false },
  advancedZones: { id: 'root', type: 'vertical', children: [{ id: 'a', type: 'leaf', content: 'drawer' }, { id: 'b', type: 'leaf', content: 'empty' }] },
  handles: { modelId: 17, doorOrientation: 'vertical', drawerOrientation: 'horizontal' },
};

const MODELS = [
  { id: 2, name: 'Ancienne barre', shape: 'bar', finish_hex: '#111111', length_mm: 160, image_url: null, position: 0, active: false, price_per_unit: '5' },
  { id: 17, name: 'HEXXA noir mat, longueur 200', shape: 'profile', finish_hex: '#1C1C1C', length_mm: 200, image_url: null, position: 3, active: true, price_per_unit: '9' },
];
const SAMPLES = [{ id: 1, name: 'Agglomere', material: 'agglomere', colors: [{ id: 3, name: 'Chene naturel', hex: '#d6c5b2' }] }];

async function renderFresh() {
  // Le module garde ses références en mémoire : un module neuf par test
  vi.resetModules();
  const { FurnitureSpecCopy } = await import('./FurnitureSpecCopy');
  return render(<FurnitureSpecCopy configData={CONFIG} name="Meuble TV" orderNumber="CMD-1" configurationId={5} quantity={1} unitPrice={480} prompt="M1(1200,400,700)EbFV2(T,)" />);
}

describe('FurnitureSpecCopy', () => {
  beforeEach(() => {
    adminHandleModels.mockReset();
    adminSamples.mockReset();
  });

  it('shows the spec with the handle and colour names, and copies it', async () => {
    adminHandleModels.mockResolvedValue(MODELS);
    adminSamples.mockResolvedValue(SAMPLES);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

    await renderFresh();
    const field = screen.getByRole('textbox', { name: 'Fiche technique de Meuble TV' }) as HTMLTextAreaElement;
    expect(screen.getByRole('button', { name: /Copier/ })).toBeDisabled();

    await waitFor(() => expect(field.value).toContain('HEXXA noir mat, longueur 200'));
    expect(field.value).toContain('Couleur principale : Chêne naturel (#d6c5b2)');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Copier/ }));
    });
    expect(writeText).toHaveBeenCalledWith(field.value);
    expect(field.value).toContain('M1(1200,400,700)EbFV2(T,)');
    expect(screen.getByRole('button', { name: /Copiée/ })).toBeInTheDocument();
  });

  it('refuses to prepare a wrong spec when the references cannot be loaded, and retries', async () => {
    adminHandleModels.mockRejectedValueOnce(new Error('401')).mockResolvedValue(MODELS);
    adminSamples.mockResolvedValue(SAMPLES);

    await renderFresh();
    expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de charger');
    expect(screen.queryByRole('textbox')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Réessayer/ }));
    const field = (await screen.findByRole('textbox')) as HTMLTextAreaElement;
    await waitFor(() => expect(field.value).toContain('HEXXA noir mat'));
  });
});

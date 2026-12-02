import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { HandleModelPreview } from './HandleModelPreview';

const FLAT = {
  name: 'FLAT chromé, entraxe 128',
  shape: 'flat_bar' as const,
  finish_hex: '#D9DCDF',
  length_mm: 143,
  center_distance_mm: 128,
  image_url: '/images/handles/lmc/flat-chrome.webp',
};

describe('HandleModelPreview', () => {
  it('shows the photo of the model whole, not the drawing', () => {
    const { container } = render(<HandleModelPreview model={FLAT} />);
    const photo = screen.getByRole('img', { name: FLAT.name });
    expect(photo.tagName).toBe('IMG');
    expect(photo).toHaveAttribute('src', '/images/handles/lmc/flat-chrome.webp');
    expect(photo.className).toContain('object-contain');
    expect(container.querySelector('svg')).toBeNull();
  });

  it('keeps a white square by default and a sand 3:2 background when wide', () => {
    const { rerender } = render(<HandleModelPreview model={FLAT} />);
    expect(screen.getByRole('img', { name: FLAT.name }).className).toContain('bg-white');
    rerender(<HandleModelPreview model={FLAT} wide />);
    const photo = screen.getByRole('img', { name: FLAT.name });
    expect(photo.className).not.toContain('bg-white');
    expect(photo).toHaveStyle({ backgroundColor: '#EDE7DA' });
  });

  it('draws the fallback on a wide canvas when wide', () => {
    const { container } = render(<HandleModelPreview model={{ ...FLAT, image_url: null }} wide />);
    expect(container.querySelector('svg')).toHaveAttribute('viewBox', '-25 0 150 100');
    const square = render(<HandleModelPreview model={{ ...FLAT, image_url: null }} />);
    expect(square.container.querySelector('svg')).toHaveAttribute('viewBox', '0 0 100 100');
  });

  it('falls back to the drawing when the photo cannot be loaded', () => {
    const { container } = render(<HandleModelPreview model={FLAT} />);
    fireEvent.error(screen.getByRole('img', { name: FLAT.name }));
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('svg')).not.toBeNull();
  });

  it('draws a model without a photo', () => {
    const { container } = render(<HandleModelPreview model={{ ...FLAT, image_url: null }} />);
    expect(container.querySelector('svg')).not.toBeNull();
  });
});

import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AdviceBlocks } from './AdviceBlocks';
import type { AdviceBlock } from '@/lib/advice';

describe('AdviceBlocks', () => {
  const blocks: AdviceBlock[] = [
    { type: 'heading', level: 2, text: 'Choisir son bois' },
    { type: 'paragraph', text: 'Un **bon** bois.\nEt un [guide](/models).' },
    { type: 'heading', level: 3, text: 'Le chêne' },
    { type: 'list', ordered: true, items: ['Poncer', 'Huiler'] },
    { type: 'tip', title: '', text: 'Aérer la pièce.' },
    { type: 'image', url: '/uploads/catalogue/a.jpg', alt: 'Plan de travail', caption: 'Après huilage' },
  ];

  it('renders every kind of block with an anchor on section titles', () => {
    render(<AdviceBlocks blocks={blocks} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Choisir son bois' })).toHaveAttribute('id', 'choisir-son-bois');
    expect(screen.getByRole('heading', { level: 3, name: 'Le chêne' })).not.toHaveAttribute('id');
    expect(screen.getByText('bon').tagName).toBe('STRONG');
    expect(screen.getByRole('link', { name: 'guide' })).toHaveAttribute('href', '/models');
    const list = screen.getByRole('list');
    expect(list.tagName).toBe('OL');
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText('Astuce du menuisier')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Plan de travail' })).toHaveAttribute('src', '/uploads/catalogue/a.jpg');
    expect(screen.getByText('Après huilage')).toBeInTheDocument();
  });

  it('opens outside links in a new tab without leaking the opener', () => {
    render(<AdviceBlocks blocks={[{ type: 'paragraph', text: '[source](https://example.com/page)' }]} />);
    const link = screen.getByRole('link', { name: 'source' });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
  });

  it('shows a dangerous link and raw markup as text, not as a link or an element', () => {
    const { container } = render(
      <AdviceBlocks blocks={[{ type: 'paragraph', text: '[piège](javascript:alert(1)) <img src=x onerror=alert(1)>' }]} />
    );
    expect(screen.queryByRole('link')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toContain('<img src=x onerror=alert(1)>');
  });
});

import { describe, expect, it } from 'vitest';
import {
  adviceArticleJsonLd,
  adviceCategories,
  filterAdvice,
  foldText,
  formatAdviceDate,
  headingAnchors,
  isSafeLink,
  parseInline,
  plainInline,
  relatedAdvice,
  type AdviceArticle,
  type AdviceBlock,
  type AdviceSummary,
} from './advice';

const summary = (id: number, over: Partial<AdviceSummary> = {}): AdviceSummary => ({
  id,
  slug: `conseil-${id}`,
  title: `Conseil ${id}`,
  excerpt: '',
  category: '',
  cover_image_url: null,
  cover_image_alt: '',
  reading_minutes: 1,
  status: 'published',
  published_at: '2026-12-04 10:20:30',
  created_at: '2026-12-04 10:20:30',
  updated_at: '2026-12-04 10:20:30',
  ...over,
});

describe('parseInline', () => {
  it('reads bold text and links, and keeps the text around them', () => {
    expect(parseInline('Un **bon** [guide](/models) ici')).toEqual([
      { kind: 'text', text: 'Un ' },
      { kind: 'bold', text: 'bon' },
      { kind: 'text', text: ' ' },
      { kind: 'link', text: 'guide', href: '/models' },
      { kind: 'text', text: ' ici' },
    ]);
  });

  it('leaves unsafe links as plain text so a script cannot be injected', () => {
    for (const href of ['javascript:alert(1)', 'data:text/html;base64,AAAA', '//evil.example', 'ftp://x']) {
      expect(isSafeLink(href)).toBe(false);
      expect(parseInline(`[clic](${href})`)).toEqual([{ kind: 'text', text: `[clic](${href})` }]);
    }
    expect(isSafeLink('https://example.com/a?b=1')).toBe(true);
    expect(isSafeLink('/contact-request')).toBe(true);
  });

  it('never produces markup from angle brackets', () => {
    expect(parseInline('<script>alert(1)</script>')).toEqual([{ kind: 'text', text: '<script>alert(1)</script>' }]);
  });

  it('gives back the readable text without the marks', () => {
    expect(plainInline('**Gras** et [lien](/x)')).toBe('Gras et lien');
  });
});

describe('headingAnchors', () => {
  it('numbers section titles only and keeps equal titles distinct', () => {
    const blocks: AdviceBlock[] = [
      { type: 'heading', level: 2, text: 'Choisir son bois' },
      { type: 'paragraph', text: 'x' },
      { type: 'heading', level: 3, text: 'Le chêne' },
      { type: 'heading', level: 2, text: 'Choisir son bois' },
      { type: 'heading', level: 2, text: '!!!' },
    ];
    expect([...headingAnchors(blocks)]).toEqual([
      [0, 'choisir-son-bois'],
      [3, 'choisir-son-bois-2'],
      [4, 'section'],
    ]);
  });
});

describe('filters', () => {
  const articles = [
    summary(1, { title: 'Entretenir le chêne', category: 'Entretien' }),
    summary(2, { title: 'Choisir une étagère', excerpt: 'Bois ou métal', category: 'Aménagement' }),
    summary(3, { title: 'Huile ou vernis', category: 'Entretien' }),
  ];

  it('lists each theme once, in alphabetical order, skipping empty ones', () => {
    expect(adviceCategories([...articles, summary(4)])).toEqual(['Aménagement', 'Entretien']);
  });

  it('searches without caring for accents or capitals, on every word', () => {
    expect(foldText('ÉTAGÈRE')).toBe('etagere');
    expect(filterAdvice(articles, { query: 'etagere' }).map((a) => a.id)).toEqual([2]);
    expect(filterAdvice(articles, { query: 'bois metal' }).map((a) => a.id)).toEqual([2]);
    expect(filterAdvice(articles, { query: 'entretien' }).map((a) => a.id)).toEqual([1, 3]);
    expect(filterAdvice(articles, { category: 'Entretien', query: 'huile' }).map((a) => a.id)).toEqual([3]);
    expect(filterAdvice(articles, {}).length).toBe(3);
  });

  it('suggests the same theme first, then the latest, never the article itself', () => {
    const list = [summary(1, { category: 'A' }), summary(2, { category: 'B' }), summary(3, { category: 'A' }), summary(4, { category: 'C' }), summary(5, { category: 'A' })];
    expect(relatedAdvice(list, { slug: 'conseil-1', category: 'A' }, 3).map((a) => a.id)).toEqual([3, 5, 2]);
    expect(relatedAdvice(list, { slug: 'conseil-2', category: '' }, 2).map((a) => a.id)).toEqual([1, 3]);
  });
});

describe('formatAdviceDate', () => {
  it('reads the day of a back timestamp the same way on server and browser', () => {
    expect(formatAdviceDate('2026-12-04 10:20:30')).toBe('4 décembre 2026');
    expect(formatAdviceDate('2026-01-31')).toBe('31 janvier 2026');
    expect(formatAdviceDate(null)).toBe('');
    expect(formatAdviceDate('n’importe quoi')).toBe('');
  });
});

describe('adviceArticleJsonLd', () => {
  it('describes the article for Google with absolute addresses and ISO days', () => {
    const article: AdviceArticle = { ...summary(1, { title: 'Entretenir le chêne', excerpt: 'Les gestes simples', cover_image_url: '/uploads/catalogue/a.jpg' }), content: [] };
    const data = adviceArticleJsonLd(article) as Record<string, unknown>;
    expect(data['@type']).toBe('Article');
    expect(data.headline).toBe('Entretenir le chêne');
    expect(data.datePublished).toBe('2026-12-04');
    expect(String(data.image)).toMatch(/^https?:\/\/.+\/uploads\/catalogue\/a\.jpg$/);
    expect(String(data.mainEntityOfPage)).toMatch(/\/conseils\/conseil-1$/);
  });
});

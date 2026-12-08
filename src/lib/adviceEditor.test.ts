import { describe, expect, it } from 'vitest';
import { cleanBlocks, createBlock, insertBlock, isBlockEmpty, moveBlock, publishAdvice, withKeys, withoutKeys } from './adviceEditor';

describe('blocks of the editor', () => {
  it('creates an empty block of each kind with its own key', () => {
    const keys = (['heading', 'paragraph', 'image', 'list', 'tip'] as const).map((type) => createBlock(type));
    expect(new Set(keys.map((block) => block.key)).size).toBe(5);
    expect(keys.every(isBlockEmpty)).toBe(true);
    expect(createBlock('heading')).toMatchObject({ type: 'heading', level: 2 });
  });

  it('sends the back no key, no empty block and trimmed text', () => {
    const blocks = withKeys([
      { type: 'heading', level: 2, text: '  Entretien ' },
      { type: 'paragraph', text: '   ' },
      { type: 'list', ordered: false, items: [' un ', '', 'deux'] },
      { type: 'image', url: '', alt: 'vide', caption: '' },
      { type: 'image', url: ' /uploads/a.jpg ', alt: ' Chêne ', caption: '' },
    ]);
    expect(cleanBlocks(blocks)).toEqual([
      { type: 'heading', level: 2, text: 'Entretien' },
      { type: 'list', ordered: false, items: ['un', 'deux'] },
      { type: 'image', url: '/uploads/a.jpg', alt: 'Chêne', caption: '' },
    ]);
    expect(withoutKeys(blocks)[0]).not.toHaveProperty('key');
  });

  it('moves and inserts without mutating the list, and ignores impossible moves', () => {
    const list = ['a', 'b', 'c'];
    expect(moveBlock(list, 0, 1)).toEqual(['b', 'a', 'c']);
    expect(moveBlock(list, 2, 0)).toEqual(['c', 'a', 'b']);
    expect(moveBlock(list, 0, -1)).toEqual(list);
    expect(moveBlock(list, 2, 3)).toEqual(list);
    expect(insertBlock(list, 1, 'x')).toEqual(['a', 'x', 'b', 'c']);
    expect(insertBlock(list, 99, 'x')).toEqual(['a', 'b', 'c', 'x']);
    expect(list).toEqual(['a', 'b', 'c']);
  });

  it('lists what is missing before publishing, without ever blocking', () => {
    expect(publishAdvice({ excerpt: '', cover_image_url: null, category: '', blocks: [] })).toHaveLength(4);
    expect(publishAdvice({ excerpt: 'r', cover_image_url: '/a.jpg', category: 'Entretien', blocks: [{ type: 'paragraph', text: 'x' }] })).toEqual([]);
  });
});

import { useState } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const toastError = vi.fn();
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: (message: string) => toastError(message) } }));

import { AdviceBlockEditor } from './AdviceBlockEditor';
import { cleanBlocks, withKeys, type EditableBlock } from '@/lib/adviceEditor';
import type { AdviceBlock } from '@/lib/advice';

function Harness({ initial = [], onUploadImage = vi.fn() }: { initial?: AdviceBlock[]; onUploadImage?: (file: File) => Promise<string> }) {
  const [blocks, setBlocks] = useState<EditableBlock[]>(() => withKeys(initial));
  return (
    <>
      <AdviceBlockEditor blocks={blocks} onChange={setBlocks} onUploadImage={onUploadImage} />
      <output data-testid="content">{JSON.stringify(cleanBlocks(blocks))}</output>
    </>
  );
}

const content = () => JSON.parse(screen.getByTestId('content').textContent ?? '[]') as AdviceBlock[];
const paragraph = (text: string): AdviceBlock => ({ type: 'paragraph', text });

describe('AdviceBlockEditor', () => {
  beforeEach(() => toastError.mockReset());

  it('starts an empty article with a first block chosen by its kind', () => {
    render(<Harness />);
    expect(screen.getByText(/Votre conseil est vide/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Texte' }));
    const field = screen.getByRole('textbox', { name: 'Texte du paragraphe' });
    expect(field).toHaveFocus();
    fireEvent.change(field, { target: { value: 'Bonjour' } });
    expect(content()).toEqual([paragraph('Bonjour')]);
  });

  it('inserts a block between two others, where the plus button is', () => {
    render(<Harness initial={[paragraph('premier'), paragraph('dernier')]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Insérer un bloc après le bloc 1' }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Insérer un bloc après le bloc 1' })).getByRole('button', { name: 'Titre' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Texte du titre' }), { target: { value: 'Au milieu' } });
    expect(content().map((block) => block.type)).toEqual(['paragraph', 'heading', 'paragraph']);
    expect(content()[1]).toMatchObject({ text: 'Au milieu', level: 2 });
  });

  it('moves and deletes blocks, and disables the moves that go nowhere', () => {
    render(<Harness initial={[paragraph('A'), paragraph('B'), paragraph('C')]} />);
    expect(screen.getByRole('button', { name: 'Monter le bloc 1 (Texte)' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Descendre le bloc 3 (Texte)' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Descendre le bloc 1 (Texte)' }));
    expect(content()).toEqual([paragraph('B'), paragraph('A'), paragraph('C')]);
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer le bloc 2 (Texte)' }));
    expect(content()).toEqual([paragraph('B'), paragraph('C')]);
  });

  it('keeps the right text in the right block after a move', () => {
    render(<Harness initial={[paragraph('A'), paragraph('B')]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Descendre le bloc 1 (Texte)' }));
    const fields = screen.getAllByRole('textbox', { name: 'Texte du paragraphe' });
    expect(fields.map((field) => (field as HTMLTextAreaElement).value)).toEqual(['B', 'A']);
  });

  it('edits a list one item per line and switches it to numbered', () => {
    render(<Harness initial={[{ type: 'list', ordered: false, items: ['un'] }]} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Éléments de la liste' }), { target: { value: 'un\ndeux\n' } });
    fireEvent.click(screen.getByRole('button', { name: 'Numérotée' }));
    expect(content()).toEqual([{ type: 'list', ordered: true, items: ['un', 'deux'] }]);
  });

  it('sets the level of a heading', () => {
    render(<Harness initial={[{ type: 'heading', level: 2, text: 'Titre' }]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Sous-titre' }));
    expect(content()).toEqual([{ type: 'heading', level: 3, text: 'Titre' }]);
  });

  it('uploads a picked image and shows it with its description and caption fields', async () => {
    const onUploadImage = vi.fn().mockResolvedValue('/uploads/catalogue/nouvelle.jpg');
    render(<Harness initial={[{ type: 'image', url: '', alt: '', caption: '' }]} onUploadImage={onUploadImage} />);
    const file = new File(['x'], 'photo.jpg', { type: 'image/jpeg' });
    fireEvent.change(screen.getByLabelText('Fichier image'), { target: { files: [file] } });
    await waitFor(() => expect(screen.getByRole('img')).toHaveAttribute('src', '/uploads/catalogue/nouvelle.jpg'));
    expect(onUploadImage).toHaveBeenCalledWith(file);
    fireEvent.change(screen.getByLabelText("Description de l'image"), { target: { value: 'Chêne' } });
    fireEvent.change(screen.getByLabelText('Légende (facultatif)'), { target: { value: 'Huilé' } });
    expect(content()).toEqual([{ type: 'image', url: '/uploads/catalogue/nouvelle.jpg', alt: 'Chêne', caption: 'Huilé' }]);
  });

  it('tells the admin when an upload fails and leaves the block empty', async () => {
    const onUploadImage = vi.fn().mockRejectedValue(new Error('Fichier trop volumineux.'));
    render(<Harness initial={[{ type: 'image', url: '', alt: '', caption: '' }]} onUploadImage={onUploadImage} />);
    fireEvent.change(screen.getByLabelText('Fichier image'), { target: { files: [new File(['x'], 'photo.jpg', { type: 'image/jpeg' })] } });
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Fichier trop volumineux.'));
    expect(content()).toEqual([]);
  });

  it('refuses a file that is not an image without calling the server', () => {
    const onUploadImage = vi.fn();
    render(<Harness initial={[{ type: 'image', url: '', alt: '', caption: '' }]} onUploadImage={onUploadImage} />);
    fireEvent.change(screen.getByLabelText('Fichier image'), { target: { files: [new File(['x'], 'notes.pdf', { type: 'application/pdf' })] } });
    expect(onUploadImage).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledWith('Choisissez une image (JPG, PNG ou WEBP).');
  });
});

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const toastSuccess = vi.fn();
const toastError = vi.fn();
vi.mock('react-hot-toast', () => ({ default: { success: (m: string) => toastSuccess(m), error: (m: string) => toastError(m) } }));

import { DashboardAdvice } from './DashboardAdvice';
import type { AdviceArticle, AdviceSummary } from '@/lib/advice';

const summary = (id: number, over: Partial<AdviceSummary> = {}): AdviceSummary => ({
  id,
  slug: `conseil-${id}`,
  title: `Conseil ${id}`,
  excerpt: '',
  category: '',
  cover_image_url: null,
  cover_image_alt: '',
  reading_minutes: 2,
  status: 'draft',
  published_at: null,
  created_at: '2026-12-01 09:00:00',
  updated_at: '2026-12-02 09:00:00',
  ...over,
});

let store: AdviceSummary[];
let calls: { method: string; url: string; body: Record<string, unknown> | null }[];
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const fetchMock = vi.fn(async (input: string, init: RequestInit = {}) => {
  const url = new URL(input, 'http://localhost');
  const method = init.method ?? 'GET';
  const body = typeof init.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : null;
  calls.push({ method, url: url.pathname + url.search, body });
  if (url.pathname !== '/backend/api/admin/advice.php') return json({}, 404);
  if (method === 'GET' && url.searchParams.has('id')) {
    const found = store.find((article) => article.id === Number(url.searchParams.get('id')));
    const article: AdviceArticle = { ...found!, content: [{ type: 'heading', level: 2, text: 'Au quotidien' }, { type: 'paragraph', text: 'Un chiffon doux.' }] };
    return json({ success: true, article });
  }
  if (method === 'GET') return json({ success: true, articles: store });
  if (method === 'POST') {
    const created = summary(store.length + 10, { title: String(body?.title), status: body?.status as AdviceSummary['status'], slug: 'mon-nouveau-conseil' });
    store = [created, ...store];
    return json({ success: true, id: created.id, slug: created.slug }, 201);
  }
  if (method === 'PUT') {
    store = store.map((article) => (article.id === body?.id ? { ...article, ...(body as Partial<AdviceSummary>) } : article));
    return json({ success: true });
  }
  if (method === 'DELETE') {
    store = store.filter((article) => article.id !== Number(url.searchParams.get('id')));
    return json({ success: true });
  }
  return json({}, 405);
});

const writes = () => calls.filter((call) => call.method !== 'GET');

describe('DashboardAdvice', () => {
  beforeEach(() => {
    calls = [];
    toastSuccess.mockReset();
    toastError.mockReset();
    store = [
      summary(1, { title: 'Entretenir le chêne', category: 'Entretien', status: 'published', published_at: '2026-12-03 08:00:00' }),
      summary(2, { title: 'Choisir une étagère', category: 'Aménagement' }),
    ];
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('lists the articles with their state and counts, and filters them', async () => {
    render(<DashboardAdvice />);
    expect(await screen.findByText('Entretenir le chêne')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tous (2)' })).toBeInTheDocument();
    expect(screen.getByText('Publié le 3 décembre 2026', { exact: false })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Brouillons (1)' }));
    expect(screen.queryByText('Entretenir le chêne')).toBeNull();
    expect(screen.getByText('Choisir une étagère')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tous (2)' }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Rechercher un conseil' }), { target: { value: 'etagere' } });
    expect(screen.queryByText('Entretenir le chêne')).toBeNull();
    expect(screen.getByText('Choisir une étagère')).toBeInTheDocument();
  });

  it('invites to write the first article when there is none', async () => {
    store = [];
    render(<DashboardAdvice />);
    expect(await screen.findByText('Aucun conseil pour le moment')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Écrire le premier conseil' })).toBeInTheDocument();
  });

  it('says so, and offers to retry, when the server does not answer', async () => {
    fetchMock.mockImplementationOnce(async () => json({ success: false, message: 'Non autorisé' }, 401));
    render(<DashboardAdvice />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Non autorisé');
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByText('Entretenir le chêne')).toBeInTheDocument();
  });

  it('publishes and unpublishes from the list in one click', async () => {
    render(<DashboardAdvice />);
    fireEvent.click(await screen.findByRole('button', { name: 'Publier « Choisir une étagère »' }));
    await waitFor(() => expect(writes()).toEqual([{ method: 'PUT', url: '/backend/api/admin/advice.php', body: { id: 2, status: 'published' } }]));
    fireEvent.click(await screen.findByRole('button', { name: 'Retirer « Entretenir le chêne » du site' }));
    await waitFor(() => expect(writes()[1].body).toEqual({ id: 1, status: 'draft' }));
  });

  it('deletes only after the admin confirms', async () => {
    render(<DashboardAdvice />);
    fireEvent.click(await screen.findByRole('button', { name: 'Supprimer « Choisir une étagère »' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Supprimer ce conseil ?')).toBeInTheDocument();
    expect(writes()).toEqual([]);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Annuler' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(writes()).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer « Choisir une étagère »' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Supprimer' }));
    await waitFor(() => expect(writes()).toEqual([{ method: 'DELETE', url: '/backend/api/admin/advice.php?id=2', body: null }]));
    await waitFor(() => expect(screen.queryByText('Choisir une étagère')).toBeNull());
  });

  it('writes a new article, then publishes it with its blocks and no editor keys', async () => {
    render(<DashboardAdvice />);
    fireEvent.click(await screen.findByRole('button', { name: 'Nouveau conseil' }));

    fireEvent.click(screen.getByRole('button', { name: 'Publier sur le site' }));
    expect(toastError).toHaveBeenCalledWith(expect.stringContaining('titre'));
    expect(writes()).toEqual([]);

    fireEvent.change(screen.getByLabelText('Titre'), { target: { value: '  Mon nouveau conseil ' } });
    fireEvent.change(screen.getByLabelText('Thème du conseil'), { target: { value: 'Entretien' } });
    fireEvent.click(screen.getByRole('button', { name: 'Texte' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Texte du paragraphe' }), { target: { value: 'Le contenu.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Publier sur le site' }));

    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toMatchObject({ method: 'POST', url: '/backend/api/admin/advice.php' });
    expect(writes()[0].body).toEqual({
      title: 'Mon nouveau conseil',
      excerpt: '',
      category: 'Entretien',
      cover_image_url: null,
      cover_image_alt: '',
      content: [{ type: 'paragraph', text: 'Le contenu.' }],
      status: 'published',
    });
    expect(await screen.findByRole('link', { name: /Voir sur le site/ })).toHaveAttribute('href', '/conseils/mon-nouveau-conseil');
    expect(toastSuccess).toHaveBeenCalledWith('Conseil publié sur le site');
    expect(screen.getByText('Tout est enregistré')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Titre'), { target: { value: 'Mon conseil revu' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer les modifications' }));
    await waitFor(() => expect(writes()).toHaveLength(2));
    expect(writes()[1]).toMatchObject({ method: 'PUT', body: { id: 12, title: 'Mon conseil revu', status: 'published' } });
  });

  it('loads an existing article into the editor and asks before dropping unsaved changes', async () => {
    render(<DashboardAdvice />);
    fireEvent.click(await screen.findByRole('button', { name: 'Modifier « Entretenir le chêne »' }));
    expect(await screen.findByLabelText('Titre')).toHaveValue('Entretenir le chêne');
    expect(screen.getByRole('textbox', { name: 'Texte du titre' })).toHaveValue('Au quotidien');
    expect(screen.getByRole('textbox', { name: 'Texte du paragraphe' })).toHaveValue('Un chiffon doux.');
    expect(screen.getByText('Tout est enregistré')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retour aux conseils' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await screen.findByRole('button', { name: 'Nouveau conseil' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Modifier « Entretenir le chêne »' }));
    fireEvent.change(await screen.findByLabelText('Titre'), { target: { value: 'Autre titre' } });
    expect(screen.getByText('Modifications non enregistrées')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retour aux conseils' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Continuer à écrire' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByLabelText('Titre')).toHaveValue('Autre titre');
    fireEvent.click(screen.getByRole('button', { name: 'Retour aux conseils' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Quitter sans enregistrer' }));
    expect(await screen.findByRole('button', { name: 'Nouveau conseil' })).toBeInTheDocument();
    expect(writes()).toEqual([]);
  });

  it('shows the article as the site will, in the preview tab', async () => {
    render(<DashboardAdvice />);
    fireEvent.click(await screen.findByRole('button', { name: 'Modifier « Entretenir le chêne »' }));
    await screen.findByLabelText('Titre');
    fireEvent.click(screen.getByRole('button', { name: 'Aperçu' }));
    const preview = screen.getByRole('article', { name: 'Aperçu du conseil' });
    expect(within(preview).getByRole('heading', { level: 1, name: 'Entretenir le chêne' })).toBeInTheDocument();
    expect(within(preview).getByRole('heading', { level: 2, name: 'Au quotidien' })).toBeInTheDocument();
    expect(within(preview).getByText('Un chiffon doux.')).toBeInTheDocument();
  });
});

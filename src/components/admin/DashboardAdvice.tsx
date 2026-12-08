"use client"

import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { IconBulb, IconExternalLink, IconLoader2, IconPencil, IconPlus, IconTrash, IconWorldOff, IconWorldUpload } from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { AdviceEditor } from './AdviceEditor';
import { adviceCategories, adviceHref, filterAdvice, formatAdviceDate, type AdviceSummary } from '@/lib/advice';
import { adviceAdminApi } from '@/lib/adviceAdminApi';

type StatusFilter = 'all' | 'published' | 'draft';

const FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'Tous' },
  { value: 'published', label: 'Publiés' },
  { value: 'draft', label: 'Brouillons' },
];

function StatusBadge({ status }: { status: AdviceSummary['status'] }) {
  const published = status === 'published';
  return (
    <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${published ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>
      {published ? 'Publié' : 'Brouillon'}
    </span>
  );
}

export function DashboardAdvice() {
  const [articles, setArticles] = useState<AdviceSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // null : liste ; { id: null } : nouveau conseil ; { id } : conseil existant
  const [editing, setEditing] = useState<{ id: number | null } | null>(null);
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [query, setQuery] = useState('');
  const [toDelete, setToDelete] = useState<AdviceSummary | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      setArticles(await adviceAdminApi.list());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chargement impossible.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const categories = useMemo(() => adviceCategories(articles ?? []), [articles]);
  const counts = useMemo(() => ({
    all: articles?.length ?? 0,
    published: articles?.filter((article) => article.status === 'published').length ?? 0,
    draft: articles?.filter((article) => article.status === 'draft').length ?? 0,
  }), [articles]);
  const shown = useMemo(
    () => filterAdvice(articles ?? [], { query }).filter((article) => filter === 'all' || article.status === filter),
    [articles, query, filter]
  );

  const closeEditor = () => {
    setEditing(null);
    void load();
  };

  const togglePublished = async (article: AdviceSummary) => {
    const next = article.status === 'published' ? 'draft' : 'published';
    setBusyId(article.id);
    try {
      await adviceAdminApi.update(article.id, { status: next });
      toast.success(next === 'published' ? 'Conseil publié sur le site' : 'Conseil retiré du site (brouillon)');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'La modification a échoué.');
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setBusyId(toDelete.id);
    try {
      await adviceAdminApi.remove(toDelete.id);
      toast.success('Conseil supprimé');
      setToDelete(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'La suppression a échoué.');
    } finally {
      setBusyId(null);
    }
  };

  if (editing) {
    return <AdviceEditor key={editing.id ?? 'new'} articleId={editing.id} categories={categories} onClose={closeEditor} />;
  }

  return (
    <div className="space-y-6 px-4 lg:px-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-xl font-semibold tracking-tight">Conseils</h3>
          <p className="max-w-[60ch] text-sm text-muted-foreground">
            Écrivez des conseils avec du texte et des images. Ils apparaissent sur la page Conseils du site dès que vous les publiez ; un brouillon reste visible ici seulement.
          </p>
        </div>
        <Button onClick={() => setEditing({ id: null })} className="sm:flex-none">
          <IconPlus /> Nouveau conseil
        </Button>
      </div>

      {articles === null && !error && (
        <div className="flex justify-center py-12">
          <IconLoader2 className="animate-spin text-primary" size={40} aria-label="Chargement" />
        </div>
      )}

      {error && (
        <div role="alert" className="flex flex-col items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm">
          <p className="text-destructive">{error}</p>
          <Button variant="outline" size="sm" onClick={() => void load()}>Réessayer</Button>
        </div>
      )}

      {articles !== null && articles.length === 0 && (
        <div className="rounded-lg border-2 border-dashed bg-muted/50 py-12 text-center">
          <IconBulb className="mx-auto mb-4 text-muted-foreground" size={48} aria-hidden="true" />
          <p className="font-medium">Aucun conseil pour le moment</p>
          <p className="mx-auto mt-1 max-w-[46ch] text-sm text-muted-foreground">
            Un conseil se compose de blocs : titres, textes, images, listes et astuces. Vous pouvez en ajouter autant que vous voulez, au fil de l&apos;eau.
          </p>
          <Button variant="outline" onClick={() => setEditing({ id: null })} className="mt-4">
            Écrire le premier conseil
          </Button>
        </div>
      )}

      {articles !== null && articles.length > 0 && (
        <>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div role="group" aria-label="Filtrer par état" className="flex flex-wrap gap-2">
              {FILTERS.map(({ value, label }) => (
                <Button key={value} type="button" size="sm" variant={filter === value ? 'default' : 'outline'} aria-pressed={filter === value} onClick={() => setFilter(value)}>
                  {label} ({counts[value]})
                </Button>
              ))}
            </div>
            <Input type="search" aria-label="Rechercher un conseil" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher un conseil" className="lg:max-w-xs" />
          </div>

          {shown.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Aucun conseil ne correspond.</p>
          ) : (
            <ul className="m-0 list-none divide-y overflow-hidden rounded-xl border bg-card p-0">
              {shown.map((article) => (
                <li key={article.id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-4">
                    <div className="flex h-14 w-24 shrink-0 items-center justify-center overflow-hidden rounded bg-muted text-muted-foreground">
                      {article.cover_image_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={article.cover_image_url} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <IconBulb size={22} aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <button type="button" onClick={() => setEditing({ id: article.id })} className="block max-w-full truncate text-left font-medium hover:underline">
                        {article.title}
                      </button>
                      <p className="m-0 truncate text-xs text-muted-foreground">
                        {[article.category || 'Sans thème', `${article.reading_minutes} min`, article.status === 'published' ? `Publié le ${formatAdviceDate(article.published_at)}` : `Modifié le ${formatAdviceDate(article.updated_at)}`].join(' · ')}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 sm:justify-end">
                    <StatusBadge status={article.status} />
                    <div className="flex items-center gap-0.5">
                      <Button variant="ghost" size="icon-sm" aria-label={`Modifier « ${article.title} »`} title="Modifier" onClick={() => setEditing({ id: article.id })}>
                        <IconPencil />
                      </Button>
                      {article.status === 'published' && (
                        <Button asChild variant="ghost" size="icon-sm">
                          <a href={adviceHref(article.slug)} target="_blank" rel="noopener noreferrer" aria-label={`Voir « ${article.title} » sur le site`} title="Voir sur le site">
                            <IconExternalLink />
                          </a>
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        disabled={busyId === article.id}
                        aria-label={article.status === 'published' ? `Retirer « ${article.title} » du site` : `Publier « ${article.title} »`}
                        title={article.status === 'published' ? 'Retirer du site' : 'Publier'}
                        onClick={() => void togglePublished(article)}
                      >
                        {article.status === 'published' ? <IconWorldOff /> : <IconWorldUpload />}
                      </Button>
                      <Button variant="ghost" size="icon-sm" className="text-destructive hover:text-destructive" aria-label={`Supprimer « ${article.title} »`} title="Supprimer" onClick={() => setToDelete(article)}>
                        <IconTrash />
                      </Button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <Dialog open={toDelete !== null} onOpenChange={(open) => !open && setToDelete(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Supprimer ce conseil ?</DialogTitle>
            <DialogDescription>
              « {toDelete?.title} » sera retiré du site et supprimé définitivement. Pour le garder sans l&apos;afficher, repassez-le en brouillon à la place.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setToDelete(null)}>Annuler</Button>
            <Button variant="destructive" disabled={busyId !== null} onClick={() => void confirmDelete()}>
              {busyId !== null && <IconLoader2 className="animate-spin" />}
              Supprimer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

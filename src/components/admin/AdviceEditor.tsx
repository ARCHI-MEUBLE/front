"use client"

import { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  IconArrowLeft,
  IconDeviceFloppy,
  IconExternalLink,
  IconEye,
  IconLoader2,
  IconPencil,
  IconPhoto,
  IconWorldUpload,
} from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { AdviceBlocks } from '@/components/advice/AdviceBlocks';
import { AdviceBlockEditor } from './AdviceBlockEditor';
import { ADVICE_LIMITS, adviceHref, formatAdviceDate, type AdviceStatus } from '@/lib/advice';
import { adviceAdminApi, type AdviceDraft } from '@/lib/adviceAdminApi';
import { cleanBlocks, publishAdvice, withKeys, type EditableBlock } from '@/lib/adviceEditor';

interface AdviceEditorProps {
  // null : nouveau conseil
  articleId: number | null;
  // Thèmes déjà utilisés, proposés à la saisie : on les réutilise au lieu d'en inventer de presque identiques
  categories: string[];
  onClose: () => void;
}

const EMPTY_SNAPSHOT = JSON.stringify({ title: '', excerpt: '', category: '', cover_image_url: null, cover_image_alt: '', content: [], status: 'draft' });

export function AdviceEditor({ articleId, categories, onClose }: AdviceEditorProps) {
  const [currentId, setCurrentId] = useState<number | null>(articleId);
  const [slug, setSlug] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(articleId !== null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [excerpt, setExcerpt] = useState('');
  const [category, setCategory] = useState('');
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [coverAlt, setCoverAlt] = useState('');
  const [blocks, setBlocks] = useState<EditableBlock[]>([]);
  const [status, setStatus] = useState<AdviceStatus>('draft');
  const [publishedAt, setPublishedAt] = useState<string | null>(null);
  const [savedSnapshot, setSavedSnapshot] = useState(articleId === null ? EMPTY_SNAPSHOT : '');
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const [view, setView] = useState<'edit' | 'preview'>('edit');
  const [titleError, setTitleError] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const titleInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);

  const draftOf = (nextStatus: AdviceStatus): AdviceDraft => ({
    title: title.trim(),
    excerpt: excerpt.trim(),
    category: category.trim(),
    cover_image_url: coverUrl,
    cover_image_alt: coverAlt.trim(),
    content: cleanBlocks(blocks),
    status: nextStatus,
  });
  const current = draftOf(status);
  const snapshot = JSON.stringify(current);
  const isDirty = !isLoading && !loadError && snapshot !== savedSnapshot;

  useEffect(() => {
    if (articleId === null) return;
    let cancelled = false;
    adviceAdminApi
      .get(articleId)
      .then((article) => {
        if (cancelled) return;
        setSlug(article.slug);
        setTitle(article.title);
        setExcerpt(article.excerpt);
        setCategory(article.category);
        setCoverUrl(article.cover_image_url);
        setCoverAlt(article.cover_image_alt);
        setBlocks(withKeys(article.content));
        setStatus(article.status);
        setPublishedAt(article.published_at);
        setSavedSnapshot(JSON.stringify({
          title: article.title.trim(),
          excerpt: article.excerpt.trim(),
          category: article.category.trim(),
          cover_image_url: article.cover_image_url,
          cover_image_alt: article.cover_image_alt.trim(),
          content: article.content,
          status: article.status,
        }));
      })
      .catch((error: Error) => !cancelled && setLoadError(error.message))
      .finally(() => !cancelled && setIsLoading(false));
    return () => {
      cancelled = true;
    };
  }, [articleId]);

  // Fermeture de l'onglet ou rechargement avec des modifications non enregistrées
  useEffect(() => {
    if (!isDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);

  const save = async (nextStatus: AdviceStatus) => {
    if (!title.trim()) {
      setTitleError(true);
      setView('edit');
      titleInput.current?.focus();
      toast.error('Donnez un titre au conseil avant de l’enregistrer.');
      return;
    }
    const draft = draftOf(nextStatus);
    setIsSaving(true);
    try {
      if (currentId === null) {
        const created = await adviceAdminApi.create(draft);
        setCurrentId(created.id);
        setSlug(created.slug);
      } else {
        await adviceAdminApi.update(currentId, draft);
      }
      if (nextStatus === 'published' && !publishedAt) setPublishedAt(new Date().toISOString().slice(0, 10));
      setStatus(nextStatus);
      setBlocks(withKeys(draft.content));
      setSavedSnapshot(JSON.stringify(draft));
      setTitleError(false);
      toast.success(nextStatus === 'published' ? (status === 'published' ? 'Modifications publiées' : 'Conseil publié sur le site') : status === 'published' ? 'Conseil repassé en brouillon' : 'Brouillon enregistré');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "L'enregistrement a échoué.");
    } finally {
      setIsSaving(false);
    }
  };

  const uploadCover = async (file: File | undefined) => {
    if (!file) return;
    setIsUploadingCover(true);
    try {
      setCoverUrl(await adviceAdminApi.uploadImage(file));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "L'envoi de l'image a échoué.");
    } finally {
      setIsUploadingCover(false);
      if (coverInput.current) coverInput.current.value = '';
    }
  };

  const requestClose = () => (isDirty ? setIsLeaving(true) : onClose());
  const advice = useMemo(() => publishAdvice({ excerpt, cover_image_url: coverUrl, category, blocks }), [excerpt, coverUrl, category, blocks]);
  const isPublished = status === 'published';

  if (isLoading || loadError) {
    return (
      <div className="px-4 lg:px-6">
        <Button variant="ghost" size="sm" onClick={onClose}>
          <IconArrowLeft /> Retour aux conseils
        </Button>
        <div className="flex justify-center py-16 text-sm text-muted-foreground">
          {loadError ? <p role="alert" className="text-destructive">{loadError}</p> : <IconLoader2 className="animate-spin" size={32} aria-label="Chargement" />}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 px-4 lg:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" onClick={requestClose}>
          <IconArrowLeft /> Retour aux conseils
        </Button>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <span className={`whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${isPublished ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>
            {isPublished ? `Publié${publishedAt ? ` le ${formatAdviceDate(publishedAt)}` : ''}` : 'Brouillon'}
          </span>
          {isPublished && slug && (
            <Button asChild variant="outline" size="sm">
              <a href={adviceHref(slug)} target="_blank" rel="noopener noreferrer">
                <IconExternalLink /> Voir sur le site
              </a>
            </Button>
          )}
          <div role="group" aria-label="Affichage" className="inline-flex rounded-md border p-0.5">
            <Button type="button" size="sm" variant={view === 'edit' ? 'default' : 'ghost'} aria-pressed={view === 'edit'} onClick={() => setView('edit')}>
              <IconPencil /> Écrire
            </Button>
            <Button type="button" size="sm" variant={view === 'preview' ? 'default' : 'ghost'} aria-pressed={view === 'preview'} onClick={() => setView('preview')}>
              <IconEye /> Aperçu
            </Button>
          </div>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        {view === 'preview' ? (
          <article aria-label="Aperçu du conseil" className="flex min-w-0 flex-col gap-6 rounded-xl border bg-am-paper p-[clamp(20px,4vw,48px)] text-black">
            <p className="m-0 text-xs text-black/60">Aperçu : c&apos;est ainsi que le conseil s&apos;affichera sur le site.</p>
            <header className="flex flex-col gap-4">
              {category.trim() && <p className="m-0 eyebrow-lg text-black/70">{category.trim()}</p>}
              <h1 className="m-0 text-title text-black">{title.trim() || 'Titre du conseil'}</h1>
              {excerpt.trim() && <p className="m-0 text-lead text-black/85">{excerpt.trim()}</p>}
            </header>
            {coverUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={coverUrl} alt={coverAlt} className="w-full rounded object-cover" style={{ aspectRatio: '16/9' }} />
            )}
            <div className="max-w-[720px]">
              <AdviceBlocks blocks={current.content} />
            </div>
          </article>
        ) : (
          <div className="min-w-0 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Le conseil</CardTitle>
                <CardDescription>Le titre et le résumé s&apos;affichent sur la carte du conseil et dans Google.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="advice-title">Titre</Label>
                  <Input
                    id="advice-title"
                    ref={titleInput}
                    value={title}
                    maxLength={ADVICE_LIMITS.title}
                    aria-invalid={titleError}
                    placeholder="Ex : Comment entretenir un meuble en chêne"
                    onChange={(event) => { setTitle(event.target.value); setTitleError(false); }}
                  />
                  {titleError && <p role="alert" className="text-xs text-destructive">Le titre est obligatoire.</p>}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="advice-excerpt">Résumé</Label>
                  <Textarea id="advice-excerpt" value={excerpt} rows={3} maxLength={ADVICE_LIMITS.excerpt} placeholder="Deux phrases pour donner envie de lire la suite." onChange={(event) => setExcerpt(event.target.value)} />
                  <p className="text-xs text-muted-foreground">{excerpt.length} / {ADVICE_LIMITS.excerpt} caractères</p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Contenu</CardTitle>
                <CardDescription>Ajoutez des blocs dans l&apos;ordre où le lecteur les verra. Utilisez les flèches pour les déplacer.</CardDescription>
              </CardHeader>
              <CardContent>
                <AdviceBlockEditor blocks={blocks} onChange={setBlocks} onUploadImage={(file) => adviceAdminApi.uploadImage(file)} />
              </CardContent>
            </Card>
          </div>
        )}

        <aside className="min-w-0 space-y-6 xl:sticky xl:top-4 xl:self-start">
          <Card>
            <CardHeader>
              <CardTitle>Thème</CardTitle>
              <CardDescription>Les visiteurs filtrent les conseils par thème.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-1.5">
              <Label htmlFor="advice-category">Thème du conseil</Label>
              <Input id="advice-category" list="advice-categories" value={category} maxLength={ADVICE_LIMITS.category} placeholder="Ex : Entretien" onChange={(event) => setCategory(event.target.value)} />
              <datalist id="advice-categories">
                {categories.map((name) => <option key={name} value={name} />)}
              </datalist>
              {categories.length > 0 && <p className="text-xs text-muted-foreground">Déjà utilisés : {categories.join(', ')}.</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Image de couverture</CardTitle>
              <CardDescription>Affichée en haut du conseil et sur sa carte.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <input ref={coverInput} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label="Fichier de l'image de couverture" onChange={(event) => void uploadCover(event.target.files?.[0])} />
              {coverUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={coverUrl} alt={coverAlt || 'Image de couverture'} className="w-full rounded border object-cover" style={{ aspectRatio: '3/2' }} />
              ) : (
                <div className="flex items-center justify-center rounded border border-dashed bg-muted/40 text-muted-foreground" style={{ aspectRatio: '3/2' }}>
                  <IconPhoto size={32} aria-hidden="true" />
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" disabled={isUploadingCover} onClick={() => coverInput.current?.click()}>
                  {isUploadingCover ? <IconLoader2 className="animate-spin" /> : <IconPhoto />}
                  {isUploadingCover ? 'Envoi en cours…' : coverUrl ? "Remplacer l'image" : 'Choisir une image'}
                </Button>
                {coverUrl && (
                  <Button type="button" variant="ghost" size="sm" onClick={() => { setCoverUrl(null); setCoverAlt(''); }}>
                    Retirer
                  </Button>
                )}
              </div>
              {coverUrl && (
                <div className="space-y-1.5">
                  <Label htmlFor="advice-cover-alt">Description de l&apos;image</Label>
                  <Input id="advice-cover-alt" value={coverAlt} maxLength={ADVICE_LIMITS.short} placeholder="Ex : Atelier de menuiserie" onChange={(event) => setCoverAlt(event.target.value)} />
                </div>
              )}
            </CardContent>
          </Card>

          {advice.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Avant de publier</CardTitle>
                <CardDescription>Des conseils, rien de bloquant.</CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="m-0 list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
                  {advice.map((line) => <li key={line}>{line}</li>)}
                </ul>
              </CardContent>
            </Card>
          )}
        </aside>
      </div>

      <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-between gap-3 border-t bg-background/95 px-4 py-3 backdrop-blur lg:-mx-6 lg:px-6">
        <p role="status" className="text-sm text-muted-foreground">
          {isDirty ? 'Modifications non enregistrées' : currentId === null ? 'Nouveau conseil' : 'Tout est enregistré'}
        </p>
        <div className="flex flex-wrap gap-2">
          {isPublished ? (
            <>
              <Button variant="outline" disabled={isSaving} onClick={() => void save('draft')}>
                Repasser en brouillon
              </Button>
              <Button disabled={isSaving || !isDirty} onClick={() => void save('published')}>
                {isSaving ? <IconLoader2 className="animate-spin" /> : <IconDeviceFloppy />}
                Enregistrer les modifications
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" disabled={isSaving || !isDirty} onClick={() => void save('draft')}>
                {isSaving ? <IconLoader2 className="animate-spin" /> : <IconDeviceFloppy />}
                Enregistrer le brouillon
              </Button>
              <Button disabled={isSaving} onClick={() => void save('published')}>
                <IconWorldUpload />
                Publier sur le site
              </Button>
            </>
          )}
        </div>
      </div>

      <Dialog open={isLeaving} onOpenChange={setIsLeaving}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Quitter sans enregistrer ?</DialogTitle>
            <DialogDescription>Les modifications de ce conseil seront perdues.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsLeaving(false)}>Continuer à écrire</Button>
            <Button variant="destructive" onClick={onClose}>Quitter sans enregistrer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

"use client"

import { useRef, useState, type DragEvent, type ReactNode } from 'react';
import toast from 'react-hot-toast';
import {
  IconAlignLeft,
  IconArrowDown,
  IconArrowUp,
  IconBulb,
  IconHeading,
  IconList,
  IconLoader2,
  IconPhoto,
  IconPlus,
  IconTrash,
  IconX,
} from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ADVICE_LIMITS, type AdviceBlockType } from '@/lib/advice';
import { BLOCK_TYPES, blockLabel, createBlock, insertBlock, moveBlock, type EditableBlock } from '@/lib/adviceEditor';

const TYPE_ICONS: Record<AdviceBlockType, typeof IconHeading> = {
  heading: IconHeading,
  paragraph: IconAlignLeft,
  image: IconPhoto,
  list: IconList,
  tip: IconBulb,
};

const INLINE_HINT = 'Astuce : **mot** met en gras, [texte du lien](/models) crée un lien.';

interface FieldsProps<T extends EditableBlock> {
  block: T;
  onChange: (block: T) => void;
  autoFocus: boolean;
}

// Deux boutons exclusifs (niveau du titre, type de liste)
function Choice<V extends string | number | boolean>({ label, value, options, onChange }: {
  label: string;
  value: V;
  options: { value: V; label: string }[];
  onChange: (value: V) => void;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-md border p-0.5">
      {options.map((option) => (
        <Button
          key={String(option.value)}
          type="button"
          size="sm"
          variant={option.value === value ? 'default' : 'ghost'}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </Button>
      ))}
    </div>
  );
}

const rowsFor = (text: string, min = 3, max = 14) => Math.max(min, Math.min(max, text.split('\n').length + 1));

function HeadingFields({ block, onChange, autoFocus }: FieldsProps<Extract<EditableBlock, { type: 'heading' }>>) {
  return (
    <div className="space-y-3">
      <Choice
        label="Niveau du titre"
        value={block.level}
        options={[{ value: 2, label: 'Titre de section' }, { value: 3, label: 'Sous-titre' }]}
        onChange={(level) => onChange({ ...block, level: level === 3 ? 3 : 2 })}
      />
      <Input
        aria-label="Texte du titre"
        value={block.text}
        maxLength={ADVICE_LIMITS.short}
        autoFocus={autoFocus}
        placeholder={block.level === 2 ? 'Ex : Choisir son essence de bois' : 'Ex : Le chêne'}
        onChange={(event) => onChange({ ...block, text: event.target.value })}
      />
      {block.level === 2 && <p className="text-xs text-muted-foreground">Les titres de section forment le sommaire de l&apos;article.</p>}
    </div>
  );
}

function ParagraphFields({ block, onChange, autoFocus }: FieldsProps<Extract<EditableBlock, { type: 'paragraph' }>>) {
  return (
    <div className="space-y-2">
      <Textarea
        aria-label="Texte du paragraphe"
        value={block.text}
        rows={rowsFor(block.text)}
        maxLength={ADVICE_LIMITS.text}
        autoFocus={autoFocus}
        placeholder="Écrivez votre texte ici…"
        onChange={(event) => onChange({ ...block, text: event.target.value })}
      />
      <p className="text-xs text-muted-foreground">{INLINE_HINT}</p>
    </div>
  );
}

function ListFields({ block, onChange, autoFocus }: FieldsProps<Extract<EditableBlock, { type: 'list' }>>) {
  const text = block.items.join('\n');
  return (
    <div className="space-y-3">
      <Choice
        label="Type de liste"
        value={block.ordered}
        options={[{ value: false, label: 'À puces' }, { value: true, label: 'Numérotée' }]}
        onChange={(ordered) => onChange({ ...block, ordered })}
      />
      <Textarea
        aria-label="Éléments de la liste"
        value={text}
        rows={rowsFor(text, 4)}
        autoFocus={autoFocus}
        placeholder={'Un élément par ligne\nDeuxième élément\n…'}
        onChange={(event) => onChange({ ...block, items: event.target.value.split('\n') })}
      />
      <p className="text-xs text-muted-foreground">Un élément par ligne. Le gras et les liens fonctionnent aussi ici.</p>
    </div>
  );
}

function TipFields({ block, onChange, autoFocus }: FieldsProps<Extract<EditableBlock, { type: 'tip' }>>) {
  return (
    <div className="space-y-3">
      <Input
        aria-label="Titre de l'astuce"
        value={block.title}
        maxLength={ADVICE_LIMITS.short}
        autoFocus={autoFocus}
        placeholder="Astuce du menuisier (titre par défaut)"
        onChange={(event) => onChange({ ...block, title: event.target.value })}
      />
      <Textarea
        aria-label="Texte de l'astuce"
        value={block.text}
        rows={rowsFor(block.text)}
        maxLength={ADVICE_LIMITS.text}
        placeholder="Le conseil à mettre en avant…"
        onChange={(event) => onChange({ ...block, text: event.target.value })}
      />
    </div>
  );
}

function ImageFields({ block, onChange, onUploadImage }: Omit<FieldsProps<Extract<EditableBlock, { type: 'image' }>>, 'autoFocus'> & {
  onUploadImage: (file: File) => Promise<string>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Choisissez une image (JPG, PNG ou WEBP).');
      return;
    }
    setIsUploading(true);
    try {
      onChange({ ...block, url: await onUploadImage(file) });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "L'envoi de l'image a échoué.");
    } finally {
      setIsUploading(false);
      if (input.current) input.current.value = '';
    }
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setIsDragging(false);
    void upload(event.dataTransfer.files[0]);
  };

  return (
    <div className="space-y-3">
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-label="Fichier image" onChange={(event) => void upload(event.target.files?.[0])} />
      {block.url ? (
        <div className="flex flex-col gap-3 rounded-lg border bg-muted/40 p-3 sm:flex-row sm:items-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={block.url} alt={block.alt || 'Image du conseil'} className="max-h-40 w-full rounded object-contain sm:w-56" />
          <Button type="button" variant="outline" size="sm" disabled={isUploading} onClick={() => input.current?.click()}>
            {isUploading ? <IconLoader2 className="animate-spin" /> : <IconPhoto />}
            {isUploading ? 'Envoi en cours…' : "Remplacer l'image"}
          </Button>
        </div>
      ) : (
        <button
          type="button"
          disabled={isUploading}
          onClick={() => input.current?.click()}
          onDragOver={(event) => { event.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={onDrop}
          className={`flex w-full flex-col items-center gap-2 rounded-lg border-2 border-dashed px-4 py-8 text-sm text-muted-foreground transition-colors hover:bg-muted/50 ${isDragging ? 'border-primary bg-muted/50' : ''}`}
        >
          {isUploading ? <IconLoader2 className="animate-spin" size={28} /> : <IconPhoto size={28} />}
          <span className="font-medium text-foreground">{isUploading ? 'Envoi en cours…' : 'Choisir une image'}</span>
          <span>{isUploading ? 'La photo est réduite si besoin, patientez.' : 'ou glissez-la ici (JPG, PNG, WEBP)'}</span>
        </button>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`${block.key}-alt`}>Description de l&apos;image</Label>
          <Input id={`${block.key}-alt`} value={block.alt} maxLength={ADVICE_LIMITS.short} placeholder="Ex : Plan de travail en chêne huilé" onChange={(event) => onChange({ ...block, alt: event.target.value })} />
          <p className="text-xs text-muted-foreground">Lue par les lecteurs d&apos;écran et par Google.</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${block.key}-caption`}>Légende (facultatif)</Label>
          <Input id={`${block.key}-caption`} value={block.caption} maxLength={ADVICE_LIMITS.short} placeholder="Ex : Après deux ans d'usage" onChange={(event) => onChange({ ...block, caption: event.target.value })} />
        </div>
      </div>
    </div>
  );
}

// « Ajouter un bloc » : tous les types d'un coup en fin de liste, un « + » qui se déplie entre deux blocs
function InsertBlockMenu({ onPick, prominent, label }: { onPick: (type: AdviceBlockType) => void; prominent: boolean; label: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const choices = (
    <div role="group" aria-label={label} className="flex flex-wrap items-center justify-center gap-2">
      {BLOCK_TYPES.map(({ type, label: typeLabel, hint }) => {
        const Icon = TYPE_ICONS[type];
        return (
          <Button key={type} type="button" variant="outline" size="sm" title={hint} onClick={() => { onPick(type); setIsOpen(false); }}>
            <Icon />
            {typeLabel}
          </Button>
        );
      })}
    </div>
  );

  if (prominent) {
    return (
      <div className="mt-3 rounded-lg border border-dashed p-3">
        <p className="mb-2 text-center text-xs font-medium text-muted-foreground">Ajouter un bloc</p>
        {choices}
      </div>
    );
  }
  return (
    <div className="flex min-h-8 items-center justify-center py-1">
      {isOpen ? (
        <div className="flex items-center gap-2">
          {choices}
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Fermer" onClick={() => setIsOpen(false)}>
            <IconX />
          </Button>
        </div>
      ) : (
        <Button type="button" variant="ghost" size="icon-sm" aria-label={label} title={label} className="rounded-full text-muted-foreground" onClick={() => setIsOpen(true)}>
          <IconPlus />
        </Button>
      )}
    </div>
  );
}

function BlockFrame({ index, total, block, onMove, onRemove, children }: {
  index: number;
  total: number;
  block: EditableBlock;
  onMove: (to: number) => void;
  onRemove: () => void;
  children: ReactNode;
}) {
  const Icon = TYPE_ICONS[block.type];
  const name = `bloc ${index + 1} (${blockLabel(block.type)})`;
  return (
    <section aria-label={name} className="rounded-xl border bg-card shadow-xs">
      <div className="flex items-center justify-between gap-2 border-b px-3 py-1.5">
        <span className="flex items-center gap-2 text-sm font-medium">
          <Icon size={16} aria-hidden="true" />
          {blockLabel(block.type)}
          <span className="text-xs font-normal text-muted-foreground">{index + 1} / {total}</span>
        </span>
        <div className="flex items-center gap-0.5">
          <Button type="button" variant="ghost" size="icon-sm" aria-label={`Monter le ${name}`} disabled={index === 0} onClick={() => onMove(index - 1)}>
            <IconArrowUp />
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" aria-label={`Descendre le ${name}`} disabled={index === total - 1} onClick={() => onMove(index + 1)}>
            <IconArrowDown />
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" aria-label={`Supprimer le ${name}`} className="text-destructive hover:text-destructive" onClick={onRemove}>
            <IconTrash />
          </Button>
        </div>
      </div>
      <div className="p-3">{children}</div>
    </section>
  );
}

interface AdviceBlockEditorProps {
  blocks: EditableBlock[];
  onChange: (blocks: EditableBlock[]) => void;
  onUploadImage: (file: File) => Promise<string>;
}

// Constructeur de contenu : une pile de blocs (titre, texte, image, liste, astuce), dans l'ordre de l'article
export function AdviceBlockEditor({ blocks, onChange, onUploadImage }: AdviceBlockEditorProps) {
  const [focusKey, setFocusKey] = useState<string | null>(null);

  const insertAt = (index: number, type: AdviceBlockType) => {
    const block = createBlock(type);
    setFocusKey(block.key);
    onChange(insertBlock(blocks, index, block));
  };
  const replace = (index: number, next: EditableBlock) => onChange(blocks.map((block, i) => (i === index ? next : block)));

  const fields = (block: EditableBlock, index: number) => {
    const common = { autoFocus: block.key === focusKey, onChange: (next: EditableBlock) => replace(index, next) };
    switch (block.type) {
      case 'heading':
        return <HeadingFields {...common} block={block} onChange={common.onChange} />;
      case 'paragraph':
        return <ParagraphFields {...common} block={block} onChange={common.onChange} />;
      case 'list':
        return <ListFields {...common} block={block} onChange={common.onChange} />;
      case 'tip':
        return <TipFields {...common} block={block} onChange={common.onChange} />;
      case 'image':
        return <ImageFields block={block} onChange={common.onChange} onUploadImage={onUploadImage} />;
    }
  };

  if (blocks.length === 0) {
    return (
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">Votre conseil est vide. Commencez par un titre, un texte ou une image : vous pourrez les réordonner ensuite.</p>
        <InsertBlockMenu prominent label="Ajouter un premier bloc" onPick={(type) => insertAt(0, type)} />
      </div>
    );
  }

  return (
    <div>
      <ol className="m-0 list-none p-0">
        {blocks.map((block, index) => (
          <li key={block.key}>
            <BlockFrame index={index} total={blocks.length} block={block} onMove={(to) => onChange(moveBlock(blocks, index, to))} onRemove={() => onChange(blocks.filter((_, i) => i !== index))}>
              {fields(block, index)}
            </BlockFrame>
            <InsertBlockMenu
              prominent={index === blocks.length - 1}
              label={`Insérer un bloc après le bloc ${index + 1}`}
              onPick={(type) => insertAt(index + 1, type)}
            />
          </li>
        ))}
      </ol>
    </div>
  );
}

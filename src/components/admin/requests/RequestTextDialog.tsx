import { useEffect, useState } from 'react';
import { IconLoader2 } from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

export type TextDialogKind = 'message' | 'note' | 'refuse';

const COPY: Record<TextDialogKind, { title: string; description: (email: string) => string; label: string; submit: string; required: boolean }> = {
  message: {
    title: 'Envoyer un message au client',
    description: (email) => `Envoyé par e-mail à ${email}, et gardé dans l'historique de la demande.`,
    label: 'Message',
    submit: 'Envoyer le message',
    required: true,
  },
  note: {
    title: 'Ajouter une note',
    description: () => "Visible seulement dans l'admin : un appel, une précision du client, un rappel.",
    label: 'Note',
    submit: 'Ajouter la note',
    required: true,
  },
  refuse: {
    title: 'Refuser la demande',
    description: (email) => `Le client reçoit un e-mail poli à ${email} ; un devis en attente de réponse est retiré.`,
    label: 'Motif (facultatif, envoyé au client)',
    submit: 'Refuser la demande',
    required: false,
  },
};

interface RequestTextDialogProps {
  kind: TextDialogKind | null;
  email: string;
  onClose: () => void;
  onSubmit: (kind: TextDialogKind, text: string) => Promise<void>;
}

export function RequestTextDialog({ kind, email, onClose, onSubmit }: RequestTextDialogProps) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setText('');
    setError(null);
  }, [kind]);

  if (kind === null) return null;
  const copy = COPY[kind];

  const submit = async () => {
    if (copy.required && text.trim().length < 2) {
      setError(`${copy.label} vide.`);
      return;
    }
    setSending(true);
    setError(null);
    try {
      await onSubmit(kind, text.trim());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action impossible');
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !sending && onClose()}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>{copy.title}</DialogTitle>
          <DialogDescription>{copy.description(email)}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          <Label htmlFor="request-text">{copy.label}</Label>
          <Textarea id="request-text" rows={6} maxLength={5000} value={text} onChange={(event) => setText(event.target.value)} />
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={sending}>
            Annuler
          </Button>
          <Button onClick={submit} disabled={sending} variant={kind === 'refuse' ? 'destructive' : 'default'}>
            {sending && <IconLoader2 className="animate-spin" />}
            {copy.submit}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

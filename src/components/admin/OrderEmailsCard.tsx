import { useEffect, useState } from 'react';
import { IconLoader2, IconMail, IconPaperclip } from '@tabler/icons-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { orderAdminApi, type EmailLogEntry, type EmailStatus } from '@/lib/orderAdminApi';

const STATUS: Record<EmailStatus, { label: string; variant: 'default' | 'destructive' | 'outline' }> = {
  sent: { label: 'Envoyé', variant: 'default' },
  failed: { label: 'Échec', variant: 'destructive' },
  simulated: { label: 'Simulé (local)', variant: 'outline' },
};

function sentAt(entry: EmailLogEntry): string {
  const date = new Date(entry.created_at.replace(' ', 'T'));
  return Number.isNaN(date.getTime()) ? entry.created_at : date.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
}

// E-mails envoyés au client (journal du backend) : de quoi vérifier qu'il a bien reçu son lien de paiement, sa
// confirmation et sa facture, ou voir pourquoi un envoi a échoué
export function OrderEmailsCard({ email }: { email: string | null | undefined }) {
  const [emails, setEmails] = useState<EmailLogEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!email) return;
    let active = true;
    setEmails(null);
    orderAdminApi
      .emailsTo(email)
      .then((rows) => active && setEmails(rows))
      .catch((err: Error) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, [email]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <IconMail className="h-4 w-4" />
          E-mails au client
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        {!email && <p className="text-muted-foreground">Pas d&apos;adresse e-mail pour ce client.</p>}
        {error && <p className="text-destructive">{error}</p>}
        {email && emails === null && !error && <IconLoader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-label="Chargement" />}
        {emails?.length === 0 && <p className="text-muted-foreground">Aucun e-mail envoyé à {email} pour l&apos;instant.</p>}
        {emails?.map((entry) => (
          <div key={entry.id} className="rounded-md border p-2">
            <div className="flex items-start justify-between gap-2">
              <p className="min-w-0 font-medium">{entry.subject}</p>
              <Badge variant={STATUS[entry.status].variant}>{STATUS[entry.status].label}</Badge>
            </div>
            <p className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
              {sentAt(entry)}
              {entry.attachments > 0 && (
                <span className="inline-flex items-center gap-0.5">
                  <IconPaperclip className="h-3 w-3" /> {entry.attachments} pièce{entry.attachments > 1 ? 's' : ''} jointe{entry.attachments > 1 ? 's' : ''}
                </span>
              )}
            </p>
            {entry.status === 'failed' && entry.error && <p className="mt-1 text-xs text-destructive">{entry.error}</p>}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

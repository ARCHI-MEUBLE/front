import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import {
  IconArrowLeft,
  IconArchive,
  IconExternalLink,
  IconFileText,
  IconLoader2,
  IconHome,
  IconMail,
  IconMapPin,
  IconNote,
  IconPhone,
  IconRefresh,
  IconSend,
  IconTrash,
  IconX,
} from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FurnitureSpecCopy } from '@/components/admin/FurnitureSpecCopy';
import { adminShareViewUrl } from '@/lib/adminConfiguratorUrl';
import { formatPrice } from '@/lib/format';
import { formatDate, quoteAdminApi, type RequestAction, type RequestDetail } from '@/lib/quoteApi';
import { QuoteEditorDialog } from './QuoteEditorDialog';
import { RequestTextDialog, type TextDialogKind } from './RequestTextDialog';
import { RequestTimeline } from './RequestTimeline';
import { QuoteStatePill, RequestStatusPill } from './StatusPill';

const PAYMENT_LABELS: Record<string, string> = {
  pending: 'En attente de paiement',
  partially_paid: 'Acompte payé',
  paid: 'Payée',
  refunded: 'Remboursée',
};

interface RequestDetailPanelProps {
  id: number;
  onChanged: () => void;
  onDeleted: () => void;
  onBack: () => void;
}

export function RequestDetailPanel({ id, onChanged, onDeleted, onBack }: RequestDetailPanelProps) {
  const [detail, setDetail] = useState<RequestDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [textDialog, setTextDialog] = useState<TextDialogKind | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setDetail(await quoteAdminApi.detail(id));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demande introuvable');
    }
  }, [id]);

  useEffect(() => {
    setDetail(null);
    load();
  }, [load]);

  const apply = async (action: RequestAction, text = '') => {
    const result = await quoteAdminApi.action(id, action, text);
    setDetail(result);
    onChanged();
    if (result.email_sent === true) toast.success(`E-mail envoyé à ${result.email_to}`);
    if (result.email_sent === false) toast.error(`L'e-mail à ${result.email_to} n'est pas parti : contactez le client autrement.`);
  };

  const quick = async (action: RequestAction) => {
    setBusy(true);
    try {
      await apply(action);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action impossible');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm('Supprimer définitivement cette demande, ses fichiers et son historique ? (droit à l’effacement du client)')) return;
    try {
      await quoteAdminApi.remove(id);
      toast.success('Demande supprimée');
      onDeleted();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Suppression impossible');
    }
  };

  const resend = async (quoteId: number) => {
    try {
      const result = await quoteAdminApi.resend(quoteId);
      if (result.email_sent) toast.success(`Devis renvoyé à ${result.email_to}`);
      else toast.error("L'e-mail n'est pas parti.");
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Renvoi impossible');
    }
  };

  if (error) return <p className="p-4 text-sm text-destructive">{error}</p>;
  if (!detail) return <IconLoader2 className="m-6 h-5 w-5 animate-spin text-muted-foreground" aria-label="Chargement" />;

  const { request, furniture, quotes, order } = detail;
  const name = `${request.first_name} ${request.last_name}`.trim() || request.email;
  const locked = order !== null;
  const ended = ['refused', 'closed', 'declined'].includes(request.status);
  const installationAddress = request.installation_address?.trim() ?? '';
  const customerAddress = request.customer_address?.trim() ?? '';

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3">
        <Button variant="ghost" size="sm" className="w-fit lg:hidden" onClick={onBack}>
          <IconArrowLeft /> Toutes les demandes
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-xl font-semibold">{name}</h2>
          <RequestStatusPill status={request.status} />
        </div>
        <p className="text-sm text-muted-foreground">
          Reçue le {formatDate(request.created_at, true)} · {request.source === 'configurator' ? 'depuis le configurateur' : 'formulaire de demande de devis'}
        </p>
        <div className="flex flex-wrap gap-2">
          {!locked && (
            <Button onClick={() => setEditorOpen(true)}>
              <IconFileText /> {quotes.length > 0 ? 'Nouvelle version du devis' : 'Préparer le devis'}
            </Button>
          )}
          <Button variant="outline" onClick={() => setTextDialog('message')}>
            <IconSend /> Message au client
          </Button>
          <Button variant="outline" onClick={() => setTextDialog('note')}>
            <IconNote /> Note
          </Button>
          {!locked && !ended && (
            <>
              <Button variant="outline" onClick={() => setTextDialog('refuse')}>
                <IconX /> Refuser
              </Button>
              <Button variant="outline" onClick={() => quick('close')} disabled={busy}>
                <IconArchive /> Classer sans suite
              </Button>
            </>
          )}
          {!locked && ended && (
            <Button variant="outline" onClick={() => quick('reopen')} disabled={busy}>
              <IconRefresh /> Rouvrir
            </Button>
          )}
          {!locked && (
            <Button variant="ghost" className="text-destructive" onClick={remove}>
              <IconTrash /> Supprimer
            </Button>
          )}
        </div>
      </div>

      {order && (
        <Card className="border-primary">
          <CardHeader>
            <CardTitle className="text-base">Commande {order.order_number}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <p>
              {formatPrice(order.total_amount)} · {PAYMENT_LABELS[order.payment_status] ?? order.payment_status}
              {order.payment_strategy === 'deposit' && order.deposit_payment_status === 'paid' && order.balance_payment_status !== 'paid' && ' · solde à demander avant la livraison'}
            </p>
            <Button variant="outline" size="sm" onClick={() => window.dispatchEvent(new CustomEvent('navigate-dashboard', { detail: 'orders' }))}>
              Ouvrir dans Commandes
            </Button>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Client</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <a href={`mailto:${request.email}`} className="flex items-center gap-2 hover:underline">
            <IconMail className="h-4 w-4" /> {request.email}
          </a>
          {request.phone && (
            <a href={`tel:${request.phone}`} className="flex items-center gap-2 hover:underline">
              <IconPhone className="h-4 w-4" /> {request.phone}
            </a>
          )}
          {installationAddress && (
            <p className="flex items-start gap-2">
              <IconMapPin className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                <span className="text-muted-foreground">Lieu de pose : </span>
                {installationAddress}
              </span>
            </p>
          )}
          {customerAddress && (
            <p className="flex items-start gap-2">
              <IconHome className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                <span className="text-muted-foreground">Habite : </span>
                {customerAddress === installationAddress ? 'au même endroit' : customerAddress}
              </span>
            </p>
          )}
          {request.description && <p className="whitespace-pre-wrap rounded-md bg-muted/60 p-3">{request.description}</p>}
          {detail.files.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {detail.files.map((file) => (
                <li key={file.url}>
                  <a href={file.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs hover:bg-muted">
                    <IconExternalLink className="h-3 w-3" /> {file.name}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {furniture && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Meuble demandé</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p>{furniture.designation}</p>
            {request.estimated_price !== null && <p className="text-muted-foreground">Estimation du configurateur à l&apos;envoi : {formatPrice(request.estimated_price)}</p>}
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" asChild>
                <a href={adminShareViewUrl(furniture.path)} target="_blank" rel="noreferrer" title="Vue 3D en lecture seule, avec un bouton Modifier">
                  <IconExternalLink /> Ouvrir le meuble
                </a>
              </Button>
            </div>
            <FurnitureSpecCopy configData={furniture.config_data} name={furniture.name} prompt={furniture.prompt} unitPrice={request.estimated_price} />
          </CardContent>
        </Card>
      )}

      {quotes.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Devis</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {quotes.map((quote) => (
              <div key={quote.id} className="rounded-md border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">
                    {quote.number}
                    {quote.version > 1 && <span className="text-muted-foreground"> · version {quote.version}</span>}
                  </p>
                  <QuoteStatePill state={quote.state} />
                </div>
                <p className="mt-1 text-muted-foreground">
                  {formatPrice(quote.total_ttc)} TTC
                  {Number(quote.deposit_percentage) > 0 && ` · acompte ${Number(quote.deposit_percentage)} %`} · {quote.lead_time} · valable jusqu&apos;au {formatDate(quote.valid_until)}
                </p>
                <p className="text-xs text-muted-foreground">
                  Envoyé le {formatDate(quote.sent_at, true)}
                  {quote.viewed_at && ` · ouvert le ${formatDate(quote.viewed_at, true)}`}
                  {quote.decided_at && ` · ${quote.state === 'accepted' ? `signé par ${quote.decision_name}` : 'refusé'} le ${formatDate(quote.decided_at, true)}`}
                </p>
                {quote.decline_reason && <p className="mt-1 text-xs">Motif : {quote.decline_reason}</p>}
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" asChild>
                    <a href={quoteAdminApi.downloadUrl(quote.id)} target="_blank" rel="noreferrer">
                      PDF
                    </a>
                  </Button>
                  <Button variant="outline" size="sm" asChild>
                    <a href={quote.public_path} target="_blank" rel="noreferrer">
                      Page du client
                    </a>
                  </Button>
                  {quote.state === 'sent' && (
                    <Button variant="outline" size="sm" onClick={() => resend(quote.id)}>
                      Renvoyer l&apos;e-mail
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Historique</CardTitle>
        </CardHeader>
        <CardContent>
          <RequestTimeline createdAt={request.created_at} events={detail.events} />
        </CardContent>
      </Card>

      <QuoteEditorDialog open={editorOpen} detail={detail} onOpenChange={setEditorOpen} onIssued={() => { load(); onChanged(); }} />
      <RequestTextDialog
        kind={textDialog}
        email={request.email}
        onClose={() => setTextDialog(null)}
        onSubmit={(kind, text) => apply(kind, text)}
      />
    </div>
  );
}

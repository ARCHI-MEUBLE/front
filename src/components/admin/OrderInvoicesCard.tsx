import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { IconFileTypePdf, IconLoader2, IconReceipt } from '@tabler/icons-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { invoiceAmount, invoiceDate } from '@/components/admin/DashboardInvoices';
import { INVOICE_KIND_LABELS, invoiceAdminApi, type InvoiceRow } from '@/lib/invoiceAdminApi';

interface OrderInvoicesCardProps {
  orderId: string | number;
  // Un paiement au moins a été reçu (complet, acompte ou solde) : une facture doit exister
  hasPayment: boolean;
}

// Factures et avoirs d'une commande. Ils sont émis à chaque paiement ; le bouton rattrape une commande payée sans facture
// (payée avant la facturation, ou émission en échec).
export function OrderInvoicesCard({ orderId, hasPayment }: OrderInvoicesCardProps) {
  const [invoices, setInvoices] = useState<InvoiceRow[] | null>(null);
  const [issuing, setIssuing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setInvoices(null);
    invoiceAdminApi
      .forOrder(orderId)
      .then((rows) => active && setInvoices(rows))
      .catch((err: Error) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, [orderId]);

  const issue = async () => {
    setIssuing(true);
    try {
      const rows = await invoiceAdminApi.issueMissing(orderId);
      setInvoices(rows);
      toast.success(rows.length > 0 ? 'Factures à jour' : 'Aucun paiement reçu : pas de facture à émettre');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Émission impossible');
    } finally {
      setIssuing(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <IconReceipt className="h-4 w-4" />
          Factures
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {error && <p className="text-sm text-destructive">{error}</p>}
        {invoices === null && !error && <IconLoader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-label="Chargement" />}
        {invoices?.map((invoice) => (
          <div key={invoice.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm">
            <div className="min-w-0">
              <p className="font-mono text-xs">{invoice.number}</p>
              <p className="text-xs text-muted-foreground">
                <Badge variant={invoice.kind === 'credit_note' ? 'destructive' : 'outline'} className="mr-2">
                  {INVOICE_KIND_LABELS[invoice.kind]}
                </Badge>
                {invoiceDate(invoice)} · {invoiceAmount(invoice, 'total_ttc')} TTC
              </p>
            </div>
            <Button asChild variant="outline" size="sm">
              <a href={invoiceAdminApi.downloadUrl(invoice.id)} target="_blank" rel="noreferrer">
                <IconFileTypePdf className="mr-1 h-4 w-4" /> PDF
              </a>
            </Button>
          </div>
        ))}
        {invoices?.length === 0 && (
          <p className="text-sm text-muted-foreground">
            {hasPayment
              ? 'Un paiement a été reçu mais aucune facture n’a été émise.'
              : 'Aucune facture : elle sera émise automatiquement au paiement.'}
          </p>
        )}
        {hasPayment && invoices !== null && (
          <Button variant={invoices.length === 0 ? 'default' : 'ghost'} size="sm" onClick={issue} disabled={issuing} className="w-full">
            {issuing && <IconLoader2 className="mr-2 h-4 w-4 animate-spin" />}
            {invoices.length === 0 ? 'Émettre la facture' : 'Vérifier les factures manquantes'}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

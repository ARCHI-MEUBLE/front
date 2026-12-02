import { useCallback, useEffect, useState } from 'react';
import { IconAlertTriangle, IconFileInvoice, IconFileTypePdf, IconLicense, IconLoader2 } from '@tabler/icons-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs } from '@/components/ui/tabs';
import { AdminTabsList, AdminTabsTrigger } from '@/components/admin/AdminTabs';
import { InvoiceSettingsForm } from '@/components/admin/InvoiceSettingsForm';
import { INVOICE_KIND_LABELS, invoiceAdminApi, type InvoiceRow } from '@/lib/invoiceAdminApi';

const PAGE_SIZE = 100;
const euros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });

export function invoiceAmount(row: InvoiceRow, key: 'total_ht' | 'total_vat' | 'total_ttc'): string {
  const value = Number(row[key]);
  // Un avoir diminue le chiffre d'affaires : montré en négatif dans les listes
  return euros.format(row.kind === 'credit_note' ? -value : value);
}

export function invoiceDate(row: InvoiceRow): string {
  const date = new Date(row.issued_at.replace(' ', 'T'));
  return Number.isNaN(date.getTime()) ? row.issued_at : date.toLocaleDateString('fr-FR');
}

// Registre des factures émises (conservées 10 ans, jamais modifiées) et réglages des mentions légales
export function DashboardInvoices() {
  const [tab, setTab] = useState<'register' | 'settings'>('register');
  const [year, setYear] = useState<number | null>(new Date().getFullYear());
  const [rows, setRows] = useState<InvoiceRow[]>([]);
  const [total, setTotal] = useState(0);
  const [missing, setMissing] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (offset: number) => {
    setLoading(true);
    setError(null);
    try {
      const data = await invoiceAdminApi.list(year, PAGE_SIZE, offset);
      setRows((previous) => (offset === 0 ? data.invoices : [...previous, ...data.invoices]));
      setTotal(data.total);
      setMissing(data.missing_settings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chargement impossible');
    } finally {
      setLoading(false);
    }
  }, [year]);

  useEffect(() => {
    load(0);
  }, [load]);

  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: thisYear - 2023 }, (_, index) => thisYear - index);

  return (
    <div className="space-y-4">
      <Tabs value={tab} onValueChange={(value) => setTab(value as typeof tab)}>
        <AdminTabsList className="grid grid-cols-1 sm:grid-cols-2">
          <AdminTabsTrigger value="register" size="section" icon={<IconFileInvoice />} hint="Factures émises, conservées 10 ans">
            Registre des factures
          </AdminTabsTrigger>
          <AdminTabsTrigger
            value="settings"
            size="section"
            icon={<IconLicense />}
            hint={missing.length > 0 ? 'Mentions à compléter' : 'SIREN, statut juridique et TVA'}
          >
            <span className="inline-flex items-center gap-1.5">
              Mentions légales
              {missing.length > 0 && <IconAlertTriangle className="size-4 text-amber-500" aria-label="Mentions manquantes" />}
            </span>
          </AdminTabsTrigger>
        </AdminTabsList>
      </Tabs>

      {tab === 'settings' ? (
        <InvoiceSettingsForm onSaved={setMissing} />
      ) : (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="text-base">Factures et avoirs émis</CardTitle>
              <CardDescription>
                Une facture par paiement (complet, acompte, solde) et un avoir par remboursement, émis automatiquement. À conserver 10 ans.
              </CardDescription>
            </div>
            <select
              aria-label="Année"
              className="h-9 rounded-md border border-input bg-transparent px-3 text-sm"
              value={year ?? ''}
              onChange={(e) => setYear(e.target.value === '' ? null : Number(e.target.value))}
            >
              {years.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
              <option value="">Toutes les années</option>
            </select>
          </CardHeader>
          <CardContent className="space-y-3">
            {missing.length > 0 && (
              <button
                type="button"
                onClick={() => setTab('settings')}
                className="flex w-full items-center gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-left text-sm text-amber-900"
              >
                <IconAlertTriangle className="h-4 w-4 flex-shrink-0" />
                {missing.length} mention{missing.length > 1 ? 's' : ''} obligatoire{missing.length > 1 ? 's' : ''} manquante{missing.length > 1 ? 's' : ''} : les
                prochaines factures ne seront pas conformes. Compléter les mentions légales
              </button>
            )}
            {error && <p className="text-sm text-destructive">{error}</p>}
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>N°</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Commande</TableHead>
                    <TableHead>Client</TableHead>
                    <TableHead className="text-right">HT</TableHead>
                    <TableHead className="text-right">TVA</TableHead>
                    <TableHead className="text-right">TTC</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-mono text-xs">{row.number}</TableCell>
                      <TableCell>
                        <Badge variant={row.kind === 'credit_note' ? 'destructive' : 'outline'}>{INVOICE_KIND_LABELS[row.kind]}</Badge>
                      </TableCell>
                      <TableCell>{invoiceDate(row)}</TableCell>
                      <TableCell>#{row.order_id}</TableCell>
                      <TableCell>{row.customer_name}</TableCell>
                      <TableCell className="text-right">{invoiceAmount(row, 'total_ht')}</TableCell>
                      <TableCell className="text-right">{invoiceAmount(row, 'total_vat')}</TableCell>
                      <TableCell className="text-right font-medium">{invoiceAmount(row, 'total_ttc')}</TableCell>
                      <TableCell className="text-right">
                        <Button asChild variant="ghost" size="sm">
                          <a href={invoiceAdminApi.downloadUrl(row.id)} target="_blank" rel="noreferrer">
                            <IconFileTypePdf className="mr-1 h-4 w-4" /> PDF
                          </a>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                  {!loading && rows.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={9} className="py-8 text-center text-sm text-muted-foreground">
                        Aucune facture {year !== null ? `en ${year}` : 'émise'}.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                {rows.length} sur {total} document{total > 1 ? 's' : ''}
              </span>
              {loading ? (
                <IconLoader2 className="h-4 w-4 animate-spin" aria-label="Chargement" />
              ) : (
                rows.length < total && (
                  <Button variant="outline" size="sm" onClick={() => load(rows.length)}>
                    Afficher plus
                  </Button>
                )
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

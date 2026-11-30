import { useEffect, useState } from 'react';
import { IconLoader2, IconPaperclip } from '@tabler/icons-react';
import { formatPrice } from '@/lib/format';
import { formatDate, quoteAdminApi, REQUEST_STATUS, type RequestRow, type RequestStatus } from '@/lib/quoteApi';
import { RequestDetailPanel } from './RequestDetailPanel';
import { RequestStatusPill } from './StatusPill';

// Ordre des filtres : ce qui attend une action du chef d'abord
const FILTERS: RequestStatus[] = ['new', 'changes_requested', 'quoted', 'accepted', 'declined', 'refused', 'closed'];

// Demandes de devis : liste filtrable à gauche, fiche de la demande à droite (une seule colonne sur mobile)
export function RequestsBoard({ initialRequestId = null }: { initialRequestId?: number | null }) {
  const [filter, setFilter] = useState<RequestStatus | null>(null);
  const [rows, setRows] = useState<RequestRow[] | null>(null);
  const [counts, setCounts] = useState<Partial<Record<RequestStatus, number>>>({});
  const [selectedId, setSelectedId] = useState<number | null>(initialRequestId);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (initialRequestId !== null) setSelectedId(initialRequestId);
  }, [initialRequestId]);

  useEffect(() => {
    let active = true;
    quoteAdminApi
      .list(filter)
      .then((data) => {
        if (!active) return;
        setRows(data.requests);
        setCounts(data.counts);
        setError(null);
      })
      .catch((err: Error) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, [filter, reloadKey]);

  const total = Object.values(counts).reduce((sum, count) => sum + (count ?? 0), 0);
  const reload = () => setReloadKey((key) => key + 1);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(300px,380px)_minmax(0,1fr)]">
      <div className={`flex flex-col gap-3 ${selectedId !== null ? 'hidden lg:flex' : ''}`}>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrer les demandes">
          <FilterChip active={filter === null} onClick={() => setFilter(null)} label="Toutes" count={total} />
          {FILTERS.filter((status) => (counts[status] ?? 0) > 0 || filter === status).map((status) => (
            <FilterChip key={status} active={filter === status} onClick={() => setFilter(status)} label={REQUEST_STATUS[status].label} count={counts[status] ?? 0} />
          ))}
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        {rows === null && !error && <IconLoader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="Chargement" />}
        {rows?.length === 0 && <p className="text-sm text-muted-foreground">Aucune demande pour l&apos;instant.</p>}
        <ul className="flex flex-col gap-2">
          {rows?.map((row) => (
            <li key={row.id}>
              <button
                type="button"
                onClick={() => setSelectedId(row.id)}
                aria-current={row.id === selectedId}
                className={`w-full rounded-lg border p-3 text-left transition-colors hover:bg-muted/60 ${row.id === selectedId ? 'border-primary bg-muted/60' : 'bg-card'}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 truncate font-medium">{`${row.first_name} ${row.last_name}`.trim() || row.email}</p>
                  <RequestStatusPill status={row.status} />
                </div>
                <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                  {formatDate(row.created_at)} · {row.source === 'configurator' ? 'Configurateur' : 'Formulaire'}
                  {row.file_count > 0 && (
                    <span className="inline-flex items-center gap-0.5">
                      · <IconPaperclip className="h-3 w-3" /> {row.file_count}
                    </span>
                  )}
                </p>
                <p className="mt-1 text-xs">
                  {row.quote_number
                    ? `${row.quote_number} · ${formatPrice(row.quote_total)}`
                    : row.estimated_price !== null
                      ? `Estimation ${formatPrice(row.estimated_price)}`
                      : 'Sans estimation'}
                  {row.order_number && ` · ${row.order_number}`}
                </p>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className={selectedId === null ? 'hidden lg:block' : ''}>
        {selectedId !== null ? (
          <RequestDetailPanel
            key={selectedId}
            id={selectedId}
            onChanged={reload}
            onDeleted={() => {
              setSelectedId(null);
              reload();
            }}
            onBack={() => setSelectedId(null)}
          />
        ) : (
          <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">Choisissez une demande pour la traiter.</p>
        )}
      </div>
    </div>
  );
}

function FilterChip({ active, onClick, label, count }: { active: boolean; onClick: () => void; label: string; count: number }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-full border px-3 py-1 text-xs transition-colors ${active ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
    >
      {label} <span className="opacity-70">{count}</span>
    </button>
  );
}

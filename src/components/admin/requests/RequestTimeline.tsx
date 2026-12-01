import { EVENT_LABELS, formatDate, type RequestEvent } from '@/lib/quoteApi';

// Historique d'une demande, du plus ancien au plus récent : ce que le client a fait (ouverture, acceptation, refus,
// modification demandée) et ce que l'admin a fait (devis, messages, notes)
export function RequestTimeline({ createdAt, events }: { createdAt: string; events: RequestEvent[] }) {
  return (
    <ol className="relative space-y-3 border-l border-border pl-4 text-sm">
      <li>
        <span className="absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full bg-muted-foreground" aria-hidden />
        <p className="font-medium">Demande reçue</p>
        <p className="text-xs text-muted-foreground">{formatDate(createdAt, true)}</p>
      </li>
      {events.map((event) => (
        <li key={event.id}>
          <span className="absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full bg-primary" aria-hidden />
          <p className="font-medium">
            {EVENT_LABELS[event.kind] ?? event.kind}
            {event.quote_number && <span className="font-normal text-muted-foreground"> · {event.quote_number}</span>}
          </p>
          <p className="text-xs text-muted-foreground">
            {formatDate(event.created_at, true)}
            {event.actor && ` · ${event.actor}`}
          </p>
          {event.body && event.kind !== 'quote_sent' && (
            <p className="mt-1 whitespace-pre-wrap rounded-md bg-muted/60 px-2 py-1.5 text-[13px]">{event.body}</p>
          )}
        </li>
      ))}
    </ol>
  );
}

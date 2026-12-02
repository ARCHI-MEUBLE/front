import { QUOTE_STATE, REQUEST_STATUS, TONE_CLASSES, type QuoteState, type RequestStatus } from '@/lib/quoteApi';

// Pastille de statut d'une demande ou d'un devis : bordeaux = à traiter, bleu clair = en attente du client,
// navy = accepté, gris = terminé sans suite
export function RequestStatusPill({ status }: { status: RequestStatus }) {
  const { label, tone } = REQUEST_STATUS[status] ?? REQUEST_STATUS.new;
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${TONE_CLASSES[tone]}`}>{label}</span>;
}

export function QuoteStatePill({ state }: { state: QuoteState }) {
  const { label, tone } = QUOTE_STATE[state] ?? QUOTE_STATE.sent;
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${TONE_CLASSES[tone]}`}>{label}</span>;
}

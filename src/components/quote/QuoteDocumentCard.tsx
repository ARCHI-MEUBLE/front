import Link from 'next/link';
import { Download, Box } from 'lucide-react';
import { HOME_MONO_SM, HOME_PILL_OUTLINE } from '@/components/home/homeLayout';
import { formatPrice } from '@/lib/format';
import { quotePublicApi, type PublicQuote } from '@/lib/quoteApi';

// Le devis tel que sur le PDF : lignes, totaux, échéancier, délai, conditions et mentions légales
export function QuoteDocumentCard({ token, data }: { token: string; data: PublicQuote }) {
  const { quote, seller } = data;
  const withVat = quote.vat_rate > 0;

  return (
    <div className="flex flex-col gap-5 rounded-2xl border border-black/10 bg-white p-[clamp(20px,3vw,32px)]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className={HOME_MONO_SM}>
            Devis n° {quote.number}
            {quote.version > 1 && ` · version ${quote.version}`}
          </p>
          <p className="mt-1 text-sm text-black/65">
            Émis le {quote.issued_on} par {seller.name} · valable jusqu&apos;au {quote.valid_until}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {quote.furniture_path && (
            <Link href={quote.furniture_path} className={`${HOME_PILL_OUTLINE} gap-2 !px-4 !py-2 text-[14px]`}>
              <Box className="h-4 w-4" /> Voir le meuble
            </Link>
          )}
          <a href={quotePublicApi.pdfUrl(token)} target="_blank" rel="noreferrer" className={`${HOME_PILL_OUTLINE} gap-2 !px-4 !py-2 text-[14px]`}>
            <Download className="h-4 w-4" /> PDF
          </a>
        </div>
      </div>

      <table className="w-full text-[15px]">
        <tbody>
          {quote.lines.map((line, index) => (
            <tr key={index} className="border-b border-black/10 align-top">
              <td className="py-3 pr-4">{line.designation}</td>
              <td className="whitespace-nowrap py-3 text-right font-medium">{formatPrice(line.total_ttc)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          {withVat && (
            <>
              <tr className="text-sm text-black/65">
                <td className="pt-3">Total HT</td>
                <td className="pt-3 text-right">{formatPrice(quote.totals.ht)}</td>
              </tr>
              <tr className="text-sm text-black/65">
                <td>TVA {String(quote.vat_rate).replace('.', ',')} %</td>
                <td className="text-right">{formatPrice(quote.totals.vat)}</td>
              </tr>
            </>
          )}
          <tr className="text-[17px] font-semibold">
            <td className="pt-2">Total{withVat ? ' TTC' : ''}</td>
            <td className="pt-2 text-right">{formatPrice(quote.totals.ttc)}</td>
          </tr>
        </tfoot>
      </table>

      <div className="rounded-xl bg-am-paper p-4 text-[15px]">
        {quote.schedule.map((step) => (
          <div key={step.type} className="flex justify-between gap-4 py-0.5">
            <span>{step.label}</span>
            <span className="whitespace-nowrap font-medium">{formatPrice(step.amount)}</span>
          </div>
        ))}
        <p className="mt-2 text-sm text-black/65">Délai de fabrication et de livraison : {quote.lead_time}</p>
      </div>

      <details className="text-sm text-black/70">
        <summary className="cursor-pointer font-medium text-black">Conditions du devis</summary>
        <ul className="mt-3 list-disc space-y-1.5 pl-5">
          {quote.conditions.map((condition) => (
            <li key={condition}>{condition}</li>
          ))}
        </ul>
        {quote.mentions.length > 0 && (
          <div className="mt-3 space-y-1 text-xs text-black/60">
            {quote.mentions.map((mention) => (
              <p key={mention}>{mention}</p>
            ))}
          </div>
        )}
      </details>
    </div>
  );
}

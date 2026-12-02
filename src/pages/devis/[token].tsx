import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { Seo } from '@/components/Seo';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { HOME_MONO_SM, HOME_PILL_DARK, HOME_SECTION_NO_TOP } from '@/components/home/homeLayout';
import { QuoteAcceptForm } from '@/components/quote/QuoteAcceptForm';
import { QuoteDocumentCard } from '@/components/quote/QuoteDocumentCard';
import { QuoteReplyForms } from '@/components/quote/QuoteReplyForms';
import { QuoteTracking } from '@/components/quote/QuoteTracking';
import { formatDate, quotePublicApi, type PublicQuote } from '@/lib/quoteApi';

// Page du devis, ouverte depuis le lien de l'e-mail, sans compte : le jeton du lien est la seule clé. En attente de
// réponse, le client accepte (puis paie), demande une modification ou refuse ; une fois accepté, la page suit la commande.
export default function QuotePage() {
  const router = useRouter();
  const token = typeof router.query.token === 'string' ? router.query.token : '';
  const [data, setData] = useState<PublicQuote | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      setData(await quotePublicApi.view(token));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Devis introuvable');
    }
  }, [token]);

  useEffect(() => {
    if (router.isReady) load();
  }, [router.isReady, load]);

  return (
    <div className="flex min-h-screen flex-col bg-am-paper text-black">
      <Seo title="Votre devis — ArchiMeuble" description="Votre devis de meuble sur mesure ArchiMeuble : acceptez-le et réglez en ligne." noindex />
      <Header />
      <main className={`${HOME_SECTION_NO_TOP} flex-1 py-6 sm:py-10`}>
        <div className="mx-auto flex w-full max-w-[860px] flex-col gap-5">
          {error && (
            <div className="rounded-2xl bg-white p-6">
              <h1 className="m-0 text-[24px] font-medium">Devis introuvable</h1>
              <p className="mt-2 text-black/70">{error}</p>
            </div>
          )}
          {!data && !error && <p className="text-black/65">Chargement du devis…</p>}
          {data && <QuoteContent token={token} data={data} reload={load} />}
        </div>
      </main>
      <Footer />
    </div>
  );
}

function QuoteContent({ token, data, reload }: { token: string; data: PublicQuote; reload: () => void }) {
  const { quote, seller } = data;
  const title = quote.state === 'accepted' ? `Votre ${quote.furniture_name}` : `Votre devis : ${quote.furniture_name}`;

  return (
    <>
      <div className="flex flex-col gap-2">
        <p className={HOME_MONO_SM}>{data.customer.first_name ? `Bonjour ${data.customer.first_name}` : 'Bonjour'}</p>
        <h1 className="m-0 text-heading">{title}</h1>
      </div>

      <StateNotice data={data} />

      {quote.message && quote.state !== 'accepted' && (
        <blockquote className="m-0 whitespace-pre-wrap rounded-2xl border-l-4 border-am-navy bg-white p-5 text-[15px]">{quote.message}</blockquote>
      )}

      {quote.state === 'accepted' && <QuoteTracking token={token} data={data} />}
      <QuoteDocumentCard token={token} data={data} />

      {quote.state === 'sent' && (
        <>
          <QuoteAcceptForm token={token} data={data} onAccepted={reload} />
          <div className="flex flex-col gap-2">
            <p className="m-0 text-sm text-black/65">Ce devis ne vous convient pas tout à fait ?</p>
            <QuoteReplyForms token={token} modes={['change', 'decline']} onDone={reload} />
          </div>
        </>
      )}
      {quote.state === 'expired' && <QuoteReplyForms token={token} modes={['change']} onDone={reload} />}

      <p className="m-0 text-sm text-black/65">
        Une question ? {seller.name} · <a href={`tel:${seller.phone.replace(/\s/g, '')}`} className="underline">{seller.phone}</a> ·{' '}
        <a href={`mailto:${seller.email}`} className="underline">
          {seller.email}
        </a>
      </p>
    </>
  );
}

function StateNotice({ data }: { data: PublicQuote }) {
  const { quote } = data;
  const box = 'm-0 rounded-2xl p-5 text-[15px]';
  switch (quote.state) {
    case 'sent':
      return <p className={`${box} bg-am-mist`}>Ce devis est valable jusqu&apos;au {quote.valid_until}. Vous pouvez l&apos;accepter et le régler en ligne en bas de page.</p>;
    case 'expired':
      return <p className={`${box} bg-white`}>Ce devis a expiré le {quote.valid_until}. Demandez-nous une nouvelle proposition : nous vous la renvoyons par e-mail.</p>;
    case 'superseded':
      return (
        <div className={`${box} flex flex-col gap-3 bg-white`}>
          <p className="m-0">Ce devis a été remplacé par une version plus récente.</p>
          {data.latest_token && (
            <Link href={`/devis/${data.latest_token}`} className={`${HOME_PILL_DARK} w-fit`}>
              Voir le dernier devis
            </Link>
          )}
        </div>
      );
    case 'declined':
      return <p className={`${box} bg-white`}>Vous avez refusé ce devis{quote.decided_at ? ` le ${formatDate(quote.decided_at)}` : ''}. Pour un autre projet, écrivez-nous.</p>;
    case 'withdrawn':
      return <p className={`${box} bg-white`}>Ce devis n&apos;est plus valable. Contactez-nous pour en parler.</p>;
    default:
      return <p className={`${box} bg-am-mist`}>Merci {quote.decision_name ?? ''} : vous avez accepté ce devis le {formatDate(quote.decided_at, true)}.</p>;
  }
}

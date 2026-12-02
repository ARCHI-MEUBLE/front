import type { GetServerSideProps } from 'next';
import Head from 'next/head';
import Link from 'next/link';
import { IconAlertTriangle, IconArrowBackUp, IconLock } from '@tabler/icons-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { startPaymentLinkCheckout } from '@/lib/paymentLinkCheckout';
import { PAYMENT_UNAVAILABLE_MESSAGE } from '@/lib/stripeCheckout';

// Lien de paiement envoyé par l'atelier : le serveur crée la session Stripe Checkout et renvoie le client vers
// checkout.stripe.com, où il saisit sa carte. Cette page ne s'affiche que si le paiement ne peut pas commencer
// (lien expiré, Stripe indisponible) ou si le client revient de Stripe sans avoir payé.

type PageState = 'cancelled' | 'invalid' | 'unavailable';

interface PaymentLinkPageProps {
  token: string;
  state: PageState;
  message: string | null;
}

export const getServerSideProps: GetServerSideProps<PaymentLinkPageProps> = async ({ params, query, req, res }) => {
  // Chaque visite crée une nouvelle session Stripe : rien ne doit être mis en cache
  res.setHeader('Cache-Control', 'private, no-store');
  const token = typeof params?.token === 'string' ? params.token : '';
  // Retour de Stripe par « ← Retour » : on ne relance pas le paiement d'office
  if (query.annule !== undefined) return { props: { token, state: 'cancelled', message: null } };
  const checkout = await startPaymentLinkCheckout(token, req);
  if (checkout.status === 'redirect') return { redirect: { destination: checkout.url, permanent: false } };
  return { props: { token, state: checkout.status, message: checkout.status === 'invalid' ? checkout.message : null } };
};

const CONTENT: Record<PageState, { title: string; description: string }> = {
  cancelled: {
    title: 'Paiement annulé',
    description: "Vous n'avez pas été débité. Ce lien reste valable : vous pouvez reprendre le paiement quand vous le souhaitez.",
  },
  invalid: {
    title: 'Lien de paiement indisponible',
    description: 'Ce lien ne permet plus de payer. Demandez un nouveau lien à notre équipe si besoin.',
  },
  unavailable: {
    title: 'Paiement momentanément indisponible',
    description: PAYMENT_UNAVAILABLE_MESSAGE,
  },
};

export default function PaymentLinkPage({ token, state, message }: PaymentLinkPageProps) {
  const content = CONTENT[state];
  // Lien complet (pas de navigation dans la page) : le serveur relance la redirection vers Stripe
  const paymentHref = `/paiement/${encodeURIComponent(token)}`;

  return (
    <>
      <Head>
        <title>{`${content.title} - ArchiMeuble`}</title>
        <meta name="robots" content="noindex" />
      </Head>

      <div className="flex min-h-screen flex-col bg-am-paper">
        <Header />
        <main className="mx-auto flex w-full max-w-xl flex-1 items-center px-4 py-12">
          <Card className="w-full">
            <CardHeader className="space-y-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-am-mist/60">
                {state === 'cancelled' ? (
                  <IconArrowBackUp className="h-6 w-6 text-am-navy" />
                ) : (
                  <IconAlertTriangle className="h-6 w-6 text-am-navy" />
                )}
              </div>
              <div className="space-y-2">
                <CardTitle className="text-2xl">{content.title}</CardTitle>
                <CardDescription className="text-base">{message ?? content.description}</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {state !== 'invalid' && (
                <Button asChild className="h-12 w-full text-base" size="lg">
                  <a href={paymentHref}>
                    <IconLock className="mr-2 h-5 w-5" />
                    {state === 'cancelled' ? 'Reprendre le paiement' : 'Réessayer'}
                  </a>
                </Button>
              )}
              <Button asChild variant="outline" className="h-12 w-full text-base" size="lg">
                <Link href="/">Retour à l&apos;accueil</Link>
              </Button>
              <p className="text-center text-sm text-muted-foreground">
                Une question ?{' '}
                <a href="mailto:contact@archimeuble.com" className="font-semibold text-primary hover:underline">
                  contact@archimeuble.com
                </a>
              </p>
            </CardContent>
          </Card>
        </main>
        <Footer />
      </div>
    </>
  );
}

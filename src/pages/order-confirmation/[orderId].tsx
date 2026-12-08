import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import Head from "next/head";
import dynamic from "next/dynamic";
import { CheckCircle, Clock, Home, Layers, Lock, ShoppingBag, Box, XCircle } from "lucide-react";
import { Header } from "@/components/Header";
import { Breadcrumb } from "@/components/Breadcrumb";
import { OrderProgressSteps } from "@/components/orders/OrderProgressSteps";
import { DUE_PAYMENT_LABELS, duePayment, orderSteps } from "@/lib/orderProgress";
import { useCustomer } from "@/context/CustomerContext";
import { displayColorName, displayMaterialName } from "@/lib/displayNames";
import { facadeColorLabel } from "@/components/facades/facadeColors";
import { formatPrice } from "@/lib/format";
import { handleModelsApi } from "@/lib/handleModelsApi";
import { parseHandleDefaults, type HandleModel } from "@/lib/configurator/handles";
import { parseWorktopJoint } from "@/lib/configurator/worktop";
import { plinthHeightMm } from "@/lib/configurator/plinth";

// Import dynamique du viewer 3D pour éviter les erreurs SSR
const ThreeViewer = dynamic(() => import("@/components/configurator/ThreeViewer"), {
  ssr: false,
  loading: () => (
    <div className="h-full w-full flex items-center justify-center bg-am-mist/25">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-black/30 border-t-transparent" />
    </div>
  ),
});

interface OrderItem {
  id: number;
  configuration_id: number;
  quantity: number;
  unit_price: number;
  total_price: number;
  name?: string;
  config_data?: any;
}

interface OrderSample {
  id: number;
  sample_name: string;
  sample_type_name?: string;
  material: string;
  hex: string | null;
  image_url: string | null;
  quantity: number;
  price: number;
}

interface OrderCatalogueItem {
  id: number;
  catalogue_item_id: number;
  name?: string;
  item_name?: string;
  variation_name?: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  image_url?: string;
}

interface OrderFacadeItem {
  id: number;
  config_data: string;
  config?: {
    width: number;
    height: number;
    depth: number;
    material?: {
      id: number;
      name: string;
      color_hex: string;
      texture_url?: string;
    };
    hinges?: {
      type: string;
      count: number;
      direction: string;
    };
  };
  quantity: number;
  unit_price: number;
  total_price: number;
}

interface Order {
  id: number;
  order_number: string;
  total: number;
  status: string;
  shipping_address: string;
  billing_address?: string;
  payment_method: string;
  payment_status: string;
  payment_strategy?: string;
  deposit_amount?: number | string;
  remaining_amount?: number | string;
  deposit_payment_status?: string;
  balance_payment_status?: string;
  created_at: string;
  items?: OrderItem[];
  samples?: OrderSample[];
  catalogue_items?: OrderCatalogueItem[];
  facade_items?: OrderFacadeItem[];
  customer_name?: string;
  customer_email?: string;
}

export default function OrderConfirmationPage() {
  const router = useRouter();
  const { orderId } = router.query;
  const { customer, isLoading: authLoading, requireIdentity } = useCustomer();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading) return;
    // La commande n'est visible qu'après confirmation de l'email qui l'a passée (lien ouvert depuis un autre appareil)
    if (!customer) {
      void requireIdentity().then((confirmed) => {
        if (!confirmed) router.push("/");
      });
      return;
    }

    if (!orderId) return;

    const loadOrder = async () => {
      try {
        setLoading(true);
        const response = await fetch(
          `/backend/api/orders/list.php?id=${orderId}`,
          { credentials: "include" }
        );

        if (!response.ok) {
          throw new Error("Impossible de charger la commande");
        }

        const data = await response.json();
        setOrder(data.order);

        // Envoyer l'email de confirmation
        try {
          await fetch('/backend/api/orders/send-confirmation.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ order_id: orderId })
          });
        } catch (emailErr) {
          console.error('Erreur envoi email:', emailErr);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Erreur inconnue");
      } finally {
        setLoading(false);
      }
    };

    loadOrder();
  }, [customer, authLoading, orderId, router, requireIdentity]);

  // Modèles de poignées, pour que l'aperçu 3D des meubles commandés montre les poignées choisies (sans eux : barres
  // par défaut, la page reste utilisable)
  const [handleModels, setHandleModels] = useState<HandleModel[]>([]);
  const orderHasConfigurations = !!order?.items?.length;
  useEffect(() => {
    if (!orderHasConfigurations) return;
    let cancelled = false;
    handleModelsApi
      .listPublic()
      .then((models) => {
        if (!cancelled) setHandleModels(models);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [orderHasConfigurations]);

  if (loading) {
    return (
      <>
        <Head>
          <title>Confirmation de commande - ArchiMeuble</title>
          <meta name="robots" content="noindex" />
        </Head>
        <Header />
        <div className="flex min-h-screen items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-am-navy mx-auto"></div>
            <p className="mt-4 text-black/70">Chargement...</p>
          </div>
        </div>
      </>
    );
  }

  if (error || !order) {
    return (
      <>
        <Head>
          <title>Erreur - ArchiMeuble</title>
          <meta name="robots" content="noindex" />
        </Head>
        <Header />
        <div className="min-h-screen bg-am-paper px-4 py-12">
          <div className="mx-auto max-w-2xl">
            <div className="border border-red-300 bg-red-50 p-4 text-center">
              <p className="text-red-700">{error || "Commande introuvable"}</p>
              <Link
                href="/"
                className="mt-4 inline-block text-sm text-red-800 underline"
              >
                Retour à l&apos;accueil
              </Link>
            </div>
          </div>
        </div>
      </>
    );
  }

  // Déterminer le type de commande
  const hasConfigurations = order.items && order.items.length > 0;
  const hasCatalogueItems = order.catalogue_items && order.catalogue_items.length > 0;
  const hasFacades = order.facade_items && order.facade_items.length > 0;
  const hasSamples = order.samples && order.samples.length > 0;
  const isSamplesOnly = hasSamples && !hasConfigurations && !hasCatalogueItems && !hasFacades;
  const samplesTotal = order.samples?.reduce((sum, s) => sum + (s.price || 0) * s.quantity, 0) || 0;
  const areSamplesFree = samplesTotal === 0;

  // État réel de la commande : la page servait de « Commande confirmée ! » à toutes, payées ou non
  const isPaid = order.payment_status === 'paid';
  const isCancelled = order.status === 'cancelled';
  // Meuble sur mesure du panier : l'atelier valide la commande (statut « confirmed ») avant le paiement
  const awaitingValidation = !!hasConfigurations && order.status === 'pending' && !isPaid;
  const due = isCancelled || awaitingValidation ? null : duePayment(order);
  const depositPaid = order.payment_strategy === 'deposit' && order.deposit_payment_status === 'paid';
  const madeOrPrepared = hasConfigurations || hasFacades ? 'Fabrication' : 'Préparation';

  const header = (() => {
    if (isCancelled) {
      return { tone: 'cancelled', title: 'Commande annulée', message: 'Cette commande a été annulée. Pour toute question, écrivez-nous à contact@archimeuble.com.' };
    }
    if (awaitingValidation) {
      return {
        tone: 'waiting',
        title: 'Commande reçue',
        message: "Notre équipe vérifie votre meuble sur mesure. Vous recevrez un e-mail dès que la commande sera validée, avec le lien pour la payer.",
      };
    }
    if (due && !depositPaid) {
      return { tone: 'waiting', title: 'Commande enregistrée', message: 'Il ne reste plus qu’à la régler pour la lancer.' };
    }
    if (order.status === 'delivered') {
      return { tone: 'success', title: 'Commande livrée', message: 'Merci pour votre confiance. Nous espérons que votre commande vous plaît !' };
    }
    if (order.status === 'shipped') {
      return { tone: 'success', title: 'Commande expédiée', message: 'Votre commande est en route.' };
    }
    if (order.status === 'in_production') {
      return { tone: 'success', title: `${madeOrPrepared} en cours`, message: 'Votre commande est entre les mains de notre atelier.' };
    }
    if (due) {
      return { tone: 'success', title: 'Acompte reçu', message: `Le solde de ${formatPrice(due.amount)} reste à régler.` };
    }
    return {
      tone: 'success',
      title: isSamplesOnly && areSamplesFree ? 'Échantillons commandés !' : 'Commande confirmée !',
      message: getMainMessage(),
    };
  })();
  const HEADER_STYLES = {
    success: { box: 'border-green-300 bg-green-50', icon: 'text-green-600', Icon: CheckCircle },
    waiting: { box: 'border-black/15 bg-am-mist/40', icon: 'text-am-navy', Icon: Clock },
    cancelled: { box: 'border-red-200 bg-red-50', icon: 'text-red-600', Icon: XCircle },
  } as const;
  const headerStyle = HEADER_STYLES[header.tone as keyof typeof HEADER_STYLES];

  const statusLabel = isCancelled
    ? 'Annulée'
    : awaitingValidation
      ? 'En attente de validation'
      : order.status === 'delivered'
        ? 'Livrée'
        : order.status === 'shipped'
          ? 'Expédiée'
          : order.status === 'in_production'
            ? `${madeOrPrepared} en cours`
            : isPaid
              ? 'Payée'
              : depositPaid
                ? 'Acompte payé'
                : 'En attente de paiement';

  const progress = orderSteps(order, {
    first: [
      {
        label: 'Commande passée',
        done: true,
        detail: new Date(order.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }),
      },
      ...(hasConfigurations ? [{ label: 'Validée par l’atelier', done: !awaitingValidation, detail: '' }] : []),
    ],
    makingLabel: madeOrPrepared,
  });

  // Message principal selon le type de commande (fonction déclarée : appelée plus haut, dans « header »)
  function getMainMessage() {
    if (isSamplesOnly) {
      return 'Vos échantillons vont être préparés et expédiés sous 24-48h.';
    }
    if (hasConfigurations) {
      return 'Merci pour votre commande. Nous allons commencer la fabrication de vos meubles sur mesure.';
    }
    if (hasFacades && hasCatalogueItems) {
      return 'Merci pour votre commande. Vos façades sur mesure vont être fabriquées et vos articles préparés pour l\'expédition.';
    }
    if (hasFacades) {
      return 'Merci pour votre commande. Vos façades sur mesure vont être fabriquées.';
    }
    if (hasCatalogueItems) {
      return 'Merci pour votre commande. Vos articles vont être préparés pour l\'expédition.';
    }
    return 'Merci pour votre commande. Nous préparons vos articles.';
  }

  return (
    <>
      <Head>
        <title>{`Commande ${order.order_number} - ArchiMeuble`}</title>
        <meta name="robots" content="noindex" />
      </Head>
      <Header />

      <div className="min-h-screen bg-am-paper px-4 py-8">
        <div className="mx-auto max-w-4xl">
          <Breadcrumb
            items={[
              { label: "Accueil", href: "/" },
              { label: "Panier", href: "/cart" },
              { label: "Paiement", href: "/checkout" },
              { label: "Confirmation" },
            ]}
          />

          {/* État de la commande, et paiement à faire s'il en reste un */}
          <div className={`border ${headerStyle.box} p-6 text-center mb-6`}>
            <headerStyle.Icon className={`h-16 w-16 ${headerStyle.icon} mx-auto mb-4`} />
            <h1 className="text-2xl font-semibold text-black mb-2">{header.title}</h1>
            <p className="text-black/75 mb-4">{header.message}</p>
            <div className="inline-flex items-center gap-2 bg-white border border-black/20 px-4 py-2">
              <span className="text-sm font-medium text-black/75">Numéro de commande:</span>
              <span className="text-sm font-semibold text-black">{order.order_number}</span>
            </div>
            {due && (
              <div className="mt-5">
                <Link
                  href={`/checkout?order_id=${order.id}`}
                  className="inline-flex h-12 items-center justify-center gap-2 bg-am-navy px-6 text-sm font-medium text-white transition-colors hover:bg-am-navy/90"
                >
                  <Lock className="h-4 w-4" />
                  {DUE_PAYMENT_LABELS[due.type]} : {formatPrice(due.amount)}
                </Link>
                <p className="mt-2 text-xs text-black/60">Paiement sécurisé sur la page de Stripe</p>
              </div>
            )}
          </div>

          {/* Order Summary */}
          <div className="border border-black/10 bg-white mb-6">
            <div className="border-b border-black/10 p-4">
              <h2 className="text-lg font-semibold text-black">Récapitulatif de la commande</h2>
            </div>

            <div className="p-4 space-y-4">
              {/* Order Info */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <p className="eyebrow-lg text-black/60 mb-1">Commande passée le</p>
                  <p className="text-sm text-black">
                    {new Date(order.created_at).toLocaleDateString("fr-FR", {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                </div>
                <div>
                  <p className="eyebrow-lg text-black/60 mb-1">Statut</p>
                  <span
                    className={`inline-flex items-center gap-2 px-3 py-1 text-xs font-medium ${
                      isCancelled ? 'bg-red-100 text-red-800' : isPaid || depositPaid ? 'bg-green-100 text-green-800' : 'bg-am-mist text-am-navy'
                    }`}
                  >
                    {statusLabel}
                  </span>
                </div>
              </div>

              {/* Meubles sur mesure */}
              {hasConfigurations && (
                <div>
                  <p className="eyebrow-lg font-medium text-black/60 mb-2 bg-am-mist/25 p-2 -mx-4 px-4">
                    Meubles sur mesure ({order.items!.length})
                  </p>
                  <div className="space-y-4">
                    {order.items!.map((item, index) => {
                      const configData = typeof item.config_data === 'string' ? JSON.parse(item.config_data) : item.config_data;
                      const itemName = configData?.name || item.name || `Configuration #${item.configuration_id || index + 1}`;

                      // Extraire les données pour le viewer 3D
                      const dimensions = configData?.dimensions || {};
                      const styling = configData?.styling || {};
                      const advancedZones = configData?.advancedZones;

                      return (
                        <div key={`config-${item.id || index}`} className="border border-black/10 overflow-hidden">
                          {/* Aperçu 3D */}
                          <div className="h-48 bg-am-mist/15 relative">
                            <ThreeViewer
                              width={dimensions.width || 1000}
                              height={dimensions.height || 2000}
                              depth={dimensions.depth || 400}
                              color={styling.color || '#D8C7A1'}
                              imageUrl={styling.colorImage}
                              hasSocle={styling.socle && styling.socle !== 'none'}
                              socle={styling.socle || 'none'}
                              socleHeightMm={plinthHeightMm(styling.socle, styling.socleHeight)}
                              hasWorktop={configData?.features?.worktop === true}
                              worktopJoint={parseWorktopJoint(configData?.features?.worktopJoint)}
                              rootZone={advancedZones}
                              selectedZoneIds={[]}
                              componentColors={configData?.componentColors}
                              useMultiColor={configData?.useMultiColor}
                              doorType={configData?.features?.doorType || 'none'}
                              doorSide={configData?.features?.doorSide || 'left'}
                              deletedPanelIds={configData?.deletedPanelIds ? new Set(configData.deletedPanelIds) : undefined}
                              handleModels={handleModels}
                              handleDefaults={configData?.handles ? parseHandleDefaults(configData.handles) : undefined}
                            />
                          </div>
                          {/* Infos */}
                          <div className="p-3 flex items-center justify-between border-t border-black/10">
                            <div>
                              <p className="font-medium text-sm text-black">{itemName}</p>
                              <p className="text-xs text-black/70">
                                {dimensions.width || '?'} × {dimensions.height || '?'} × {dimensions.depth || '?'} mm · Quantité: {item.quantity}
                              </p>
                            </div>
                            <p className="font-semibold text-sm text-black">
                              {formatPrice(item.total_price || item.unit_price * item.quantity)}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Façades sur mesure */}
              {hasFacades && (
                <div>
                  <p className="eyebrow-lg font-medium text-black/60 mb-2 bg-am-mist/25 p-2 -mx-4 px-4">
                    Façades sur mesure ({order.facade_items!.length})
                  </p>
                  <div className="space-y-2">
                    {order.facade_items!.map((facade, index) => {
                      const config = facade.config || (typeof facade.config_data === 'string' ? JSON.parse(facade.config_data) : facade.config_data);
                      const materialName = facadeColorLabel(config?.material) || 'Matériau';
                      const width = config?.width ? (config.width / 10) : 0;
                      const height = config?.height ? (config.height / 10) : 0;
                      const depth = config?.depth || 19;

                      return (
                        <div key={`facade-${facade.id || index}`} className="border border-black/10 p-3 flex items-center gap-3">
                          <div
                            className="h-12 w-12 flex items-center justify-center border border-black/10"
                            style={{
                              backgroundColor: config?.material?.color_hex || '#E5E7EB',
                              backgroundImage: config?.material?.texture_url ? `url(${config.material.texture_url})` : undefined,
                              backgroundSize: 'cover',
                              backgroundPosition: 'center',
                            }}
                          >
                            {!config?.material?.texture_url && !config?.material?.color_hex && (
                              <Layers className="h-5 w-5 text-black/60" />
                            )}
                          </div>
                          <div className="flex-1">
                            <p className="font-medium text-sm text-black">
                              Façade {width} × {height} cm · {depth} mm
                            </p>
                            <p className="text-xs text-black/70">
                              {materialName} · Quantité: {facade.quantity}
                            </p>
                          </div>
                          <p className="font-semibold text-sm text-black">
                            {formatPrice(facade.total_price || facade.unit_price * facade.quantity)}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Articles boutique */}
              {hasCatalogueItems && (
                <div>
                  <p className="eyebrow-lg font-medium text-black/60 mb-2 bg-am-mist/25 p-2 -mx-4 px-4">
                    Articles boutique ({order.catalogue_items!.length})
                  </p>
                  <div className="space-y-2">
                    {order.catalogue_items!.map((item, index) => (
                      <div key={`catalogue-${item.id || index}`} className="border border-black/10 p-3 flex items-center gap-3">
                        <div className="h-12 w-12 bg-am-mist/25 overflow-hidden flex items-center justify-center border border-black/10">
                          {item.image_url ? (
                            <img
                              src={item.image_url}
                              alt={item.name || item.item_name || 'Article'}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <ShoppingBag className="h-5 w-5 text-black/60" />
                          )}
                        </div>
                        <div className="flex-1">
                          <p className="font-medium text-sm text-black">
                            {item.name || item.item_name || 'Article boutique'}
                          </p>
                          {item.variation_name && (
                            <p className="text-xs text-black/70">{item.variation_name}</p>
                          )}
                          <p className="text-xs text-black/70">Quantité: {item.quantity}</p>
                        </div>
                        <p className="font-semibold text-sm text-black">
                          {formatPrice(item.total_price || item.unit_price * item.quantity)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Échantillons */}
              {hasSamples && (
                <div>
                  <p className={`eyebrow-lg font-medium mb-2 p-2 -mx-4 px-4 ${areSamplesFree ? 'text-green-700 bg-green-50' : 'text-black/60 bg-am-mist/25'}`}>
                    Échantillons ({order.samples!.length})
                  </p>
                  <div className="space-y-2">
                    {order.samples!.map((sample, index) => {
                      const samplePrice = (sample.price || 0) * sample.quantity;
                      return (
                        <div key={`sample-${sample.id || index}`} className="border border-black/10 p-3 flex items-center gap-3">
                          <div
                            className="h-12 w-12 flex-shrink-0 border border-black/10"
                            style={{ backgroundColor: sample.hex || '#E5E7EB' }}
                          >
                            {sample.image_url && (
                              <img
                                src={sample.image_url}
                                alt={displayColorName(sample.sample_name)}
                                className="h-full w-full object-cover"
                              />
                            )}
                          </div>
                          <div className="flex-1">
                            <p className="font-medium text-sm text-black">{displayColorName(sample.sample_name)}</p>
                            <p className="text-xs text-black/70">
                              {displayMaterialName(sample.sample_type_name || sample.material)} · Quantité: {sample.quantity}
                            </p>
                          </div>
                          <p className={`font-semibold text-sm ${samplePrice === 0 ? 'text-green-600' : 'text-black'}`}>
                            {samplePrice === 0 ? 'Gratuit' : formatPrice(samplePrice)}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Shipping Address */}
              <div>
                <p className="eyebrow-lg text-black/60 mb-1">Adresse de livraison</p>
                <p className="text-sm text-black whitespace-pre-line">{order.shipping_address}</p>
              </div>
              {order.billing_address?.trim() && order.billing_address.trim() !== order.shipping_address?.trim() && (
                <div>
                  <p className="eyebrow-lg text-black/60 mb-1">Adresse de facturation</p>
                  <p className="text-sm text-black whitespace-pre-line">{order.billing_address}</p>
                </div>
              )}

              {/* Total */}
              <div className="border-t-2 border-am-navy pt-3">
                <div className="flex justify-between items-center">
                  <span className="text-base font-semibold text-black">{isPaid ? 'Total payé' : 'Total'}</span>
                  <span className="text-xl font-semibold text-black">
                    {isSamplesOnly && areSamplesFree ? 'Gratuit' : formatPrice(order.total)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Suivi : mêmes étapes que la page d'un devis accepté */}
          {!isCancelled && (
            <div className="border border-black/10 bg-white p-4 mb-6">
              <h3 className="text-sm font-semibold text-black mb-4">Suivi de votre commande</h3>
              <OrderProgressSteps steps={progress} />
              <p className="mt-4 text-sm text-black/65">
                Vous êtes informé par e-mail à chaque étape, à l&apos;adresse <strong>{order.customer_email || customer?.email}</strong>.
              </p>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-3">
            <Link
              href="/"
              className="flex-1 inline-flex items-center justify-center gap-2 border border-black/20 px-6 py-3 text-sm font-medium text-black/75 hover:bg-am-mist/30"
            >
              <Home className="h-4 w-4" />
              Continuer mes achats
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}

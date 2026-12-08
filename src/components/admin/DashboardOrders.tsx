import { useEffect, useId, useState } from 'react';
import toast from 'react-hot-toast';
import { formatDate } from '@/lib/dateUtils';
import { formatPrice } from '@/lib/format';
import { pricingAdminApi, pricingErrorMessage } from '@/lib/pricingAdminApi';
import {
  IconClock,
  IconCircleCheck,
  IconHammer,
  IconTruck,
  IconPackage,
  IconX,
  IconRuler,
  IconRefresh,
  IconEye,
  IconLink,
  IconTrendingUp,
  IconSquare,
  IconDownload,
  IconPalette,
  IconLoader2,
  IconBox,
} from '@tabler/icons-react';
import { adminConfiguratorUrl } from '@/lib/adminConfiguratorUrl';
import PaymentLinkModal from '@/components/admin/PaymentLinkModal';
import { FurnitureSpecCopy } from '@/components/admin/FurnitureSpecCopy';
import { OrderInvoicesCard } from '@/components/admin/OrderInvoicesCard';
import { OrderEmailsCard } from '@/components/admin/OrderEmailsCard';
import { OrderFromRequestDialog } from '@/components/admin/OrderFromRequestDialog';
import { orderAdminApi } from '@/lib/orderAdminApi';
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Tabs } from '@/components/ui/tabs';
import { AdminTabsList, AdminTabsTrigger } from '@/components/admin/AdminTabs';
import { facadeColorLabel } from '@/components/facades/facadeColors';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface OrderItem {
  configuration_id: number;
  quantity: number;
  price: number;
  prompt: string;
  name: string;
  // Configuration commandée, telle qu'enregistrée (features.installation : pose et montage chez le client)
  config_data?: { features?: { installation?: unknown } } | null;
}

interface CatalogueOrderItem {
  id: number;
  name: string;
  variation_name: string | null;
  image_url: string | null;
  quantity: number;
  unit_price: number;
  total_price: number;
}

interface FacadeOrderItem {
  id: number;
  config_data: string;
  config?: {
    width: number;
    height: number;
    depth: number;
    material?: {
      id: number | null;
      sample_color_id?: number | null;
      name: string;
      material?: string;
      color_hex: string;
      texture_url?: string | null;
    };
    hinges?: {
      type: string;
      count: number;
      direction: string;
    };
    drillings?: Array<{
      id: string;
      type: string;
      typeName: string;
      x: number;
      y: number;
      diameter?: number;
    }>;
  };
  quantity: number;
  unit_price: number;
  total_price: number;
}

interface SampleOrderItem {
  id: number;
  sample_name: string;
  material: string | null;
  hex: string | null;
  image_url: string | null;
  quantity: number;
  price: number | string;
}

interface Customer {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  phone: string;
  name: string;
}

interface Order {
  id: string;
  order_number: string;
  customer?: Customer;
  customer_name?: string;
  customer_email?: string;
  customer_phone?: string;
  status: string;
  total: number;
  amount?: number;
  // Frais de livraison compris dans le total (DECIMAL : parfois en texte)
  shipping_amount?: number | string;
  shipping_address: string;
  payment_method: string;
  payment_status: string;
  payment_strategy?: 'full' | 'deposit';
  deposit_percentage?: number;
  deposit_amount?: number;
  remaining_amount?: number;
  deposit_payment_status?: string;
  balance_payment_status?: string;
  created_at: string;
  items?: OrderItem[];
  catalogue_items?: CatalogueOrderItem[];
  facade_items?: FacadeOrderItem[];
  samples?: SampleOrderItem[];
}

const STATUS_CONFIG: {
  [key: string]: {
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
    variant: 'default' | 'secondary' | 'destructive' | 'outline';
  };
} = {
  pending: { label: 'En attente', Icon: IconClock, variant: 'outline' },
  confirmed: { label: 'Confirmée', Icon: IconCircleCheck, variant: 'default' },
  in_production: { label: 'En production', Icon: IconHammer, variant: 'default' },
  shipped: { label: 'Expédiée', Icon: IconTruck, variant: 'secondary' },
  delivered: { label: 'Livrée', Icon: IconPackage, variant: 'secondary' },
  cancelled: { label: 'Annulée', Icon: IconX, variant: 'destructive' },
};

// Labels pour les types de charnières
const HINGE_TYPE_LABELS: { [key: string]: string } = {
  'no-hole-no-hinge': 'Sans trou, sans charnière',
  'hole-hinge-overlay': 'Trou + charnière fournie porte en applique',
  'hole-hinge-twin': 'Trou + charnière fournie porte jumelée',
  'hole-hinge-inset': 'Trou + charnière fournie porte encastrée',
};

const getHingeTypeLabel = (hingeType: string): string => {
  return HINGE_TYPE_LABELS[hingeType] || hingeType;
};

// Liste des commandes : 100 par appel (limite du back), et au plus 10 000 au total
const ORDERS_PAGE = 100;
const ORDERS_MAX = 10000;

// Les montants DECIMAL arrivent parfois en texte (« 1290.00 »)
const amount = (value: unknown): number => {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
};

const orderTotal = (order: Order): number => amount(order.total || order.amount);

// Déjà encaissé et reste à payer, d'après le statut de chaque paiement
function paymentProgress(order: Order): { paid: number; remaining: number } {
  const total = orderTotal(order);
  let paid = 0;
  if (order.payment_strategy === 'deposit') {
    if (order.deposit_payment_status === 'paid') paid += amount(order.deposit_amount);
    if (order.balance_payment_status === 'paid') paid += amount(order.remaining_amount);
  } else if (order.payment_status === 'paid') {
    paid = total;
  }
  if (order.payment_status === 'paid') paid = total;
  return { paid, remaining: Math.max(0, Math.round((total - paid) * 100) / 100) };
}

// Aperçu de l'acompte, même règle que le serveur (PaymentStrategyRepository) : meubles et façades au pourcentage,
// échantillons et catalogue en totalité ; le solde est le reste du total (livraison comprise)
function depositPreview(order: Order, percent: number): { deposit: number; balance: number } | null {
  if (!order.items && !order.facade_items && !order.samples && !order.catalogue_items) return null;
  const furniture = (order.items ?? []).reduce((sum, item) => sum + amount(item.price) * (item.quantity || 1), 0);
  const facades = (order.facade_items ?? []).reduce((sum, f) => sum + amount(f.total_price), 0);
  const samples = (order.samples ?? []).reduce((sum, sample) => sum + amount(sample.price) * (sample.quantity || 1), 0);
  const catalogue = (order.catalogue_items ?? []).reduce((sum, c) => sum + amount(c.total_price), 0);
  const deposit = Math.round(((furniture + facades) * (percent / 100) + samples + catalogue) * 100) / 100;
  return { deposit, balance: Math.round((orderTotal(order) - deposit) * 100) / 100 };
}

export function DashboardOrders() {
  const [orders, setOrders] = useState<Order[]>([]);
  // Nombre de commandes par statut, toutes commandes confondues (renvoyé par le back)
  const [statusCounts, setStatusCounts] = useState<Partial<Record<string, number>> | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const [paymentLinkModalOpen, setPaymentLinkModalOpen] = useState(false);
  const [selectedOrderForPaymentLink, setSelectedOrderForPaymentLink] = useState<Order | null>(null);
  const [depositDialogOpen, setDepositDialogOpen] = useState(false);
  // Nouvelle clé à chaque ouverture : le dialogue repart de l'acompte par défaut
  const [depositDialogKey, setDepositDialogKey] = useState(0);
  // Acompte par défaut (Prix & livraison > Paiement) ; null si le réglage est introuvable
  const [depositDefault, setDepositDefault] = useState<number | null>(null);
  const [syncingPayment, setSyncingPayment] = useState(false);

  useEffect(() => {
    loadOrders();
  }, [filterStatus]);

  // Paiement fait chez Stripe mais absent de la commande (webhook perdu, client parti avant le retour sur le site) :
  // le serveur interroge Stripe et enregistre ce qui manque, en signalant un éventuel double paiement à rembourser
  const syncPaymentWithStripe = async (order: Order) => {
    setSyncingPayment(true);
    try {
      const logs = await orderAdminApi.syncPayment(order.id);
      const report = logs.length > 0 ? logs.join('\n') : 'Aucune mise à jour nécessaire';
      const needsAttention = logs.some((log) => /NON|double|Erreur|impossible|ignoré/i.test(log));
      (needsAttention ? toast.error : toast.success)(report, { duration: 10000 });
      await loadOrders();
      await loadOrderDetails(order.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Vérification auprès de Stripe impossible');
    } finally {
      setSyncingPayment(false);
    }
  };

  useEffect(() => {
    pricingAdminApi
      .depositDefaultPercent()
      .then(setDepositDefault)
      .catch(() => setDepositDefault(null));
  }, []);

  // Toutes les commandes du filtre, page par page (le back en renvoie 100 au plus par appel) ; les compteurs du
  // haut viennent du back et portent sur toutes les commandes, quel que soit le filtre
  const loadOrders = async () => {
    try {
      const all: Order[] = [];
      let counts: Partial<Record<string, number>> | null = null;
      for (let offset = 0; offset < ORDERS_MAX; offset += ORDERS_PAGE) {
        const params = new URLSearchParams({ limit: String(ORDERS_PAGE), offset: String(offset) });
        if (filterStatus !== 'all') params.set('status', filterStatus);
        const response = await fetch(`/api/admin/orders?${params}`, { credentials: 'include' });
        if (!response.ok) {
          throw new Error('Erreur lors du chargement des commandes');
        }
        const data = await response.json();
        const page: Order[] = data.orders || [];
        all.push(...page);
        counts ??= data.stats ?? null;
        const total = Number(data.total);
        if (page.length < ORDERS_PAGE || (Number.isFinite(total) && all.length >= total)) break;
      }
      setOrders(all);
      setStatusCounts(counts);
      setError('');
    } catch (err: any) {
      setError(err.message || 'Erreur lors du chargement');
    } finally {
      setIsLoading(false);
    }
  };

  const loadOrderDetails = async (orderId: string) => {
    try {
      const response = await fetch(`/api/admin/orders?id=${orderId}`, {
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Erreur lors du chargement des détails');
      }

      const data = await response.json();
      setSelectedOrder(data.order);
    } catch (err: any) {
      toast.error(err.message || 'Erreur lors du chargement des détails');
    }
  };

  const updateOrderStatus = async (orderId: string, newStatus: string) => {
    try {
      const response = await fetch('/api/admin/orders', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          order_id: orderId,
          status: newStatus,
        }),
      });

      if (!response.ok) {
        throw new Error('Erreur lors de la mise à jour');
      }

      toast.success('Statut mis à jour');
      await loadOrders();

      if (selectedOrder && selectedOrder.id === orderId) {
        await loadOrderDetails(orderId);
      }
    } catch (err: any) {
      toast.error(err.message || 'Erreur lors de la mise à jour');
    }
  };

  // Lève l'erreur du serveur : le dialogue d'acompte l'affiche en ligne
  const savePaymentStrategy = async (orderId: string, strategy: 'full' | 'deposit', percentage: number = 0) => {
    await pricingAdminApi.setPaymentStrategy(orderId, strategy, percentage);
    toast.success(strategy === 'deposit' ? `Acompte de ${percentage.toLocaleString('fr-FR')} % enregistré` : 'Paiement en une fois enregistré');
    await loadOrders();
    if (selectedOrder && selectedOrder.id === orderId) {
      await loadOrderDetails(orderId);
    }
  };

  const updatePaymentStrategy = async (orderId: string, strategy: 'full' | 'deposit', percentage: number = 0) => {
    try {
      await savePaymentStrategy(orderId, strategy, percentage);
    } catch (err) {
      toast.error(pricingErrorMessage(err, 'Erreur lors de la mise à jour'));
    }
  };

  const getCustomerName = (order: Order): string => {
    return order.customer?.name || order.customer_name || 'N/A';
  };

  const getCustomerEmail = (order: Order): string => {
    return order.customer?.email || order.customer_email || 'N/A';
  };

  const getCustomerPhone = (order: Order): string => {
    return order.customer?.phone || order.customer_phone || 'N/A';
  };

  const getOrderTotal = orderTotal;

  // Compteurs du haut : toutes les commandes, pas seulement celles du filtre affiché
  const countOf = (status: string) =>
    statusCounts ? Number(statusCounts[status] ?? 0) : orders.filter((o) => o.status === status).length;
  const stats = {
    pending: countOf('pending'),
    in_production: countOf('in_production'),
    shipped: countOf('shipped'),
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center space-y-4">
          <IconRefresh className="w-8 h-8 animate-spin mx-auto text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Chargement...</p>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* Important Stats */}
      <div className="*:data-[slot=card]:from-primary/5 *:data-[slot=card]:to-card dark:*:data-[slot=card]:bg-card grid grid-cols-1 gap-4 px-4 *:data-[slot=card]:bg-gradient-to-t *:data-[slot=card]:shadow-xs md:grid-cols-3 lg:px-6">
        <Card className="@container/card">
          <CardHeader className="pb-2">
            <CardDescription>En attente</CardDescription>
            <CardTitle className="text-2xl font-semibold tabular-nums @[250px]/card:text-3xl">
              {stats.pending}
            </CardTitle>
            <CardAction>
              <Badge variant="outline">
                <IconClock className="size-3" />
                Paiement attendu
              </Badge>
            </CardAction>
          </CardHeader>
          {/* Une commande reste « En attente » jusqu'au premier paiement (acompte ou totalité), puis passe « Confirmée » */}
          <CardFooter className="flex-col items-start gap-1.5 text-sm">
            <div className="line-clamp-1 flex gap-2 font-medium">
              Aucun paiement reçu <IconClock className="size-4" />
            </div>
            <div className="text-muted-foreground">
              Passent en « Confirmée » au premier paiement
            </div>
          </CardFooter>
        </Card>

        <Card className="@container/card">
          <CardHeader className="pb-2">
            <CardDescription>En production</CardDescription>
            <CardTitle className="text-2xl font-semibold tabular-nums @[250px]/card:text-3xl">
              {stats.in_production}
            </CardTitle>
            <CardAction>
              <Badge variant="outline">
                <IconHammer className="size-3" />
                Actif
              </Badge>
            </CardAction>
          </CardHeader>
          <CardFooter className="flex-col items-start gap-1.5 text-sm">
            <div className="line-clamp-1 flex gap-2 font-medium">
              En cours de fabrication <IconHammer className="size-4" />
            </div>
            <div className="text-muted-foreground">
              Travail en cours
            </div>
          </CardFooter>
        </Card>

        <Card className="@container/card">
          <CardHeader className="pb-2">
            <CardDescription>Expédiées</CardDescription>
            <CardTitle className="text-2xl font-semibold tabular-nums @[250px]/card:text-3xl">
              {stats.shipped}
            </CardTitle>
            <CardAction>
              <Badge variant="outline">
                <IconTruck className="size-3" />
                En route
              </Badge>
            </CardAction>
          </CardHeader>
          <CardFooter className="flex-col items-start gap-1.5 text-sm">
            <div className="line-clamp-1 flex gap-2 font-medium">
              En livraison <IconTruck className="size-4" />
            </div>
            <div className="text-muted-foreground">
              Chez le transporteur
            </div>
          </CardFooter>
        </Card>
      </div>

      {/* Filters */}
      <div className="px-4 lg:px-6">
        <Card>
        <CardHeader>
          <CardTitle>Filtrer par statut</CardTitle>
          <CardAction>
            <OrderFromRequestDialog
              onCreated={(orderId) => {
                loadOrders();
                loadOrderDetails(String(orderId));
              }}
            />
          </CardAction>
        </CardHeader>
        <CardContent>
          <Tabs value={filterStatus} onValueChange={setFilterStatus}>
            <AdminTabsList className="grid grid-cols-3 lg:grid-cols-7">
              <AdminTabsTrigger value="all">Toutes</AdminTabsTrigger>
              {Object.entries(STATUS_CONFIG).map(([status, { label, Icon }]) => (
                <AdminTabsTrigger key={status} value={status} icon={<Icon />} aria-label={label} title={label}>
                  <span className="hidden sm:inline">{label}</span>
                </AdminTabsTrigger>
              ))}
            </AdminTabsList>
          </Tabs>
        </CardContent>
      </Card>

      {/* Error */}
      {error && (
        <Card className="border-destructive">
          <CardContent className="pt-6">
            <p className="text-sm text-destructive">{error}</p>
          </CardContent>
        </Card>
      )}

      {/* Orders Table */}
      {orders.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <div className="text-4xl mb-3">📦</div>
            <h3 className="text-lg font-medium mb-1">Aucune commande</h3>
            <p className="text-sm text-muted-foreground">
              {filterStatus === 'all'
                ? 'Aucune commande pour le moment'
                : `Aucune commande avec le statut "${STATUS_CONFIG[filterStatus]?.label}"`}
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Commande</TableHead>
                  <TableHead>Client</TableHead>
                  <TableHead>Montant</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.map((order) => {
                  const statusConfig = STATUS_CONFIG[order.status] || STATUS_CONFIG.pending;
                  const StatusIcon = statusConfig.Icon;

                  return (
                    <TableRow key={order.id}>
                      <TableCell className="font-medium">#{order.order_number}</TableCell>
                      <TableCell>
                        <div className="text-sm">
                          <div className="font-medium">{getCustomerName(order)}</div>
                          <div className="text-muted-foreground">{getCustomerEmail(order)}</div>
                        </div>
                      </TableCell>
                      <TableCell className="font-medium tabular-nums">
                        {formatPrice(getOrderTotal(order))}
                        {amount(order.shipping_amount) > 0 && (
                          <div className="text-xs font-normal text-muted-foreground">
                            dont livraison {formatPrice(order.shipping_amount)}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={statusConfig.variant} className="gap-1">
                          <StatusIcon className="w-3 h-3" />
                          {statusConfig.label}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatDate(order.created_at)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            onClick={() => loadOrderDetails(order.id)}
                            variant="ghost"
                            size="sm"
                          >
                            <IconEye className="w-4 h-4 mr-1" />
                            Détails
                          </Button>
                          {(order.payment_status !== 'paid' || (order.payment_strategy === 'deposit' && order.balance_payment_status !== 'paid')) && (
                            <Button
                              onClick={() => {
                                setSelectedOrderForPaymentLink(order);
                                setPaymentLinkModalOpen(true);
                              }}
                              size="sm"
                            >
                              <IconLink className="w-4 h-4 mr-1" />
                              Lien paiement
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
      </div>

      {/* Order Details Sheet */}
      <Sheet open={!!selectedOrder} onOpenChange={(open) => !open && setSelectedOrder(null)}>
        <SheetContent className="sm:max-w-3xl overflow-y-auto">
          {selectedOrder && (
            <>
              <SheetHeader>
                <SheetTitle>Commande #{selectedOrder.order_number}</SheetTitle>
                <SheetDescription>Détails complets de la commande</SheetDescription>
              </SheetHeader>

              <div className="mt-6 space-y-6">
                {/* Customer Info */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Informations client</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-1 text-sm">
                    <p>
                      <span className="font-medium">Nom:</span> {getCustomerName(selectedOrder)}
                    </p>
                    <p>
                      <span className="font-medium">Email:</span> {getCustomerEmail(selectedOrder)}
                    </p>
                    <p>
                      <span className="font-medium">Téléphone:</span> {getCustomerPhone(selectedOrder)}
                    </p>
                  </CardContent>
                </Card>

                {/* Payment Strategy */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2">
                      <IconTrendingUp className="w-4 h-4 text-amber-600" />
                      Stratégie de paiement
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex flex-col gap-2">
                      <div className="flex gap-2">
                        <Button
                          onClick={() => updatePaymentStrategy(selectedOrder.id, 'full')}
                          variant={selectedOrder.payment_strategy === 'full' ? 'default' : 'outline'}
                          size="sm"
                          className="flex-1"
                          disabled={selectedOrder.deposit_payment_status === 'paid' || selectedOrder.payment_status === 'paid'}
                        >
                          Paiement 100% direct
                        </Button>
                        <Button
                          onClick={() => {
                            setDepositDialogKey((k) => k + 1);
                            setDepositDialogOpen(true);
                          }}
                          variant={selectedOrder.payment_strategy === 'deposit' ? 'default' : 'outline'}
                          size="sm"
                          className="flex-1"
                          disabled={selectedOrder.deposit_payment_status === 'paid' || selectedOrder.payment_status === 'paid'}
                        >
                          Acompte + Reste
                        </Button>
                      </div>

                      {(selectedOrder.deposit_payment_status === 'paid' || selectedOrder.payment_status === 'paid') && (
                        <p className="text-xs text-muted-foreground italic">
                          La stratégie ne peut plus être modifiée car un paiement a été effectué.
                        </p>
                      )}

                      {selectedOrder.payment_strategy === 'deposit' && (
                        <div className="mt-2 p-3 bg-amber-50 rounded-lg border border-amber-100 text-sm space-y-1">
                          <p><span className="font-medium">Acompte ({amount(selectedOrder.deposit_percentage).toLocaleString('fr-FR')} %) :</span> {formatPrice(selectedOrder.deposit_amount)} ({selectedOrder.deposit_payment_status === 'paid' ? 'Payé' : 'En attente'})</p>
                          <p><span className="font-medium">Solde :</span> {formatPrice(selectedOrder.remaining_amount)} ({selectedOrder.balance_payment_status === 'paid' ? 'Payé' : 'En attente'})</p>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>

                <OrderInvoicesCard
                  orderId={selectedOrder.id}
                  hasPayment={
                    ['paid', 'partially_paid', 'refunded', 'partially_refunded'].includes(selectedOrder.payment_status) ||
                    selectedOrder.deposit_payment_status === 'paid'
                  }
                />

                <OrderEmailsCard email={selectedOrder.customer?.email ?? selectedOrder.customer_email} />

                {/* Status Change */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Changer le statut</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                      {Object.entries(STATUS_CONFIG)
                        .slice(0, 5)
                        .map(([status, { label, Icon }]) => (
                          <Button
                            key={status}
                            onClick={() => updateOrderStatus(selectedOrder.id, status)}
                            disabled={selectedOrder.status === status}
                            variant={selectedOrder.status === status ? 'default' : 'outline'}
                            size="sm"
                            className="justify-start gap-1"
                          >
                            <Icon className="w-3 h-3" />
                            {label}
                          </Button>
                        ))}
                    </div>
                  </CardContent>
                </Card>

                {/* Catalogue Items */}
                {selectedOrder.catalogue_items && selectedOrder.catalogue_items.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base">Articles du catalogue</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {selectedOrder.catalogue_items.map((item, index) => (
                        <div key={index} className="flex items-center gap-4 p-3 border rounded-lg bg-white shadow-sm">
                          <div className="h-14 w-14 flex-shrink-0 border rounded overflow-hidden bg-muted/20">
                            {item.image_url ? (
                              <img src={item.image_url} alt={item.name} className="h-full w-full object-cover" />
                            ) : (
                              <div className="h-full w-full flex items-center justify-center">
                                <IconPackage className="w-6 h-6 text-muted-foreground/30" />
                              </div>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <h4 className="font-medium text-sm truncate">{item.name}</h4>
                            {item.variation_name && (
                              <p className="text-xs text-muted-foreground">Finition: {item.variation_name}</p>
                            )}
                            <p className="text-xs font-semibold text-primary mt-1">
                              {item.quantity} × {formatPrice(item.unit_price)} = {formatPrice(item.total_price)}
                            </p>
                          </div>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                )}

                {/* Facade Items */}
                {selectedOrder.facade_items && selectedOrder.facade_items.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base flex items-center gap-2">
                        <IconSquare className="w-4 h-4" />
                        Façades sur mesure
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {selectedOrder.facade_items.map((facade, index) => {
                        const config = facade.config || (typeof facade.config_data === 'string' ? JSON.parse(facade.config_data) : facade.config_data);
                        const width = config?.width ? (config.width / 10) : 0;
                        const height = config?.height ? (config.height / 10) : 0;
                        const depth = config?.depth || 19;
                        const materialName = facadeColorLabel(config?.material) || 'Matériau';
                        const hingeType = config?.hinges?.type || 'Aucune';
                        const hingeCount = config?.hinges?.count || 0;
                        const hingeDirection = config?.hinges?.direction || '';
                        const drillings = config?.drillings || [];

                        return (
                          <div key={index} className="border rounded-lg p-4 space-y-3">
                            <div className="flex items-start gap-4">
                              {/* Material preview */}
                              <div
                                className="h-16 w-16 flex-shrink-0 border rounded"
                                style={{
                                  backgroundColor: config?.material?.color_hex || '#E5E7EB',
                                  backgroundImage: config?.material?.texture_url ? `url(${config.material.texture_url})` : undefined,
                                  backgroundSize: 'cover',
                                  backgroundPosition: 'center',
                                }}
                              />
                              <div className="flex-1">
                                <h4 className="font-medium text-sm">
                                  Façade {width} × {height} cm · {depth} mm
                                </h4>
                                <p className="text-xs text-muted-foreground mt-1">
                                  Couleur : {materialName}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  Type: {getHingeTypeLabel(hingeType)}
                                </p>
                                {hingeType !== 'no-hole-no-hinge' && hingeCount > 0 && (
                                  <p className="text-xs text-muted-foreground">
                                    Charnières: {hingeCount} ({hingeDirection === 'left' ? 'gauche' : hingeDirection === 'right' ? 'droite' : hingeDirection})
                                  </p>
                                )}
                                {drillings.length > 0 && (
                                  <p className="text-xs text-muted-foreground">
                                    Perçages supplémentaires: {drillings.length} trou(s)
                                  </p>
                                )}
                                <p className="text-xs font-semibold text-primary mt-2">
                                  {facade.quantity} × {formatPrice(facade.unit_price)} = {formatPrice(facade.total_price)}
                                </p>
                              </div>
                            </div>

                            {/* DXF Download */}
                            <Button asChild variant="outline" size="sm" className="w-full">
                              <a
                                href={`/backend/api/facades/dxf.php?facade_id=${facade.id}`}
                                download={`facade_${facade.id}.dxf`}
                              >
                                <IconDownload className="w-4 h-4 mr-2" />
                                Télécharger DXF de la façade
                              </a>
                            </Button>
                          </div>
                        );
                      })}
                    </CardContent>
                  </Card>
                )}

                {/* Order Items */}
                {selectedOrder.items && selectedOrder.items.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Meubles sur mesure</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {selectedOrder.items.map((item, index) => (
                      <div key={index} className="border rounded-lg p-4 space-y-3">
                        <div className="flex justify-between items-start">
                          <div>
                            <h4 className="font-medium text-sm">{item.name || 'Sans nom'}</h4>
                            <p className="text-xs text-muted-foreground">
                              Quantité : {item.quantity} × {formatPrice(item.price)} ={' '}
                              <span className="font-semibold">{formatPrice(item.quantity * amount(item.price))}</span>
                            </p>
                          </div>
                          <Badge variant={item.config_data?.features?.installation === true ? 'default' : 'outline'}>
                            {item.config_data?.features?.installation === true ? 'Posé par un artisan' : 'En kit (livraison seule)'}
                          </Badge>
                        </div>

                        <div className="bg-muted p-3 rounded-md">
                          <p className="text-xs font-semibold mb-1 uppercase text-muted-foreground">
                            Prompt de production:
                          </p>
                          <code className="text-xs font-mono block whitespace-pre-wrap break-all">
                            {item.prompt || 'N/A'}
                          </code>
                        </div>

                        <FurnitureSpecCopy
                          configData={item.config_data}
                          name={item.name}
                          orderNumber={selectedOrder.order_number}
                          configurationId={item.configuration_id}
                          quantity={item.quantity}
                          unitPrice={item.price}
                          prompt={item.prompt}
                        />

                        <div className="grid gap-2 sm:grid-cols-2">
                          {item.configuration_id > 0 && (
                            <Configuration3DLink configurationId={item.configuration_id} prompt={item.prompt} />
                          )}
                          <Button asChild variant="outline" size="sm" className="w-full">
                            <a
                              href={`/backend/api/files/dxf.php?id=${item.configuration_id}`}
                              download={`configuration_${item.configuration_id}.dxf`}
                            >
                              <IconRuler className="w-4 h-4 mr-2" />
                              Télécharger DXF pour la menuiserie
                            </a>
                          </Button>
                        </div>
                      </div>
                    ))}
                  </CardContent>
                </Card>
                )}

                {/* Échantillons */}
                {selectedOrder.samples && selectedOrder.samples.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base flex items-center gap-2">
                        <IconPalette className="w-4 h-4" />
                        Échantillons
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ul className="divide-y text-sm">
                        {selectedOrder.samples.map((sample) => (
                          <li key={sample.id} className="flex items-center gap-3 py-2">
                            <span
                              className="h-6 w-6 shrink-0 rounded border bg-muted bg-cover bg-center"
                              style={{
                                backgroundColor: sample.hex || undefined,
                                backgroundImage: sample.image_url ? `url(${sample.image_url})` : undefined,
                              }}
                              aria-hidden="true"
                            />
                            <span className="min-w-0 flex-1 truncate">
                              {sample.sample_name}
                              {sample.material && <span className="text-muted-foreground"> · {sample.material}</span>}
                            </span>
                            <span className="shrink-0 tabular-nums text-muted-foreground">
                              {sample.quantity} × {amount(sample.price) > 0 ? formatPrice(sample.price) : 'offert'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </Card>
                )}

                {/* Shipping Address */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Adresse de livraison</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm">{selectedOrder.shipping_address}</p>
                  </CardContent>
                </Card>

                {/* Total */}
                <Card>
                  <CardContent className="pt-6">
                    <OrderAmounts order={selectedOrder} />
                      <div className="mt-4">
                        <Button
                          onClick={() => {
                            setSelectedOrderForPaymentLink(selectedOrder);
                            setPaymentLinkModalOpen(true);
                          }}
                          className="w-full gap-2"
                        >
                          <IconLink className="w-4 h-4" />
                          Générer un lien de paiement
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => syncPaymentWithStripe(selectedOrder)}
                          disabled={syncingPayment}
                          className="mt-2 w-full gap-2"
                          title="Retrouver chez Stripe un paiement absent de la commande"
                        >
                          {syncingPayment ? <IconLoader2 className="w-4 h-4 animate-spin" /> : <IconRefresh className="w-4 h-4" />}
                          Vérifier le paiement auprès de Stripe
                        </Button>
                      </div>
                    </CardContent>
                </Card>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Payment Link Modal */}
      {selectedOrderForPaymentLink && (
        <PaymentLinkModal
          isOpen={paymentLinkModalOpen}
          onClose={() => {
            setPaymentLinkModalOpen(false);
            setSelectedOrderForPaymentLink(null);
            loadOrders(); // Rafraîchir les données
          }}
          orderId={parseInt(selectedOrderForPaymentLink.id)}
          orderNumber={selectedOrderForPaymentLink.order_number}
          totalAmount={getOrderTotal(selectedOrderForPaymentLink)}
          paymentStrategy={selectedOrderForPaymentLink.payment_strategy}
          depositAmount={amount(selectedOrderForPaymentLink.deposit_amount)}
          remainingAmount={amount(selectedOrderForPaymentLink.remaining_amount)}
          depositPaymentStatus={selectedOrderForPaymentLink.deposit_payment_status}
        />
      )}

      {selectedOrder && (
        <DepositDialog
          key={`${selectedOrder.id}-${depositDialogKey}`}
          open={depositDialogOpen}
          onOpenChange={setDepositDialogOpen}
          order={selectedOrder}
          defaultPercent={depositDefault}
          onConfirm={async (percent) => {
            await savePaymentStrategy(selectedOrder.id, 'deposit', percent);
            setDepositDialogOpen(false);
          }}
        />
      )}
    </>
  );
}

// Meuble d'une commande ouvert en 3D, en lecture seule ; le configurateur y propose « Modifier » à l'admin.
// Les lignes de commande ne portent pas le modèle : il est lu sur la configuration avant d'activer le lien.
function Configuration3DLink({ configurationId, prompt }: { configurationId: number; prompt: string }) {
  const [modelId, setModelId] = useState<number | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setReady(false);
    fetch(`/api/admin/configurations?id=${configurationId}`, { credentials: 'include', signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const id = Number(data?.configuration?.template_id ?? data?.configuration?.model_id);
        setModelId(Number.isInteger(id) && id > 0 ? id : null);
      })
      .catch(() => setModelId(null))
      .finally(() => {
        if (!controller.signal.aborted) setReady(true);
      });
    return () => controller.abort();
  }, [configurationId]);

  if (!ready) {
    return (
      <Button variant="outline" size="sm" className="w-full" disabled>
        <IconLoader2 className="w-4 h-4 mr-2 animate-spin" />
        Voir en 3D
      </Button>
    );
  }

  return (
    <Button asChild variant="outline" size="sm" className="w-full">
      <a
        href={adminConfiguratorUrl({ id: configurationId, model_id: modelId, prompt }, 'view')}
        target="_blank"
        rel="noopener noreferrer"
        title="Vue 3D en lecture seule, avec un bouton Modifier"
      >
        <IconBox className="w-4 h-4 mr-2" />
        Voir en 3D
      </a>
    </Button>
  );
}

// Récapitulatif des montants : articles, livraison, total, puis déjà payé et reste à payer
function OrderAmounts({ order }: { order: Order }) {
  const total = orderTotal(order);
  const shipping = amount(order.shipping_amount);
  const { paid, remaining } = paymentProgress(order);
  return (
    <dl className="space-y-1.5 text-sm">
      <div className="flex justify-between">
        <dt className="text-muted-foreground">Articles</dt>
        <dd className="tabular-nums">{formatPrice(total - shipping)}</dd>
      </div>
      <div className="flex justify-between">
        <dt className="text-muted-foreground">Livraison</dt>
        <dd className="tabular-nums">{shipping > 0 ? formatPrice(shipping) : 'Aucuns frais'}</dd>
      </div>
      <div className="flex justify-between border-t pt-2 text-lg font-semibold">
        <dt>Total à facturer</dt>
        <dd className="tabular-nums">{formatPrice(total)}</dd>
      </div>
      <div className="flex justify-between">
        <dt className="text-muted-foreground">Déjà payé</dt>
        <dd className="tabular-nums text-emerald-700">{formatPrice(paid)}</dd>
      </div>
      <div className="flex justify-between font-medium">
        <dt>Reste à payer</dt>
        <dd className="tabular-nums">{formatPrice(remaining)}</dd>
      </div>
    </dl>
  );
}

// Passage en « acompte + solde » : pourcentage prérempli avec l'acompte par défaut, aperçu des deux montants
function DepositDialog({
  open,
  onOpenChange,
  order,
  defaultPercent,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: Order;
  defaultPercent: number | null;
  onConfirm: (percent: number) => Promise<void>;
}) {
  const id = useId();
  // Commande déjà en acompte : on repart de son pourcentage, sinon de l'acompte par défaut
  const current = order.payment_strategy === 'deposit' ? amount(order.deposit_percentage) : 0;
  const initial = current > 0 ? current : defaultPercent;
  const [value, setValue] = useState(initial !== null ? String(initial) : '');
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const percent = Number(value.trim().replace(',', '.'));
  const inputError =
    value.trim() === ''
      ? 'Indiquez un pourcentage.'
      : !Number.isFinite(percent)
        ? 'Nombre attendu, par exemple 30.'
        : percent < 1 || percent > 99
          ? "L'acompte doit être compris entre 1 et 99 %."
          : null;
  const preview = inputError ? null : depositPreview(order, percent);
  // Champ vide : pas d'erreur tant que l'admin n'a pas tenté d'enregistrer
  const error = (inputError && value.trim() !== '' ? inputError : null) ?? serverError;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inputError) {
      setServerError(inputError);
      return;
    }
    setSaving(true);
    setServerError(null);
    try {
      await onConfirm(Math.round(percent * 100) / 100);
    } catch (err) {
      setServerError(pricingErrorMessage(err, 'Acompte non enregistré'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Acompte + solde</DialogTitle>
          <DialogDescription>
            Commande #{order.order_number} : le client paie d&apos;abord l&apos;acompte, puis le solde. Les meubles et
            façades sont comptés au pourcentage, les échantillons et articles du catalogue en totalité avec
            l&apos;acompte.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor={`${id}-percent`}>Pourcentage de l&apos;acompte</Label>
            <div className="relative max-w-[10rem]">
              <Input
                id={`${id}-percent`}
                type="number"
                inputMode="decimal"
                min={1}
                max={99}
                step={1}
                value={value}
                autoFocus
                onChange={(e) => {
                  setValue(e.target.value);
                  setServerError(null);
                }}
                aria-invalid={error ? true : undefined}
                aria-describedby={`${id}-help`}
                className="pr-8"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">%</span>
            </div>
            <p
              id={`${id}-help`}
              className={error ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}
              role={error ? 'alert' : undefined}
            >
              {error ??
                (defaultPercent !== null
                  ? `Acompte par défaut : ${defaultPercent.toLocaleString('fr-FR')} % (réglable dans Prix & livraison > Paiement).`
                  : 'Acompte par défaut introuvable : saisissez le pourcentage.')}
            </p>
          </div>

          {preview && (
            <dl className="space-y-1 rounded-lg border bg-muted/30 p-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Acompte</dt>
                <dd className="font-medium tabular-nums">{formatPrice(preview.deposit)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Solde</dt>
                <dd className="font-medium tabular-nums">{formatPrice(preview.balance)}</dd>
              </div>
              <p className="pt-1 text-[11px] text-muted-foreground">
                Aperçu : le serveur calcule les montants définitifs à l&apos;enregistrement.
              </p>
            </dl>
          )}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
              Annuler
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <IconLoader2 className="animate-spin" />}
              Enregistrer l&apos;acompte
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

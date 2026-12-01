"use client"

import { useState, useEffect, useId } from 'react';
import { formatDate } from '@/lib/dateUtils';
import { formatPrice } from '@/lib/format';
import { adminConfiguratorUrl } from '@/lib/adminConfiguratorUrl';
import {
  asBool,
  isEstimable,
  parseConfigData,
  pricingAdminApi,
  pricingErrorMessage,
  type AdminPriceEstimate,
} from '@/lib/pricingAdminApi';
import toast from 'react-hot-toast';
import {
  IconEye,
  IconPackage,
  IconRefresh,
  IconLayoutColumns,
  IconChevronDown,
  IconFilter,
  IconX,
  IconBox,
  IconEdit,
  IconCurrencyEuro,
} from '@tabler/icons-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Separator } from '@/components/ui/separator';
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface AdminConfiguration {
  id: number;
  name?: string | null;
  customer_email: string | null;
  customer_first_name?: string | null;
  customer_last_name?: string | null;
  customer_phone?: string | null;
  model_name: string | null;
  model_id?: number | null;
  // DECIMAL : parfois en texte
  price: number | string;
  // Prix fixé à la main par l'admin (remise, geste commercial), avec sa raison
  price_adjusted?: boolean | string | number | null;
  price_note?: string | null;
  // Configuration enregistrée avant la séparation des frais de livraison : son prix les contient
  price_includes_delivery?: boolean | string | number | null;
  // config_data enregistré (texte JSON)
  config_string?: string | null;
  created_at: string;
  status?: string;
  prompt?: string | null;
  glb_url?: string | null;
  dxf_url?: string | null;
}

type BadgeVariant = 'default' | 'secondary' | 'destructive' | 'outline';

// Statuts d'une configuration. « En attente » et « Validée » servent à l'ancien panier : le client ne peut commander
// depuis son panier qu'une configuration validée. « En commande » est posé par le back quand une commande est créée.
const STATUS_CONFIG: Record<string, { label: string; variant: BadgeVariant; hint: string }> = {
  en_attente_validation: {
    label: 'En attente',
    variant: 'outline',
    hint: 'Enregistrée par le client : il ne peut pas encore la commander depuis son panier.',
  },
  validee: { label: 'Validée', variant: 'secondary', hint: 'Le client peut la commander depuis son panier.' },
  en_commande: { label: 'En commande', variant: 'default', hint: 'Une commande existe pour ce meuble.' },
  annulee: { label: 'Annulée', variant: 'destructive', hint: 'Écartée : le client ne peut pas la commander.' },
};

// Anciens statuts encore possibles en base : affichés, jamais proposés
const LEGACY_STATUS: Record<string, { label: string; variant: BadgeVariant }> = {
  payee: { label: 'Payée', variant: 'default' },
  en_production: { label: 'En production', variant: 'default' },
  livree: { label: 'Livrée', variant: 'secondary' },
};

const statusOf = (status?: string) =>
  STATUS_CONFIG[status || 'en_attente_validation'] ?? LEGACY_STATUS[status ?? ''] ?? { label: status ?? '—', variant: 'outline' as const };

// Statuts que l'admin peut choisir à la main
const MANUAL_STATUSES = ['en_attente_validation', 'validee', 'annulee'] as const;
// Configuration commandée : son statut suit la commande, le changer à la main rouvrirait la modification par le
// client ou une seconde commande
const isOrdered = (status?: string) => status === 'en_commande' || status === 'payee';
// « Créer la commande » : pas pour une configuration déjà commandée ou écartée
const canCreateOrder = (status?: string) => !isOrdered(status) && status !== 'annulee';

const COLUMN_LABELS: Record<string, string> = {
  id: 'ID',
  name: 'Nom',
  client: 'Client',
  model: 'Modèle',
  price: 'Prix',
  status: 'Statut',
  date: 'Date',
};

// Liste des configurations : 200 par appel (le back en accepte 500 au plus), 10 000 au total
const CONFIGS_PAGE = 200;
const CONFIGS_MAX = 10000;

export function DashboardConfigs() {
  const [configs, setConfigs] = useState<AdminConfiguration[]>([]);
  const [filteredConfigs, setFilteredConfigs] = useState<AdminConfiguration[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedConfig, setSelectedConfig] = useState<AdminConfiguration | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [isCreatingOrder, setIsCreatingOrder] = useState(false);
  // Configuration dont l'admin confirme la création de commande, et erreur éventuelle du back
  const [orderConfirm, setOrderConfirm] = useState<AdminConfiguration | null>(null);
  const [orderError, setOrderError] = useState<string | null>(null);

  // Column visibility
  const [columnVisibility, setColumnVisibility] = useState({
    id: true,
    name: true,
    client: true,
    model: true,
    price: true,
    status: true,
    date: true,
  });

  useEffect(() => {
    loadConfigurations();
  }, []);

  useEffect(() => {
    filterConfigurations();
  }, [configs, statusFilter, searchTerm]);

  const loadConfigurations = async () => {
    try {
      setLoading(true);
      setError(null);

      // Toutes les configurations, page par page : la recherche et le filtre portent sur la liste complète
      const all: AdminConfiguration[] = [];
      for (let offset = 0; offset < CONFIGS_MAX; offset += CONFIGS_PAGE) {
        const res = await fetch(`/api/admin/configurations?limit=${CONFIGS_PAGE}&offset=${offset}`, { credentials: 'include' });

        if (!res.ok) {
          const errorData = await res.json().catch(() => ({}));
          if (res.status === 401) throw new Error("Vous devez être connecté");
          throw new Error(errorData.error || 'Impossible de charger');
        }

        const data = await res.json();
        const page: AdminConfiguration[] = data.configurations || [];
        all.push(...page);
        const total = Number(data.total);
        if (page.length < CONFIGS_PAGE || (Number.isFinite(total) && all.length >= total)) break;
      }
      setConfigs(all);
    } catch (err: any) {
      setError(err.message || 'Impossible de charger');
    } finally {
      setLoading(false);
    }
  };

  const filterConfigurations = () => {
    let filtered = [...configs];

    if (statusFilter !== 'all') {
      filtered = filtered.filter(c => c.status === statusFilter);
    }

    if (searchTerm) {
      filtered = filtered.filter(c =>
        c.customer_email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.model_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.id.toString().includes(searchTerm)
      );
    }

    setFilteredConfigs(filtered);
  };

  // La liste ne renvoie pas toutes les colonnes : le détail complète la fiche (prix ajusté, note, livraison)
  const viewDetails = async (config: AdminConfiguration) => {
    setSelectedConfig(config);
    try {
      const res = await fetch(`/api/admin/configurations?id=${config.id}`, { credentials: 'include' });
      if (!res.ok) return;
      const data = await res.json();
      if (data.configuration) {
        setSelectedConfig((current) => (current && current.id === config.id ? { ...current, ...data.configuration } : current));
      }
    } catch {
      // Détail indisponible : la fiche garde les données de la liste
    }
  };

  const applyAdjustedPrice = (id: number, price: number, note: string) => {
    const patch = { price, price_adjusted: true, price_note: note };
    setConfigs((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    setSelectedConfig((current) => (current && current.id === id ? { ...current, ...patch } : current));
  };

  const updateStatus = async (id: number, newStatus: string) => {
    try {
      const res = await fetch('/backend/api/admin/update-configuration-status.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ id, status: newStatus }),
      });

      if (!res.ok) throw new Error('Erreur mise à jour');

      await loadConfigurations();

      if (selectedConfig && selectedConfig.id === id) {
        setSelectedConfig({ ...selectedConfig, status: newStatus });
      }

      toast.success('Statut mis à jour');
    } catch (err: any) {
      toast.error(err.message || 'Erreur');
    }
  };

  // Appelée depuis la fenêtre de confirmation (CreateOrderDialog)
  const createOrderFromConfig = async (configId: number) => {
    if (isCreatingOrder) return;

    setIsCreatingOrder(true);
    try {
      const res = await fetch('/api/admin/create-order-from-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ configuration_id: configId }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Erreur création');
      }

      toast.success(`Commande ${data.data.order_number} créée !`);
      setOrderConfirm(null);

      await loadConfigurations();
      setSelectedConfig(null);

      setTimeout(() => {
        window.dispatchEvent(new CustomEvent('navigate-dashboard', { detail: 'orders' }));
      }, 1500);
    } catch (err: any) {
      // Affichée dans la fenêtre de confirmation, qui reste ouverte
      setOrderError(err.message || 'Commande non créée');
    } finally {
      setIsCreatingOrder(false);
    }
  };

  const askCreateOrder = (config: AdminConfiguration) => {
    setOrderError(null);
    setOrderConfirm(config);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center space-y-4">
          <IconRefresh className="w-8 h-8 animate-spin mx-auto text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Chargement...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <Card className="border-destructive mx-4">
        <CardContent className="pt-6">
          <div className="space-y-4">
            <p className="text-sm text-destructive">{error}</p>
            <Button onClick={loadConfigurations} variant="outline" size="sm">
              <IconRefresh className="w-4 h-4 mr-2" />
              Réessayer
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      {/* Table Section */}
      <div className="flex flex-col gap-3 px-4 lg:px-6">
            {/* Toolbar - Stack sur mobile */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:flex-1 sm:gap-2">
                  <div className="relative flex-1 sm:max-w-sm">
                    <Input
                      placeholder="Rechercher ID, client, modèle..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="h-10 pr-10"
                    />
                    {searchTerm && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="absolute right-1 top-1 h-8 w-8"
                        onClick={() => setSearchTerm('')}
                      >
                        <IconX className="h-4 w-4" />
                      </Button>
                    )}
                  </div>

                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="h-10 w-full sm:w-[180px]">
                      <IconFilter className="h-4 w-4 mr-2 shrink-0" />
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Tous</SelectItem>
                      {Object.entries(STATUS_CONFIG).map(([key, { label }]) => (
                        <SelectItem key={key} value={key}>{label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" className="h-10 w-full sm:w-auto">
                      <IconLayoutColumns className="h-4 w-4 sm:mr-2" />
                      <span>Colonnes</span>
                      <IconChevronDown className="h-4 w-4 ml-auto sm:ml-2" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    {Object.entries(columnVisibility).map(([key, value]) => (
                      <DropdownMenuCheckboxItem
                        key={key}
                        className="capitalize"
                        checked={value}
                        onCheckedChange={(checked) =>
                          setColumnVisibility(prev => ({ ...prev, [key]: checked }))
                        }
                      >
                        {COLUMN_LABELS[key] ?? key}
                      </DropdownMenuCheckboxItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              {/* Table - Scroll horizontal sur mobile */}
              {filteredConfigs.length === 0 ? (
                <Card>
                  <CardContent className="py-12 text-center">
                    <h3 className="text-base sm:text-lg font-medium mb-1">Aucune configuration</h3>
                    <p className="text-sm text-muted-foreground">
                      {searchTerm || statusFilter !== 'all'
                        ? 'Aucun résultat'
                        : 'Aucune configuration'}
                    </p>
                  </CardContent>
                </Card>
              ) : (
                <div className="rounded-lg border overflow-hidden">
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader className="bg-muted/50">
                        <TableRow>
                          {columnVisibility.id && <TableHead className="w-[70px] font-semibold">ID</TableHead>}
                          {columnVisibility.name && <TableHead className="min-w-[140px] font-semibold">Nom</TableHead>}
                          {columnVisibility.client && <TableHead className="min-w-[180px] font-semibold">Client</TableHead>}
                          {columnVisibility.model && <TableHead className="min-w-[140px] font-semibold">Modèle</TableHead>}
                          {columnVisibility.price && <TableHead className="w-[90px] font-semibold">Prix</TableHead>}
                          {columnVisibility.status && <TableHead className="w-[110px] font-semibold">Statut</TableHead>}
                          {columnVisibility.date && <TableHead className="min-w-[100px] font-semibold">Date</TableHead>}
                          <TableHead className="text-right min-w-[180px] sticky right-0 bg-muted/50 font-semibold">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredConfigs.map((config) => {
                          const statusConfig = statusOf(config.status);

                          return (
                            <TableRow key={config.id} className="hover:bg-muted/30">
                              {columnVisibility.id && (
                                <TableCell className="font-mono font-medium text-xs">#{config.id}</TableCell>
                              )}
                              {columnVisibility.name && (
                                <TableCell className="text-sm font-medium">
                                  {config.name || `Configuration #${config.id}`}
                                </TableCell>
                              )}
                              {columnVisibility.client && (
                                <TableCell className="text-sm">
                                  <div className="max-w-[180px] truncate">{config.customer_email || '—'}</div>
                                </TableCell>
                              )}
                              {columnVisibility.model && (
                                <TableCell className="text-sm text-muted-foreground">
                                  {config.model_name || (config.model_id ? `M${config.model_id}` : '—')}
                                </TableCell>
                              )}
                              {columnVisibility.price && (
                                <TableCell className="font-semibold tabular-nums whitespace-nowrap">
                                  {formatPrice(Math.round(Number(config.price) || 0))}
                                  {asBool(config.price_adjusted) && (
                                    <Badge variant="secondary" className="ml-1.5 text-[10px]" title={config.price_note ?? 'Prix ajusté'}>
                                      ajusté
                                    </Badge>
                                  )}
                                </TableCell>
                              )}
                              {columnVisibility.status && (
                                <TableCell>
                                  <Badge variant={statusConfig.variant} className="text-xs">
                                    {statusConfig.label}
                                  </Badge>
                                </TableCell>
                              )}
                              {columnVisibility.date && (
                                <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                                  {formatDate(config.created_at)}
                                </TableCell>
                              )}
                              <TableCell className="text-right sticky right-0 bg-background">
                                <div className="flex items-center justify-end gap-1">
                                  <Button
                                    onClick={() => window.open(adminConfiguratorUrl(config, 'view'), '_blank')}
                                    variant="outline"
                                    size="sm"
                                    className="h-8 px-2 sm:px-3"
                                  >
                                    <IconBox className="h-4 w-4" />
                                    <span className="ml-1 hidden sm:inline">Voir 3D</span>
                                  </Button>
                                  <Button
                                    onClick={() => viewDetails(config)}
                                    variant="ghost"
                                    size="sm"
                                    className="h-8 px-2 sm:px-3"
                                  >
                                    <IconEye className="h-4 w-4" />
                                    <span className="ml-1 hidden sm:inline">Détails</span>
                                  </Button>
                                  {canCreateOrder(config.status) && (
                                    <Button
                                      onClick={() => askCreateOrder(config)}
                                      disabled={isCreatingOrder}
                                      size="sm"
                                      className="h-8 px-2 sm:px-3"
                                    >
                                      <IconPackage className="h-4 w-4" />
                                      <span className="ml-1 hidden sm:inline">{isCreatingOrder ? '...' : 'Créer'}</span>
                                    </Button>
                                  )}
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}

              {/* Results count */}
              <div className="text-xs sm:text-sm text-muted-foreground px-2">
                {filteredConfigs.length} résultat{filteredConfigs.length > 1 ? 's' : ''}
                {statusFilter !== 'all' || searchTerm ? ' trouvé' + (filteredConfigs.length > 1 ? 's' : '') : ''}
              </div>
      </div>

      {/* Details Sheet - Full screen sur mobile */}
      <Sheet open={!!selectedConfig} onOpenChange={(open) => !open && setSelectedConfig(null)}>
        <SheetContent className="w-full sm:max-w-2xl overflow-y-auto p-0">
          {selectedConfig && (
            <div className="flex flex-col h-full">
              <SheetHeader className="px-4 sm:px-6 py-4 sm:py-6 border-b">
                <SheetTitle className="text-lg sm:text-xl">{selectedConfig.name || `Config #${selectedConfig.id}`}</SheetTitle>
                <SheetDescription className="text-sm">Détails et gestion</SheetDescription>
              </SheetHeader>

              <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 sm:space-y-6">
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm sm:text-base">Visualisation</CardTitle>
                    <CardDescription className="text-xs sm:text-sm">Voir ou modifier la configuration</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    <Button
                      onClick={() => window.open(adminConfiguratorUrl(selectedConfig, 'view'), '_blank')}
                      variant="outline"
                      className="w-full h-10"
                    >
                      <IconEye className="w-4 h-4 mr-2" />
                      Voir en 3D (lecture seule)
                    </Button>
                    <Button
                      onClick={() => window.open(adminConfiguratorUrl(selectedConfig, 'edit'), '_blank')}
                      className="w-full h-10"
                    >
                      <IconEdit className="w-4 h-4 mr-2" />
                      Modifier la configuration
                    </Button>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-sm sm:text-base">Statut</CardTitle>
                      <Badge variant={statusOf(selectedConfig.status).variant}>
                        {statusOf(selectedConfig.status).label}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {isOrdered(selectedConfig.status) ? (
                      // Commandée : le statut suit la commande ; le changer rouvrirait la modification par le client
                      <p className="text-xs sm:text-sm text-muted-foreground">
                        Une commande existe pour ce meuble : son statut ne se change plus ici. Suivez-la dans l&apos;onglet
                        Commandes.
                      </p>
                    ) : (
                      <>
                        <div className="grid grid-cols-3 gap-2">
                          {MANUAL_STATUSES.map((key) => (
                            <Button
                              key={key}
                              onClick={() => updateStatus(selectedConfig.id, key)}
                              disabled={selectedConfig.status === key}
                              variant={selectedConfig.status === key ? 'default' : 'outline'}
                              size="sm"
                              className="text-xs sm:text-sm h-9"
                            >
                              {STATUS_CONFIG[key].label}
                            </Button>
                          ))}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {STATUS_CONFIG[selectedConfig.status || 'en_attente_validation']?.hint}
                        </p>
                      </>
                    )}
                  </CardContent>
                </Card>

                {canCreateOrder(selectedConfig.status) && (
                  <Card className="border-primary">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-sm sm:text-base">Créer la commande</CardTitle>
                      <CardDescription className="text-xs sm:text-sm">
                        Après accord du client, par exemple par téléphone
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <Button
                        onClick={() => askCreateOrder(selectedConfig)}
                        disabled={isCreatingOrder}
                        className="w-full h-10"
                      >
                        <IconPackage className="w-4 h-4 mr-2" />
                        {isCreatingOrder ? 'Création...' : 'Créer la commande'}
                      </Button>
                    </CardContent>
                  </Card>
                )}

                <ConfigPriceCard
                  config={selectedConfig}
                  onAdjusted={(price, note) => applyAdjustedPrice(selectedConfig.id, price, note)}
                />

                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm sm:text-base">Client</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs sm:text-sm">
                    <div><span className="font-medium">Nom:</span> {selectedConfig.customer_first_name} {selectedConfig.customer_last_name}</div>
                    <div><span className="font-medium">Email:</span> {selectedConfig.customer_email || 'N/A'}</div>
                    {selectedConfig.customer_phone && (
                      <div><span className="font-medium">Tél:</span> {selectedConfig.customer_phone}</div>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm sm:text-base">Configuration</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="text-xs sm:text-sm">
                      <p className="text-muted-foreground mb-1">Modèle</p>
                      <p className="font-medium">{selectedConfig.model_name || (selectedConfig.model_id ? `M${selectedConfig.model_id}` : '—')}</p>
                    </div>

                    {selectedConfig.prompt && (
                      <>
                        <Separator />
                        <div>
                          <Label className="text-xs uppercase text-muted-foreground mb-2 block">Prompt</Label>
                          <code className="text-xs font-mono bg-muted p-3 rounded-md block whitespace-pre-wrap break-words">
                            {selectedConfig.prompt}
                          </code>
                        </div>
                      </>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm sm:text-base">Fichiers</CardTitle>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-2">
                    <Button asChild variant="outline" size="sm" disabled={!selectedConfig.glb_url}>
                      {selectedConfig.glb_url ? (
                        <a href={selectedConfig.glb_url} target="_blank" rel="noopener noreferrer" className="text-xs sm:text-sm">
                          GLB (3D)
                        </a>
                      ) : (
                        <span className="text-xs sm:text-sm text-muted-foreground opacity-50">GLB (non généré)</span>
                      )}
                    </Button>
                    <Button asChild variant="outline" size="sm">
                      <a href={`/api/files/dxf?id=${selectedConfig.id}`} download className="text-xs sm:text-sm">
                        DXF {!selectedConfig.dxf_url && '(générique)'}
                      </a>
                    </Button>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <CreateOrderDialog
        config={orderConfirm}
        creating={isCreatingOrder}
        error={orderError}
        onCancel={() => setOrderConfirm(null)}
        onConfirm={(config) => createOrderFromConfig(config.id)}
      />
    </>
  );
}

// Confirmation avant de créer la commande d'une configuration (remplace la fenêtre « confirm » du navigateur)
function CreateOrderDialog({
  config,
  creating,
  error,
  onCancel,
  onConfirm,
}: {
  config: AdminConfiguration | null;
  creating: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: (config: AdminConfiguration) => void;
}) {
  const customer = config
    ? `${config.customer_first_name ?? ''} ${config.customer_last_name ?? ''}`.trim() || config.customer_email || 'client inconnu'
    : '';
  return (
    <Dialog open={!!config} onOpenChange={(open) => !open && !creating && onCancel()}>
      <DialogContent className="sm:max-w-md">
        {config && (
          <>
            <DialogHeader>
              <DialogTitle>Créer la commande ?</DialogTitle>
              <DialogDescription>
                {config.name || `Configuration #${config.id}`}, pour {customer}.
              </DialogDescription>
            </DialogHeader>
            <ul className="space-y-1.5 text-sm">
              <li>
                Prix du meuble : <span className="font-semibold tabular-nums">{formatPrice(Number(config.price) || 0)}</span>
                {asBool(config.price_includes_delivery) ? ', livraison comprise' : ', plus la livraison calculée par le serveur'}
              </li>
              <li>Adresse de livraison et de facturation : celle du compte client.</li>
              <li>La commande sera « En attente » : envoyez ensuite le lien de paiement depuis sa fiche.</li>
            </ul>
            {error && (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={onCancel} disabled={creating}>
                Annuler
              </Button>
              <Button type="button" onClick={() => onConfirm(config)} disabled={creating}>
                {creating ? <IconRefresh className="w-4 h-4 animate-spin" /> : <IconPackage className="w-4 h-4" />}
                Créer la commande
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

// Prix d'une configuration : prix enregistré (payé par le client), ajustement éventuel, livraison incluse ou non,
// et estimation actuelle de la grille quand elle diffère
function ConfigPriceCard({ config, onAdjusted }: { config: AdminConfiguration; onAdjusted: (price: number, note: string) => void }) {
  const [estimate, setEstimate] = useState<AdminPriceEstimate | null>(null);
  const [estimateError, setEstimateError] = useState<string | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogKey, setDialogKey] = useState(0);

  const recorded = Number(config.price) || 0;
  const adjusted = asBool(config.price_adjusted);
  const includesDelivery = asBool(config.price_includes_delivery);
  const configData = parseConfigData(config.config_string);
  const estimable = isEstimable(configData);
  const configKey = config.config_string ?? '';

  useEffect(() => {
    setEstimate(null);
    setEstimateError(null);
    const data = parseConfigData(configKey);
    if (!isEstimable(data)) return;
    const controller = new AbortController();
    setEstimating(true);
    pricingAdminApi
      .estimate(data, controller.signal)
      .then(setEstimate)
      .catch((err) => {
        if (!controller.signal.aborted) setEstimateError(pricingErrorMessage(err, 'Estimation impossible'));
      })
      .finally(() => {
        if (!controller.signal.aborted) setEstimating(false);
      });
    return () => controller.abort();
  }, [configKey]);

  // Ancienne configuration : son prix contient la livraison, on compare à prix + livraison
  const comparable = estimate ? estimate.price + (includesDelivery ? estimate.delivery ?? 0 : 0) : null;
  const differs = comparable !== null && Math.abs(comparable - recorded) >= 1;

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-sm sm:text-base">Prix</CardTitle>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setDialogKey((k) => k + 1);
              setDialogOpen(true);
            }}
          >
            <IconCurrencyEuro className="w-4 h-4" />
            Ajuster le prix
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 text-xs sm:text-sm">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="text-2xl font-semibold tabular-nums">{formatPrice(recorded)}</span>
          <span className="text-muted-foreground">prix enregistré, payé par le client</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {adjusted && <Badge variant="secondary">Prix ajusté</Badge>}
          {includesDelivery ? (
            <Badge variant="outline" title="Configuration enregistrée avant la séparation des frais de livraison">
              Livraison incluse dans ce prix
            </Badge>
          ) : (
            <Badge variant="outline">Livraison facturée à part</Badge>
          )}
        </div>
        {adjusted && config.price_note && (
          <p className="rounded-md border bg-muted/40 p-2 text-xs">
            <span className="font-medium">Note : </span>
            {config.price_note}
          </p>
        )}

        <Separator />

        {!estimable ? (
          <p className="text-xs text-muted-foreground">
            Pas de configuration 3D exploitable : impossible de la comparer à la grille actuelle.
          </p>
        ) : estimating ? (
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <IconRefresh className="w-3 h-3 animate-spin" />
            Estimation avec la grille actuelle...
          </p>
        ) : estimateError ? (
          <p className="text-xs text-destructive" role="alert">
            Estimation actuelle indisponible : {estimateError}
          </p>
        ) : estimate && differs ? (
          <div className="space-y-1 rounded-md border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
            <p>
              Avec la grille actuelle, ce meuble serait estimé{' '}
              <span className="font-semibold tabular-nums">{formatPrice(estimate.price)}</span> (fourchette{' '}
              {formatPrice(estimate.low)} – {formatPrice(estimate.high)})
              {estimate.delivery !== null && <> + livraison {formatPrice(estimate.delivery)}</>}.
            </p>
            <p>
              {adjusted
                ? 'Le prix ajusté reste celui du devis.'
                : 'Le devis garde son prix tant que le client ne le modifie pas, ou que vous ne l’ajustez pas.'}
            </p>
          </div>
        ) : estimate ? (
          <p className="text-xs text-muted-foreground">Conforme à la grille actuelle.</p>
        ) : null}
      </CardContent>

      <AdjustPriceDialog
        key={dialogKey}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        config={config}
        suggestion={estimate ? estimate.price + (includesDelivery ? estimate.delivery ?? 0 : 0) : null}
        onSaved={(price, note) => {
          setDialogOpen(false);
          onAdjusted(price, note);
        }}
      />
    </Card>
  );
}

const PRICE_MAX = 100000;
const NOTE_MAX = 500;

function AdjustPriceDialog({
  open,
  onOpenChange,
  config,
  suggestion,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  config: AdminConfiguration;
  // Estimation actuelle, proposée en un clic
  suggestion: number | null;
  onSaved: (price: number, note: string) => void;
}) {
  const id = useId();
  const [price, setPrice] = useState(String(Number(config.price) || 0));
  const [note, setNote] = useState(asBool(config.price_adjusted) ? config.price_note ?? '' : '');
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const value = Number(price.trim().replace(',', '.'));
  const priceError =
    price.trim() === '' || !Number.isFinite(value)
      ? 'Indiquez un prix.'
      : value < 0
        ? 'Le prix ne peut pas être négatif.'
        : value > PRICE_MAX
          ? `${formatPrice(PRICE_MAX)} au maximum.`
          : null;
  const noteError = note.trim().length < 3 ? 'Indiquez la raison (remise, geste commercial, devis validé par téléphone...).' : null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setShowErrors(true);
    if (priceError || noteError) return;
    setSaving(true);
    setServerError(null);
    try {
      const saved = await pricingAdminApi.adjustConfigurationPrice(config.id, Math.round(value * 100) / 100, note.trim());
      toast.success(`Prix du devis #${config.id} : ${formatPrice(saved)}`);
      onSaved(saved, note.trim());
    } catch (err) {
      setServerError(pricingErrorMessage(err, 'Prix non enregistré'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Ajuster le prix du devis #{config.id}</DialogTitle>
          <DialogDescription>
            Le client paiera ce prix au lieu de l&apos;estimation. S&apos;il modifie ensuite sa configuration, le prix est
            recalculé avec la grille et l&apos;ajustement est perdu.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4" noValidate>
          {config.status === 'en_commande' && (
            <p className="rounded-md border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900">
              Une commande existe déjà pour ce devis : son montant ne change pas.
            </p>
          )}
          <div className="space-y-2">
            <Label htmlFor={`${id}-price`}>Nouveau prix TTC</Label>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-40">
                <Input
                  id={`${id}-price`}
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={PRICE_MAX}
                  step={0.01}
                  value={price}
                  autoFocus
                  onChange={(e) => setPrice(e.target.value)}
                  aria-invalid={showErrors && priceError ? true : undefined}
                  aria-describedby={showErrors && priceError ? `${id}-price-error` : undefined}
                  className="pr-7"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">€</span>
              </div>
              {suggestion !== null && (
                <Button type="button" variant="ghost" size="sm" onClick={() => setPrice(String(suggestion))}>
                  Reprendre l&apos;estimation ({formatPrice(suggestion)})
                </Button>
              )}
            </div>
            {showErrors && priceError && (
              <p id={`${id}-price-error`} className="text-xs text-destructive">
                {priceError}
              </p>
            )}
            {asBool(config.price_includes_delivery) && (
              <p className="text-[11px] text-muted-foreground">
                Ancienne configuration : ce prix comprend la livraison, aucun frais ne s&apos;y ajoutera au panier.
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${id}-note`}>Raison de l&apos;ajustement</Label>
            <Textarea
              id={`${id}-note`}
              value={note}
              maxLength={NOTE_MAX}
              rows={3}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ex : remise de 5 % accordée par téléphone"
              aria-invalid={showErrors && noteError ? true : undefined}
              aria-describedby={`${id}-note-help`}
            />
            <p id={`${id}-note-help`} className={showErrors && noteError ? 'text-xs text-destructive' : 'text-[11px] text-muted-foreground'}>
              {showErrors && noteError ? noteError : 'Gardée avec le devis, pour mémoire.'}
            </p>
          </div>
          {serverError && (
            <p className="text-xs text-destructive" role="alert">
              {serverError}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
              Annuler
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <IconRefresh className="w-4 h-4 animate-spin" />}
              Enregistrer le prix
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default DashboardConfigs;

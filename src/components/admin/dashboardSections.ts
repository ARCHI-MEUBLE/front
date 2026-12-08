// Sections du tableau de bord admin, adresses qui y mènent, et pastilles de notifications de la barre latérale

export const DASHBOARD_SECTIONS = [
  'models',
  'catalogue',
  'facades',
  'orders',
  'payments',
  'invoices',
  'leads',
  'appointments',
  'calendar',
  'avis',
  'pricing',
  'samples',
  'handles',
  'realisations',
  'advice',
  'password',
] as const;

export type DashboardSection = (typeof DASHBOARD_SECTIONS)[number];

// Titre de l'en-tête de chaque section (aussi celui des notifications qui s'y rapportent)
export const SECTION_TITLES: Record<DashboardSection, { title: string; description: string }> = {
  models: { title: 'Modèles de meubles', description: 'Gérer le catalogue de modèles' },
  orders: { title: 'Gestion des commandes', description: 'Commandes et configurations des clients, avec leur vue 3D' },
  payments: { title: 'Paiements', description: 'Historique et gestion des paiements' },
  invoices: { title: 'Facturation', description: 'Mentions légales des factures et registre des factures émises' },
  leads: { title: 'Demandes de devis', description: 'Demandes de devis reçues, devis envoyés et réponses des clients, messages de contact' },
  appointments: { title: 'Demandes de rendez-vous', description: 'Nouvelles demandes de rendez-vous' },
  calendar: { title: 'Calendrier', description: 'Planning des rendez-vous' },
  avis: { title: 'Avis clients', description: 'Gérer les avis et témoignages' },
  pricing: { title: 'Prix & livraison', description: 'Grille du meuble sur mesure, matières, livraison et acompte' },
  catalogue: { title: 'Catalogue & pièces', description: 'Gérez les articles et accessoires' },
  facades: { title: 'Façades', description: 'Matériaux, dimensions et tarification des façades sur mesure' },
  samples: { title: 'Matériaux & couleurs', description: 'Matières, couleurs, prix au m² et prix des échantillons' },
  handles: { title: 'Modèles de poignées', description: 'Poignées proposées dans le configurateur, étape Finitions' },
  realisations: { title: 'Réalisations', description: 'Gérer les photos et détails des projets réels' },
  advice: { title: 'Conseils', description: 'Articles de conseils du site, avec texte et images, à publier quand vous voulez' },
  password: { title: 'Paramètres', description: 'Modifier le mot de passe' },
};

// « Gestion des commandes » réunit les commandes et les configurations des clients, en deux onglets
export type OrdersTab = 'orders' | 'configurations';

// Section, ou ancienne section « Configurations clients » (?section=configs, ?tab=configurations du configurateur),
// devenue l'onglet Configurations de « Gestion des commandes »
export type DashboardTarget = DashboardSection | 'configs';

export function resolveDashboardTarget(target: string): { section: DashboardSection; ordersTab?: OrdersTab } | null {
  if (target === 'configs' || target === 'configurations') return { section: 'orders', ordersTab: 'configurations' };
  if (!(DASHBOARD_SECTIONS as readonly string[]).includes(target)) return null;
  const section = target as DashboardSection;
  return section === 'orders' ? { section, ordersTab: 'orders' } : { section };
}

// Section et onglet lus dans l'adresse du tableau de bord : ?section=leads, ?section=orders&tab=configurations,
// ?tab=configurations (retour du configurateur), ?section=configs (ancienne adresse). Sans rien : Gestion des commandes.
export function dashboardLocation(query: { section?: unknown; tab?: unknown }): { section: DashboardSection; ordersTab: OrdersTab } {
  const tab: OrdersTab = query.tab === 'configurations' ? 'configurations' : 'orders';
  const resolved = typeof query.section === 'string' ? resolveDashboardTarget(query.section) : null;
  if (!resolved) return { section: 'orders', ordersTab: tab };
  return { section: resolved.section, ordersTab: resolved.ordersTab === 'configurations' ? 'configurations' : tab };
}

// Adresse d'une section, pour que le rechargement et le bouton Retour du navigateur y ramènent
export function dashboardSearch(section: DashboardSection, ordersTab: OrdersTab): string {
  const params = new URLSearchParams({ section });
  if (section === 'orders' && ordersTab === 'configurations') params.set('tab', 'configurations');
  return `?${params}`;
}

// Notification de l'admin (table admin_notifications du back)
export interface AdminNotification {
  id: number;
  type: string;
  message: string;
  related_id?: number | null;
  is_read: boolean;
  created_at: string;
}

// Où se traite chaque type de notification émis par le back ; les autres types ne comptent que dans la cloche
const SECTION_BY_NOTIFICATION_TYPE: Record<string, DashboardSection> = {
  new_quote_request: 'leads',
  quote_change_requested: 'leads',
  quote_declined: 'leads',
  new_contact_request: 'leads',
  // Devis accepté : la commande est créée, la suite (paiement, fabrication) se fait dans les commandes
  quote_accepted: 'orders',
  new_order: 'orders',
  order: 'orders',
  sample_order: 'orders',
  order_update: 'orders',
  payment: 'payments',
  calendly_phone: 'appointments',
  calendly_video: 'appointments',
};

export function notificationSection(type: string): DashboardSection | null {
  return SECTION_BY_NOTIFICATION_TYPE[type] ?? null;
}

export function countNotificationsBySection(notifications: readonly AdminNotification[]): Partial<Record<DashboardSection, number>> {
  const counts: Partial<Record<DashboardSection, number>> = {};
  for (const notification of notifications) {
    if (notification.is_read === true) continue;
    const section = notificationSection(notification.type);
    if (section) counts[section] = (counts[section] ?? 0) + 1;
  }
  return counts;
}

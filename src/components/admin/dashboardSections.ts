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
  'password',
] as const;

export type DashboardSection = (typeof DASHBOARD_SECTIONS)[number];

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

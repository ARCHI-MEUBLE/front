import type { DashboardTarget } from '@/components/admin/dashboardSections';

// Change de section dans le tableau de bord admin (écouté par pages/admin/dashboard.tsx) ; « configs » ouvre l'onglet
// Configurations de Gestion des commandes
export function goToSection(section: DashboardTarget): void {
  window.dispatchEvent(new CustomEvent('navigate-dashboard', { detail: section }));
}

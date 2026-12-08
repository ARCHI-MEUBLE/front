import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { SidebarProvider } from '@/components/ui/sidebar';
import { AdminSidebar } from './AdminSidebar';
import {
  countNotificationsBySection,
  dashboardLocation,
  dashboardSearch,
  resolveDashboardTarget,
  type AdminNotification,
} from './dashboardSections';

beforeAll(() => {
  // jsdom n'a pas matchMedia (useIsMobile de la barre latérale)
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
});

const notification = (id: number, type: string, isRead = false): AdminNotification => ({
  id,
  type,
  message: `Notification ${id}`,
  related_id: null,
  is_read: isRead,
  created_at: '2026-12-01 10:00:00',
});

describe('dashboardSections', () => {
  it('counts unread notifications in the section where they are handled', () => {
    const counts = countNotificationsBySection([
      notification(1, 'new_quote_request'),
      notification(2, 'quote_change_requested'),
      notification(3, 'new_contact_request'),
      notification(4, 'quote_accepted'),
      notification(5, 'new_order'),
      notification(6, 'payment'),
      notification(7, 'calendly_video'),
      notification(8, 'calendly_phone', true),
      notification(9, 'system'),
    ]);
    expect(counts).toEqual({ leads: 3, orders: 2, payments: 1, appointments: 1 });
  });

  it('sends the former customer configurations page to the Configurations tab of order management', () => {
    expect(resolveDashboardTarget('configs')).toEqual({ section: 'orders', ordersTab: 'configurations' });
    expect(resolveDashboardTarget('orders')).toEqual({ section: 'orders', ordersTab: 'orders' });
    expect(resolveDashboardTarget('leads')).toEqual({ section: 'leads' });
    expect(resolveDashboardTarget('advice')).toEqual({ section: 'advice' });
    expect(resolveDashboardTarget('inconnue')).toBeNull();
  });

  it('keeps the section and the orders tab in the address, and reads every former address back', () => {
    expect(dashboardSearch('leads', 'orders')).toBe('?section=leads');
    expect(dashboardSearch('orders', 'orders')).toBe('?section=orders');
    expect(dashboardSearch('orders', 'configurations')).toBe('?section=orders&tab=configurations');
    expect(dashboardLocation({ section: 'leads' })).toEqual({ section: 'leads', ordersTab: 'orders' });
    expect(dashboardLocation({ section: 'orders', tab: 'configurations' })).toEqual({ section: 'orders', ordersTab: 'configurations' });
    expect(dashboardLocation({ section: 'configs' })).toEqual({ section: 'orders', ordersTab: 'configurations' });
    expect(dashboardLocation({ tab: 'configurations' })).toEqual({ section: 'orders', ordersTab: 'configurations' });
    expect(dashboardLocation({})).toEqual({ section: 'orders', ordersTab: 'orders' });
    expect(dashboardLocation({ section: 'inconnue' })).toEqual({ section: 'orders', ordersTab: 'orders' });
  });
});

describe('AdminSidebar', () => {
  const renderSidebar = (props: Partial<React.ComponentProps<typeof AdminSidebar>> = {}) => {
    const onSelect = vi.fn();
    render(
      <SidebarProvider>
        <AdminSidebar selectedSection="orders" onSelect={onSelect} onLogout={vi.fn()} {...props} />
      </SidebarProvider>
    );
    return { onSelect };
  };

  it('groups the sections in three drop-down categories, the current one open', () => {
    renderSidebar();
    const gestion = screen.getByRole('button', { name: 'Gestion' });
    const commandes = screen.getByRole('button', { name: 'Commandes' });
    const organisation = screen.getByRole('button', { name: 'Organisation' });
    expect(gestion).toHaveAttribute('aria-expanded', 'false');
    expect(commandes).toHaveAttribute('aria-expanded', 'true');
    expect(organisation).toHaveAttribute('aria-expanded', 'false');

    const ordersList = document.getElementById(commandes.getAttribute('aria-controls')!)!;
    expect(within(ordersList).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Demandes de devis',
      'Gestion des commandes',
      'Paiements',
      'Facturation',
    ]);
    expect(within(ordersList).getByRole('button', { name: 'Gestion des commandes' })).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByRole('button', { name: 'Configurations clients' })).toBeNull();

    fireEvent.click(gestion);
    expect(gestion).toHaveAttribute('aria-expanded', 'true');
    const gestionList = document.getElementById(gestion.getAttribute('aria-controls')!)!;
    expect(within(gestionList).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Prix & livraison',
      'Modèles',
      'Catalogue & pièces',
      'Façades',
      'Poignées',
      'Matériaux & couleurs',
    ]);
  });

  it('shows the unread count next to the category and next to each section', () => {
    const { onSelect } = renderSidebar({ badges: { leads: 2, orders: 1, appointments: 3 } });
    expect(screen.getByRole('button', { name: 'Commandes, 3 notifications non lues' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Demandes de devis, 2 notifications non lues' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gestion des commandes, 1 notification non lue' })).toBeInTheDocument();
    // Catégorie repliée : sa pastille reste visible
    expect(screen.getByRole('button', { name: 'Organisation, 3 notifications non lues' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('button', { name: 'Gestion' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Paiements' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Demandes de devis/ }));
    expect(onSelect).toHaveBeenCalledWith('leads');
  });

  it('puts customer reviews, projects and advice articles in a Site category, settings alone at the bottom', () => {
    const { onSelect } = renderSidebar({ selectedSection: 'avis' });
    const site = screen.getByRole('button', { name: 'Site' });
    expect(site).toHaveAttribute('aria-expanded', 'true');
    const siteList = document.getElementById(site.getAttribute('aria-controls')!)!;
    expect(within(siteList).getAllByRole('button').map((b) => b.textContent)).toEqual(['Avis clients', 'Réalisations', 'Conseils']);
    expect(screen.getAllByRole('button', { name: 'Avis clients' })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Paramètres' }));
    expect(onSelect).toHaveBeenCalledWith('password');
  });
});

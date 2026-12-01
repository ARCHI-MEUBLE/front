import { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import type { GetServerSideProps } from 'next';
import toast, { Toaster } from 'react-hot-toast';
import { AdminSidebar } from '@/components/admin/AdminSidebar';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { DashboardModels } from '@/components/admin/DashboardModels';
import { DashboardCatalogue } from '@/components/admin/DashboardCatalogue';
import { DashboardOrderManagement } from '@/components/admin/DashboardOrderManagement';
import DashboardPayments from '@/components/admin/DashboardPayments';
import { DashboardInvoices } from '@/components/admin/DashboardInvoices';
import { DashboardAppointments } from '@/components/admin/DashboardAppointments';
import { DashboardLeads } from '@/components/admin/DashboardLeads';
import { DashboardCalendar } from '@/components/admin/DashboardCalendar';
import { DashboardAvis } from '@/components/admin/DashboardAvis';
import { DashboardPassword } from '@/components/admin/DashboardPassword';
import { DashboardPricingCombined } from '@/components/admin/DashboardPricingCombined';
import { DashboardSamples } from '@/components/admin/DashboardSamples';
import { DashboardHandles } from '@/components/admin/DashboardHandles';
import { DashboardRealisations } from '@/components/admin/DashboardRealisations';
import { DashboardFacades } from '@/components/admin/DashboardFacades';
import {
  countNotificationsBySection,
  notificationSection,
  resolveDashboardTarget,
  type AdminNotification,
  type DashboardSection,
  type OrdersTab,
} from '@/components/admin/dashboardSections';
import { verifyAdminSession } from '@/lib/adminAuth';
import { adminUrl } from '@/lib/adminPath';
import { serverAdminUrl } from '@/lib/adminPathServer';
import NotificationsModal from '@/components/admin/NotificationsModal';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';

export const getServerSideProps: GetServerSideProps = async ({ req, res }) => {
  if (!(await verifyAdminSession(req, res))) {
    return {
      redirect: {
        destination: serverAdminUrl('/login'),
        permanent: false,
      },
    };
  }

  return { props: {} };
};

const sectionTitles: Record<DashboardSection, { title: string; description: string }> = {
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
  password: { title: 'Paramètres', description: 'Modifier le mot de passe' },
};

export default function AdminDashboardPage() {
  const router = useRouter();
  const [selectedSection, setSelectedSection] = useState<DashboardSection>('orders');
  const [ordersTab, setOrdersTab] = useState<OrdersTab>('orders');
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  // Notifications non lues (les 50 plus récentes, limite du back) : pastilles de la barre latérale
  const [unreadNotifications, setUnreadNotifications] = useState<AdminNotification[]>([]);
  const unreadRef = useRef<AdminNotification[]>([]);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const lastNotificationIdRef = useRef<number>(0);
  const [adminInfo, setAdminInfo] = useState<{ email: string; name: string } | null>(null);
  const [linkedRequestId, setLinkedRequestId] = useState<number | null>(null);

  const setUnread = useCallback((notifications: AdminNotification[]) => {
    unreadRef.current = notifications;
    setUnreadNotifications(notifications);
  }, []);

  const refreshUnread = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/notifications?unread=true', {
        credentials: 'include',
      });
      if (!res.ok) return;
      const data = await res.json();
      setUnreadCount(data.unread_count || 0);
      setUnread(Array.isArray(data.notifications) ? data.notifications : []);
    } catch {
      // ignorer
    }
  }, [setUnread]);

  // Section ouverte par l'admin : ses notifications sont vues, sa pastille disparaît
  const markSectionRead = useCallback(
    async (section: DashboardSection) => {
      const ids = unreadRef.current.filter((n) => notificationSection(n.type) === section).map((n) => n.id);
      if (ids.length === 0) return;
      setUnread(unreadRef.current.filter((n) => !ids.includes(n.id)));
      setUnreadCount((count) => Math.max(0, count - ids.length));
      await Promise.allSettled(
        ids.map((id) =>
          fetch('/api/admin/notifications', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ notification_id: id, mark_as_read: true }),
          })
        )
      );
      refreshUnread();
    },
    [refreshUnread, setUnread]
  );

  // Section demandée par un clic, un bouton d'une autre section ou une adresse (« configs » : onglet Configurations)
  const navigateTo = useCallback(
    (target: string) => {
      const resolved = resolveDashboardTarget(target);
      if (!resolved) return;
      setSelectedSection(resolved.section);
      if (resolved.ordersTab) setOrdersTab(resolved.ordersTab);
      markSectionRead(resolved.section);
    },
    [markSectionRead]
  );

  // Lien des e-mails envoyés au chef (« …/dashboard?section=leads&request=12 ») : ouvre directement la demande.
  // Retour du configurateur (« ?tab=configurations ») : onglet Configurations de Gestion des commandes.
  useEffect(() => {
    if (!router.isReady) return;
    const { section, request, tab } = router.query;
    const target = typeof section === 'string' ? section : tab === 'configurations' ? 'configs' : null;
    const resolved = target ? resolveDashboardTarget(target) : null;
    if (resolved) {
      setSelectedSection(resolved.section);
      if (resolved.ordersTab) setOrdersTab(resolved.ordersTab);
    }
    if (typeof request === 'string' && /^\d+$/.test(request)) setLinkedRequestId(Number(request));
  }, [router.isReady, router.query]);

  // Navigation demandée depuis une autre section (goToSection, bouton « Voir la commande »…)
  useEffect(() => {
    const handleNavigate = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (typeof detail === 'string') navigateTo(detail);
    };
    window.addEventListener('navigate-dashboard', handleNavigate);
    return () => window.removeEventListener('navigate-dashboard', handleNavigate);
  }, [navigateTo]);

  // overflow-x: hidden sur html/body (globals.css) fait de body une zone de défilement et casse position: sticky.
  // Cette classe le remplace par overflow-x: clip (voir styles/configurator.css) pour que les cadres restent collés à l'écran.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('configurator-sticky');
    return () => root.classList.remove('configurator-sticky');
  }, []);

  useEffect(() => {
    // Charger les infos de l'admin connecté
    const loadAdminInfo = async () => {
      try {
        const res = await fetch('/api/admin/session', {
          credentials: 'include',
        });
        if (res.ok) {
          const data = await res.json();
          if (data.admin) {
            setAdminInfo({
              email: data.admin.email || 'admin@archimeuble.com',
              name: data.admin.username || 'Admin',
            });
          }
        }
      } catch {
        // Ignorer les erreurs
      }
    };
    loadAdminInfo();

    // Charger les notifications non lues
    refreshUnread();

    // Polling pour les nouvelles notifications (toutes les 30 secondes)
    const pollNotifications = async () => {
      try {
        const res = await fetch('/api/admin/notifications?limit=5', {
          credentials: 'include',
        });
        if (!res.ok) return;
        const data = await res.json();

        if (data.notifications && data.notifications.length > 0) {
          const latestNotif: AdminNotification = data.notifications[0];

          if (latestNotif.id > lastNotificationIdRef.current) {
            lastNotificationIdRef.current = latestNotif.id;

            const section = notificationSection(latestNotif.type);
            toast.success(`${section ? sectionTitles[section].title : 'Nouvelle notification'}\n${latestNotif.message}`, {
              duration: 5000,
              position: 'bottom-right',
            });

            refreshUnread();
          }
        }
      } catch {
        // ignorer
      }
    };

    const initLastNotification = async () => {
      try {
        const res = await fetch('/api/admin/notifications?limit=1', {
          credentials: 'include',
        });
        if (!res.ok) return;
        const data = await res.json();
        if (data.notifications && data.notifications.length > 0) {
          lastNotificationIdRef.current = data.notifications[0].id;
        }
      } catch {
        // ignorer
      }
    };

    initLastNotification();
    const intervalId = setInterval(pollNotifications, 30000);

    return () => {
      clearInterval(intervalId);
    };
  }, [refreshUnread]);

  const badges = useMemo(() => countNotificationsBySection(unreadNotifications), [unreadNotifications]);

  const handleLogout = async () => {
    if (isLoggingOut) return;

    setIsLoggingOut(true);
    try {
      const response = await fetch('/api/admin/logout', { method: 'POST' });
      if (!response.ok) throw new Error('Déconnexion impossible');
      await router.push(adminUrl('/login'));
    } catch (error) {
      console.error(error);
      toast.error('Erreur lors de la déconnexion');
    } finally {
      setIsLoggingOut(false);
    }
  };

  const currentSection = sectionTitles[selectedSection];

  return (
    <>
      <Head>
        <title>ArchiMeuble — {currentSection.title}</title>
      </Head>

      <SidebarProvider
        style={
          {
            // 19rem : « Gestion des commandes » tient avec une pastille à deux chiffres
            "--sidebar-width": "19rem",
          } as React.CSSProperties
        }
      >
        <AdminSidebar
          selectedSection={selectedSection}
          onSelect={navigateTo}
          onLogout={handleLogout}
          adminEmail={adminInfo?.email}
          adminName={adminInfo?.name}
          badges={badges}
          variant="inset"
        />
        <SidebarInset>
          <AdminHeader
            title={currentSection.title}
            description={currentSection.description}
            onNotificationsClick={() => setIsNotifOpen(true)}
            onHomeClick={() => router.push('/')}
            unreadCount={unreadCount}
          />
          <div className="flex flex-1 flex-col">
            <div className="@container/main flex flex-1 flex-col gap-2">
              <div className="flex flex-col gap-4 py-4 md:gap-6 md:py-6">
                {selectedSection === 'models' && <DashboardModels />}
                {selectedSection === 'catalogue' && <DashboardCatalogue />}
                {selectedSection === 'facades' && <DashboardFacades />}
                {selectedSection === 'orders' && <DashboardOrderManagement tab={ordersTab} onTabChange={setOrdersTab} />}
                {selectedSection === 'payments' && <DashboardPayments />}
                {selectedSection === 'invoices' && <DashboardInvoices />}
                {selectedSection === 'leads' && <DashboardLeads initialRequestId={linkedRequestId} />}
                {selectedSection === 'appointments' && <DashboardAppointments />}
                {selectedSection === 'calendar' && <DashboardCalendar />}
                {selectedSection === 'avis' && <DashboardAvis />}
                {selectedSection === 'pricing' && <DashboardPricingCombined />}
                {selectedSection === 'samples' && <DashboardSamples />}
                {selectedSection === 'handles' && <DashboardHandles />}
                {selectedSection === 'realisations' && <DashboardRealisations />}
                {selectedSection === 'password' && <DashboardPassword />}
              </div>
            </div>
          </div>
        </SidebarInset>
      </SidebarProvider>

      <NotificationsModal
        isOpen={isNotifOpen}
        onClose={() => setIsNotifOpen(false)}
        onUnreadCountChange={(c) => {
          setUnreadCount(c);
          // Notifications lues dans la fenêtre : les pastilles suivent
          refreshUnread();
        }}
      />
      <Toaster />
    </>
  );
}

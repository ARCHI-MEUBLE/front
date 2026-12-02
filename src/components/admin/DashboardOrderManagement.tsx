"use client"

import { IconBox, IconShoppingCart } from '@tabler/icons-react';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { AdminTabsList, AdminTabsTrigger } from '@/components/admin/AdminTabs';
import { DashboardOrders } from '@/components/admin/DashboardOrders';
import { DashboardConfigs } from '@/components/admin/DashboardConfigs';
import type { OrdersTab } from '@/components/admin/dashboardSections';

// Gestion des commandes : les commandes, et les configurations des clients (vue 3D en lecture seule, d'où l'admin
// peut passer en modification, prix ajusté, statut). Les meubles d'une commande s'ouvrent aussi en 3D depuis sa fiche.
export function DashboardOrderManagement({ tab, onTabChange }: { tab: OrdersTab; onTabChange: (tab: OrdersTab) => void }) {
  return (
    <Tabs value={tab} onValueChange={(value) => onTabChange(value as OrdersTab)} className="w-full gap-4 md:gap-6">
      <div className="px-4 lg:px-6">
        <AdminTabsList className="grid grid-cols-1 sm:grid-cols-2">
          <AdminTabsTrigger value="orders" size="section" icon={<IconShoppingCart />} hint="Commandes passées, paiement et suivi">
            Commandes
          </AdminTabsTrigger>
          <AdminTabsTrigger value="configurations" size="section" icon={<IconBox />} hint="Meubles configurés par les clients, en 3D">
            Configurations clients
          </AdminTabsTrigger>
        </AdminTabsList>
      </div>
      <TabsContent value="orders" className="flex flex-col gap-4 md:gap-6">
        <DashboardOrders />
      </TabsContent>
      <TabsContent value="configurations" className="flex flex-col gap-4 md:gap-6">
        <DashboardConfigs />
      </TabsContent>
    </Tabs>
  );
}

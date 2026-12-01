"use client"

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DashboardOrders } from '@/components/admin/DashboardOrders';
import { DashboardConfigs } from '@/components/admin/DashboardConfigs';
import type { OrdersTab } from '@/components/admin/dashboardSections';

// Gestion des commandes : les commandes, et les configurations des clients (vue 3D en lecture seule, d'où l'admin
// peut passer en modification, prix ajusté, statut). Les meubles d'une commande s'ouvrent aussi en 3D depuis sa fiche.
export function DashboardOrderManagement({ tab, onTabChange }: { tab: OrdersTab; onTabChange: (tab: OrdersTab) => void }) {
  return (
    <Tabs value={tab} onValueChange={(value) => onTabChange(value as OrdersTab)} className="w-full gap-4 md:gap-6">
      <div className="px-4 lg:px-6">
        <TabsList className="grid w-full grid-cols-2 gap-2 bg-muted/50 p-2 h-auto">
          <TabsTrigger value="orders" className="font-medium data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
            Commandes
          </TabsTrigger>
          <TabsTrigger value="configurations" className="font-medium data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
            Configurations clients
          </TabsTrigger>
        </TabsList>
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

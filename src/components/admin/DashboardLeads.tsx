"use client"

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { RequestsBoard } from '@/components/admin/requests/RequestsBoard';
import { ContactRequestsPanel } from '@/components/admin/leads/ContactRequestsPanel';

// Demandes de devis (configurateur et formulaire), traitées jusqu'à la commande : devis, messages, refus ;
// et messages du formulaire de contact
export function DashboardLeads({ initialRequestId = null }: { initialRequestId?: number | null }) {
  return (
    <Tabs defaultValue="quotes" className="w-full px-4 lg:px-6">
      <TabsList className="mb-6 grid w-full grid-cols-2 gap-2 bg-muted/50 p-2">
        <TabsTrigger value="quotes" className="font-medium data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
          Demandes de devis
        </TabsTrigger>
        <TabsTrigger value="contact" className="font-medium data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
          Messages de contact
        </TabsTrigger>
      </TabsList>
      <TabsContent value="quotes">
        <RequestsBoard initialRequestId={initialRequestId} />
      </TabsContent>
      <TabsContent value="contact">
        <ContactRequestsPanel />
      </TabsContent>
    </Tabs>
  );
}

"use client"

import { Tabs, TabsContent } from '@/components/ui/tabs';
import { AdminTabsList, AdminTabsTrigger } from '@/components/admin/AdminTabs';
import { RequestsBoard } from '@/components/admin/requests/RequestsBoard';
import { ContactRequestsPanel } from '@/components/admin/leads/ContactRequestsPanel';
import { FileText, Mail } from 'lucide-react';

// Demandes de devis (configurateur et formulaire), traitées jusqu'à la commande : devis, messages, refus ;
// et messages du formulaire de contact
export function DashboardLeads({ initialRequestId = null }: { initialRequestId?: number | null }) {
  return (
    <Tabs defaultValue="quotes" className="w-full px-4 lg:px-6">
      <AdminTabsList className="mb-6 grid grid-cols-1 sm:grid-cols-2">
        <AdminTabsTrigger value="quotes" size="section" icon={<FileText />} hint="Configurateur et formulaire de devis">
          Demandes de devis
        </AdminTabsTrigger>
        <AdminTabsTrigger value="contact" size="section" icon={<Mail />} hint="Formulaire de contact du site">
          Messages de contact
        </AdminTabsTrigger>
      </AdminTabsList>
      <TabsContent value="quotes">
        <RequestsBoard initialRequestId={initialRequestId} />
      </TabsContent>
      <TabsContent value="contact">
        <ContactRequestsPanel />
      </TabsContent>
    </Tabs>
  );
}

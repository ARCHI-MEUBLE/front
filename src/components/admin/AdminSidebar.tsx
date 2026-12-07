"use client"

import * as React from "react"
import {
  IconPackage,
  IconFileDescription,
  IconShoppingCart,
  IconCreditCard,
  IconReceipt,
  IconCalendar,
  IconStar,
  IconSettings,
  IconLogout,
  IconBell,
  IconWorld,
  IconDotsVertical,
  IconCurrencyEuro,
  IconColorSwatch,
  IconGripHorizontal,
  IconCategory,
  IconBulb,
  IconCamera,
  IconMailbox,
  IconChevronRight,
  IconClipboardList,
  IconCalendarPlus,
  IconAdjustmentsHorizontal,
  IconCalendarEvent,
  type Icon,
} from "@tabler/icons-react"

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarGroup,
  SidebarGroupContent,
  useSidebar,
} from "@/components/ui/sidebar"
import type { DashboardSection } from "@/components/admin/dashboardSections"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuGroup,
} from "@/components/ui/dropdown-menu"

export type { DashboardSection } from "@/components/admin/dashboardSections"

interface AdminSidebarProps extends Omit<React.ComponentProps<typeof Sidebar>, 'onSelect'> {
  selectedSection: DashboardSection
  onSelect: (section: DashboardSection) => void
  onLogout: () => void
  adminEmail?: string
  adminName?: string
  // Notifications non lues par section, affichées en pastille à côté de la section et de sa catégorie
  badges?: Partial<Record<DashboardSection, number>>
  // Ouvre la fenêtre des notifications (menu du compte, en bas)
  onNotificationsClick?: () => void
}

interface NavItem {
  id: DashboardSection
  title: string
  icon: Icon
}

interface NavGroup {
  id: string
  title: string
  icon: Icon
  items: NavItem[]
}

// Catégories dépliables de la barre latérale
const navGroups: NavGroup[] = [
  {
    id: "gestion",
    title: "Gestion",
    icon: IconAdjustmentsHorizontal,
    items: [
      { id: "pricing", title: "Prix & livraison", icon: IconCurrencyEuro },
      { id: "models", title: "Modèles", icon: IconPackage },
      { id: "catalogue", title: "Catalogue & pièces", icon: IconFileDescription },
      { id: "facades", title: "Façades", icon: IconCategory },
      { id: "handles", title: "Poignées", icon: IconGripHorizontal },
      { id: "samples", title: "Matériaux & couleurs", icon: IconColorSwatch },
    ],
  },
  {
    id: "commandes",
    title: "Commandes",
    icon: IconShoppingCart,
    items: [
      { id: "leads", title: "Demandes de devis", icon: IconMailbox },
      { id: "orders", title: "Gestion des commandes", icon: IconClipboardList },
      { id: "payments", title: "Paiements", icon: IconCreditCard },
      { id: "invoices", title: "Facturation", icon: IconReceipt },
    ],
  },
  {
    id: "organisation",
    title: "Organisation",
    icon: IconCalendarEvent,
    items: [
      { id: "calendar", title: "Calendrier", icon: IconCalendar },
      { id: "appointments", title: "Demandes de RDV", icon: IconCalendarPlus },
    ],
  },
  {
    // Contenu du site vitrine
    id: "site",
    title: "Site",
    icon: IconWorld,
    items: [
      { id: "avis", title: "Avis clients", icon: IconStar },
      { id: "realisations", title: "Réalisations", icon: IconCamera },
      { id: "advice", title: "Conseils", icon: IconBulb },
    ],
  },
]

const groupOf = (section: DashboardSection) => navGroups.find((group) => group.items.some((item) => item.id === section))

// Pastille de notifications (même teinte que les actions à traiter des demandes de devis)
function NotificationBadge({ count }: { count: number }) {
  if (count <= 0) return null
  return (
    <>
      <span
        aria-hidden="true"
        className="ml-auto inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-am-wine px-1.5 text-[11px] font-semibold leading-none text-white tabular-nums"
      >
        {count > 99 ? "99+" : count}
      </span>
      <span className="sr-only">{`, ${count} ${count > 1 ? "notifications non lues" : "notification non lue"}`}</span>
    </>
  )
}

const navSecondary = [
  {
    id: "password" as DashboardSection,
    title: "Paramètres",
    icon: IconSettings,
  },
]

const logoutItem = {
  title: "Déconnexion",
  icon: IconLogout,
}

export function AdminSidebar({ selectedSection, onSelect, onLogout, adminEmail, adminName, badges = {}, onNotificationsClick, ...props }: AdminSidebarProps) {
  const { isMobile } = useSidebar()
  const idPrefix = React.useId()
  // Catégories ouvertes : au départ celle de la section affichée
  const [openGroups, setOpenGroups] = React.useState<ReadonlySet<string>>(() => {
    const group = groupOf(selectedSection)
    return new Set(group ? [group.id] : [])
  })

  // Section ouverte depuis une autre page (lien, bouton) : sa catégorie se déplie
  React.useEffect(() => {
    const group = groupOf(selectedSection)
    if (!group) return
    setOpenGroups((current) => (current.has(group.id) ? current : new Set(current).add(group.id)))
  }, [selectedSection])

  const toggleGroup = (groupId: string) => {
    setOpenGroups((current) => {
      const next = new Set(current)
      if (next.has(groupId)) next.delete(groupId)
      else next.add(groupId)
      return next
    })
  }

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2)
  }

  return (
    <Sidebar collapsible="offcanvas" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild className="data-[slot=sidebar-menu-button]:!p-1.5">
              <div className="cursor-default">
                <img
                  src="/images/logo.jpg"
                  alt="ArchiMeuble"
                  className="h-8 w-auto object-contain"
                />
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent className="mt-4">
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu className="space-y-1">
              {navGroups.map((group) => {
                const GroupIcon = group.icon
                const open = openGroups.has(group.id)
                const listId = `${idPrefix}-${group.id}`
                const groupCount = group.items.reduce((sum, item) => sum + (badges[item.id] ?? 0), 0)
                const containsSelected = group.items.some((item) => item.id === selectedSection)
                return (
                  <SidebarMenuItem key={group.id}>
                    <SidebarMenuButton
                      onClick={() => toggleGroup(group.id)}
                      aria-expanded={open}
                      aria-controls={listId}
                      // Catégorie repliée qui contient la section affichée : elle reste repérable
                      isActive={!open && containsSelected}
                      className="font-medium"
                    >
                      <GroupIcon className="size-4" />
                      <span className="flex-1 truncate">{group.title}</span>
                      <NotificationBadge count={groupCount} />
                      <IconChevronRight
                        className={`size-4 shrink-0 text-muted-foreground transition-transform duration-200 ${open ? "rotate-90" : ""}`}
                        aria-hidden="true"
                      />
                    </SidebarMenuButton>
                    {/* Sans marge à droite : « Gestion des commandes » tient avec sa pastille */}
                    <SidebarMenuSub id={listId} hidden={!open} className={`mr-0 pr-0 ${open ? "mt-1" : "hidden"}`}>
                      {group.items.map((item) => {
                        const Icon = item.icon
                        return (
                          <SidebarMenuSubItem key={item.id}>
                            <SidebarMenuSubButton asChild isActive={selectedSection === item.id}>
                              <button
                                type="button"
                                onClick={() => onSelect(item.id)}
                                aria-current={selectedSection === item.id ? "page" : undefined}
                                className="w-full cursor-pointer"
                              >
                                <Icon className="size-4" />
                                <span className="flex-1 truncate text-left">{item.title}</span>
                                <NotificationBadge count={badges[item.id] ?? 0} />
                              </button>
                            </SidebarMenuSubButton>
                          </SidebarMenuSubItem>
                        )
                      })}
                    </SidebarMenuSub>
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup className="mt-auto">
          <SidebarGroupContent>
            <SidebarMenu className="space-y-1">
              {navSecondary.map((item) => {
                const Icon = item.icon
                return (
                  <SidebarMenuItem key={item.id}>
                    <SidebarMenuButton
                      onClick={() => onSelect(item.id)}
                      isActive={selectedSection === item.id}
                      tooltip={item.title}
                    >
                      <Icon className="size-4" />
                      <span>{item.title}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              })}
              <SidebarMenuItem>
                <SidebarMenuButton
                  onClick={onLogout}
                  tooltip={logoutItem.title}
                  className="text-destructive hover:text-destructive hover:bg-destructive/10"
                >
                  <logoutItem.icon className="size-4" />
                  <span>{logoutItem.title}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton
                  size="lg"
                  className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                >
                  <Avatar className="h-8 w-8 rounded-lg">
                    <AvatarFallback className="rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                      {adminName ? getInitials(adminName) : 'AD'}
                    </AvatarFallback>
                  </Avatar>
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-medium">{adminName || 'Admin'}</span>
                    <span className="text-muted-foreground truncate text-xs">
                      {adminEmail || 'admin@archimeuble.com'}
                    </span>
                  </div>
                  <IconDotsVertical className="ml-auto size-4" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                className="w-[--radix-dropdown-menu-trigger-width] min-w-56 rounded-lg"
                side={isMobile ? "bottom" : "right"}
                align="end"
                sideOffset={4}
              >
                <DropdownMenuLabel className="p-0 font-normal">
                  <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                    <Avatar className="h-8 w-8 rounded-lg">
                      <AvatarFallback className="rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                        {adminName ? getInitials(adminName) : 'AD'}
                      </AvatarFallback>
                    </Avatar>
                    <div className="grid flex-1 text-left text-sm leading-tight">
                      <span className="truncate font-medium">{adminName || 'Admin'}</span>
                      <span className="text-muted-foreground truncate text-xs">
                        {adminEmail || 'admin@archimeuble.com'}
                      </span>
                    </div>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem onClick={() => onSelect('password')}>
                    <IconSettings className="size-4" />
                    Paramètres
                  </DropdownMenuItem>
                  {onNotificationsClick && (
                    <DropdownMenuItem onClick={onNotificationsClick}>
                      <IconBell className="size-4" />
                      Notifications
                    </DropdownMenuItem>
                  )}
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onLogout}>
                  <IconLogout className="size-4" />
                  Déconnexion
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}

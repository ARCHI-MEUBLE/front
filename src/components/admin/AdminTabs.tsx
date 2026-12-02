"use client"

import type { ComponentProps, ReactNode } from 'react';
import { TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';

// Onglets de l'admin, partout le même aspect : chaque onglet se lit comme un bouton (bordure, fond, survol),
// l'onglet choisi est plein. Trois tailles :
// - section : changer de sous-page (icône, libellé, sous-titre facultatif)
// - filter : filtrer une liste (statut, période, catégorie), avec un compte facultatif
// - compact : choix dans un formulaire (couleur ou image…)
export type AdminTabSize = 'section' | 'filter' | 'compact';

const BASE =
  'group inline-flex cursor-pointer items-center whitespace-nowrap border-2 border-border bg-background text-foreground shadow-sm transition-colors outline-none ' +
  'hover:border-primary/50 hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 ' +
  // Onglet Radix (data-state) ou bouton à bascule (aria-pressed) : même rendu une fois choisi, en clair comme en sombre
  'data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md ' +
  'dark:text-foreground dark:data-[state=active]:border-primary dark:data-[state=active]:bg-primary dark:data-[state=active]:text-primary-foreground ' +
  'aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:shadow-md';

const SIZES: Record<AdminTabSize, string> = {
  section:
    "h-auto min-h-14 justify-start gap-3 rounded-xl px-4 py-3 text-left text-base font-semibold whitespace-normal [&_svg:not([class*='size-'])]:size-5",
  filter: "h-auto justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium [&_svg:not([class*='size-'])]:size-4",
  compact: "h-auto justify-center gap-1.5 rounded-md border px-2 py-1.5 text-xs font-medium [&_svg:not([class*='size-'])]:size-3.5",
};

// Classes d'un onglet, aussi pour un simple <button aria-pressed> qui joue le rôle de filtre
export function adminTabClass(size: AdminTabSize = 'filter', className?: string) {
  return cn(BASE, SIZES[size], className);
}

// Rangée d'onglets : sans le fond gris des onglets par défaut. La disposition (grille, colonnes) se passe en className.
export function AdminTabsList({ className, ...props }: ComponentProps<typeof TabsList>) {
  return (
    <TabsList
      className={cn('flex h-auto w-full flex-wrap items-stretch justify-start gap-2 rounded-none bg-transparent p-0', className)}
      {...props}
    />
  );
}

type AdminTabsTriggerProps = ComponentProps<typeof TabsTrigger> & {
  size?: AdminTabSize;
  icon?: ReactNode;
  hint?: ReactNode;
  count?: number;
};

export function AdminTabsTrigger({ size = 'filter', icon, hint, count, className, children, ...props }: AdminTabsTriggerProps) {
  return (
    <TabsTrigger className={adminTabClass(size, className)} {...props}>
      {icon}
      {hint ? (
        <span className="flex min-w-0 flex-col items-start">
          <span>{children}</span>
          <span className="text-xs font-normal opacity-70">{hint}</span>
        </span>
      ) : (
        children
      )}
      {count !== undefined && <span className="tabular-nums opacity-70">{count}</span>}
    </TabsTrigger>
  );
}

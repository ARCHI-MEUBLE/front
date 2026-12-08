import { createLucideIcon } from 'lucide-react';

// Pictogramme de la double porte : lucide n'en propose pas. Même tracé que DoorClosed (cadre, sol, poignée en
// point), mais deux vantaux côte à côte avec chacun sa poignée près de la jonction. createLucideIcon donne la même
// API que les icônes lucide (taille, className, trait en currentColor), donc il se glisse là où elles vont.
export const DoubleDoorIcon = createLucideIcon('double-door', [
  ['path', { d: 'M20 20V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v14', key: 'double-door-frame' }],
  ['path', { d: 'M2 20h20', key: 'double-door-floor' }],
  ['path', { d: 'M12 4v16', key: 'double-door-split' }],
  ['path', { d: 'M9 12v.01', key: 'double-door-handle-left' }],
  ['path', { d: 'M15 12v.01', key: 'double-door-handle-right' }],
]);

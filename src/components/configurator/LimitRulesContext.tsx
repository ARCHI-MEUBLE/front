import { createContext, useContext } from 'react';
import type { LimitOptions } from '@/lib/configurator/constraints';

// Choix admin « Ignorer les limites physiques » (page du configurateur), lu par les réglages qui grisent les options
// hors limites : sans fournisseur, toutes les règles s'appliquent
const LimitRulesContext = createContext<LimitOptions>({});

export const LimitRulesProvider = LimitRulesContext.Provider;

export function useLimitRules(): LimitOptions {
  return useContext(LimitRulesContext);
}

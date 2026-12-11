// Modèles de poignées gérés dans l'admin et choix de poignée du configurateur.
//
// Trois niveaux, comme les couleurs :
// 1. Les modèles (table handle_models du backend) : forme, finition, longueur.
// 2. Le choix pour tout le meuble (HandleDefaults, enregistré dans config_data.handles) : un modèle, une orientation
//    pour les portes et une pour les tiroirs.
// 3. Le choix d'une porte ou d'un tiroir en particulier (zone.handleModelId / zone.handleOrientation), qui remplace
//    celui du meuble.
//
// Compatibilité : les configurations enregistrées avant les modèles portent zone.handleType ('vertical_bar',
// 'horizontal_bar', 'knob', 'recessed'). Une zone qui n'a que ce champ garde son ancien rendu et son ancien prix ;
// dès qu'on lui choisit une poignée (ou qu'on applique un choix à tout le meuble), handleType est retiré.

import type { HandleType, Zone, ZoneContent } from '@/components/configurator/ZoneEditor/types';
import { findZoneById, getZoneFacade, isDoorContent, isDrawerContent, isPushContent, isSlidingDoor } from './zoneStats';

export type HandleShape = 'bar' | 'flat_bar' | 'profile' | 'knob' | 'cup' | 'recessed' | 'leather';
export type HandleOrientation = 'horizontal' | 'vertical';
export type HandleFacadeKind = 'door' | 'drawer';

export const HANDLE_SHAPES: HandleShape[] = ['bar', 'flat_bar', 'profile', 'knob', 'cup', 'recessed', 'leather'];

export const HANDLE_SHAPE_LABELS: Record<HandleShape, string> = {
  bar: 'Barre ronde',
  flat_bar: 'Barre plate',
  profile: 'Profilé',
  knob: 'Bouton',
  cup: 'Poignée cuvette',
  recessed: 'Poignée encastrée',
  leather: 'Lanière cuir',
};

export const HANDLE_ORIENTATION_LABELS: Record<HandleOrientation, string> = {
  horizontal: 'Horizontale',
  vertical: 'Verticale',
};

// Modèle tel que renvoyé au configurateur (GET /backend/api/handle-models : modèles actifs seulement)
export interface HandleModel {
  id: number;
  name: string;
  shape: HandleShape;
  finish_hex: string;
  length_mm: number | null;
  // Cotes du plan du fabricant (mm), facultatives : sans elles, la vue 3D prend les proportions de la forme.
  // Entraxe : distance entre les deux vis (perçages de la façade)
  center_distance_mm?: number | null;
  // Largeur vue de face (diamètre d'une barre ronde ou d'un bouton)
  width_mm?: number | null;
  // Saillie : distance entre la façade et l'avant de la poignée
  projection_mm?: number | null;
  image_url: string | null;
  position: number;
}

// Modèle tel que l'admin le voit (GET /backend/api/admin/handle-models), actifs et inactifs
export interface AdminHandleModel extends HandleModel {
  // DECIMAL PostgreSQL : chaîne, comme les prix des échantillons
  price_per_unit: string;
  active: boolean;
  // Référence du fabricant (LMC), qui retrouve le modèle à l'import du fichier Excel, et lien de sa fiche produit
  reference?: string | null;
  supplier_url?: string | null;
  created_at?: string;
  updated_at?: string;
}

// Choix pour tout le meuble (config_data.handles)
export interface HandleDefaults {
  modelId: number | null;
  doorOrientation: HandleOrientation;
  drawerOrientation: HandleOrientation;
  // « Système push lâche » (étape Poignées), portée « Pour tout le meuble » : enregistré avec la
  // configuration, comme le reste de ces choix. Absent ou faux : comme avant. Une façade garde sa poignée si
  // elle a son propre modèle ou sens de pose (voir resolveZoneHandle), ou son propre retrait (zone.handleHidden).
  // Une porte coulissante la garde toujours : ses vantaux se tirent par leur poignée encastrée.
  noHandles?: boolean;
}

export const DEFAULT_HANDLE_DEFAULTS: HandleDefaults = {
  modelId: null,
  doorOrientation: 'vertical',
  drawerOrientation: 'horizontal',
};

// Poignée réellement posée sur une façade
export interface ResolvedHandle {
  // Modèle de l'admin, ou null : rendu historique (legacyType) ou poignée par défaut
  model: HandleModel | null;
  // Ancien type, quand la zone n'a que lui (configuration enregistrée avant les modèles)
  legacyType: HandleType | null;
  orientation: HandleOrientation;
  // La porte ou le tiroir a son propre choix (sinon : celui du meuble)
  customized: boolean;
  // « Système push lâche » choisi à l'étape Poignées : aucune poignée ne se dessine, même sans modèle ni
  // ancien type (sinon la vue 3D retombe sur une barre par défaut, voir Handle dans StructuralElements.tsx)
  hidden?: boolean;
}

export function isHandleShape(value: unknown): value is HandleShape {
  return typeof value === 'string' && (HANDLE_SHAPES as string[]).includes(value);
}

export function isHandleOrientation(value: unknown): value is HandleOrientation {
  return value === 'horizontal' || value === 'vertical';
}

// Un bouton ou une poignée encastrée ronde n'a ni sens de pose ni longueur
export function shapeHasOrientation(shape: HandleShape | null | undefined): boolean {
  return shape !== 'knob' && shape !== 'recessed';
}

// Poignées qui ne dépassent pas de la façade : les seules possibles sur une porte coulissante, dont les vantaux
// passent l'un devant l'autre. La 3D les dessine dans l'épaisseur de la façade.
const FLUSH_SHAPES: HandleShape[] = ['cup', 'recessed'];

// HEXXA est un profilé encastré (affleurant), saisi en admin avec la forme « profile » comme les profilés qui
// dépassent : son nom le reclasse avec les encastrées
export const FLUSH_PROFILE_NAME = /hexxa/i;

export function isFlushHandle(model: Pick<HandleModel, 'shape' | 'name'> | null | undefined): boolean {
  return !!model && (FLUSH_SHAPES.includes(model.shape) || (model.shape === 'profile' && FLUSH_PROFILE_NAME.test(model.name)));
}

// Modèles proposés pour une façade : tous, sauf sur une porte coulissante (encastrés seulement)
export function handleModelsFor(zone: Zone | null, models: HandleModel[]): HandleModel[] {
  return zone && isSlidingDoor(facadeOf(zone)) ? models.filter(isFlushHandle) : models;
}

// La zone porte une porte coulissante (feuille ou groupe)
export function hasSlidingDoor(zone: Zone): boolean {
  return isSlidingDoor(facadeOf(zone));
}

// « Système push lâche » (façade sans poignée, ouverte d'une pression) : refusé sur une porte coulissante, dont les
// vantaux ne se tirent que par leur poignée encastrée
export function canRemoveHandle(zone: Zone): boolean {
  return !hasSlidingDoor(zone);
}

// Poignée de repli d'une porte coulissante quand ni la porte ni le meuble n'ont de poignée encastrée : la ronde
// encastrée de base (demandée en réunion), sinon la première encastrée de l'admin (cuvette, HEXXA)
export function firstFlushModel(models: HandleModel[]): HandleModel | null {
  return models.find((model) => model.shape === 'recessed') ?? models.find(isFlushHandle) ?? null;
}

// Façade de la zone, comme la dessine la vue 3D (contenu d'une feuille, ou porte posée sur un groupe)
function facadeOf(zone: Zone): ZoneContent | undefined {
  const facade = getZoneFacade(zone);
  if (facade) return facade;
  return zone.type === 'leaf' && isDoorContent(zone.doorContent) ? zone.doorContent : undefined;
}

// 'door' ou 'drawer' si la zone porte une façade avec poignée ; null sans façade ou en ouverture par pression (push)
export function handleFacadeKind(zone: Zone): HandleFacadeKind | null {
  const facade = facadeOf(zone);
  if (!facade || isPushContent(facade)) return null;
  if (isDrawerContent(facade)) return 'drawer';
  return isDoorContent(facade) ? 'door' : null;
}

// Toutes les façades à poignée du meuble (feuilles et portes de groupe), dans l'ordre de l'arbre
export function listHandleFacades(root: Zone): Array<{ zone: Zone; kind: HandleFacadeKind }> {
  const found: Array<{ zone: Zone; kind: HandleFacadeKind }> = [];
  const visit = (zone: Zone) => {
    const kind = handleFacadeKind(zone);
    if (kind) found.push({ zone, kind });
    zone.children?.forEach(visit);
  };
  visit(root);
  return found;
}

// Orientation de l'ancien type ; null pour le bouton et la poignée encastrée (sans sens de pose)
export function legacyOrientation(type: HandleType | undefined | null): HandleOrientation | null {
  if (type === 'vertical_bar') return 'vertical';
  if (type === 'horizontal_bar') return 'horizontal';
  return null;
}

function findModel(models: HandleModel[], id: number | null | undefined): HandleModel | null {
  if (id === null || id === undefined) return null;
  return models.find((model) => model.id === id) ?? null;
}

// Modèle du meuble : celui choisi s'il existe encore (actif), sinon le premier modèle proposé
export function defaultHandleModel(models: HandleModel[], defaults: HandleDefaults): HandleModel | null {
  return findModel(models, defaults.modelId) ?? models[0] ?? null;
}

export function resolveZoneHandle(
  zone: Zone,
  kind: HandleFacadeKind,
  models: HandleModel[],
  defaults: HandleDefaults = DEFAULT_HANDLE_DEFAULTS
): ResolvedHandle {
  const furnitureOrientation = kind === 'drawer' ? defaults.drawerOrientation : defaults.doorOrientation;
  const ownModel = findModel(models, zone.handleModelId);
  const ownOrientation = isHandleOrientation(zone.handleOrientation) ? zone.handleOrientation : null;
  const customized = zone.handleModelId != null || ownOrientation !== null;

  // « Système push lâche » posé sur cette seule façade (étape Poignées) : rien ne se dessine, avant même de
  // regarder un éventuel modèle ou ancien type, qui ne comptent plus tant que ce choix tient. Jamais sur une porte
  // coulissante : un retrait resté dans une configuration enregistrée (la porte était autre avant) est ignoré.
  if (zone.handleHidden && canRemoveHandle(zone)) {
    return { model: null, legacyType: null, orientation: furnitureOrientation, customized: true, hidden: true };
  }

  // Porte coulissante : une poignée encastrée seulement. Son propre choix s'il l'est, sinon celui du meuble s'il l'est,
  // sinon la ronde encastrée de base (voir firstFlushModel ; aucune encastrée : pas de poignée, plutôt qu'une barre
  // qui bloquerait le vantail)
  if (hasSlidingDoor(zone)) {
    // Le « système push lâche » du meuble ne la concerne pas : elle garde sa poignée encastrée
    const furnitureModel = defaultHandleModel(models, defaults);
    const model = [ownModel, furnitureModel].find(isFlushHandle) ?? firstFlushModel(models);
    return {
      model,
      legacyType: null,
      orientation: ownOrientation ?? furnitureOrientation,
      customized: isFlushHandle(ownModel) || ownOrientation !== null,
    };
  }

  // Ancienne configuration : la zone n'a que handleType, on garde son rendu d'origine
  if (!customized && zone.handleType) {
    return {
      model: null,
      legacyType: zone.handleType,
      orientation: legacyOrientation(zone.handleType) ?? furnitureOrientation,
      customized: true,
    };
  }

  // « Système push lâche » pour tout le meuble (étape Poignées) : rien ne se dessine sur cette façade, sauf
  // si elle a son propre modèle ou sens de pose (ci-dessus, zone.handleHidden gagne toujours en premier)
  if (!customized && defaults.noHandles) {
    return { model: null, legacyType: null, orientation: furnitureOrientation, customized: false, hidden: true };
  }

  return {
    model: ownModel ?? defaultHandleModel(models, defaults),
    legacyType: null,
    orientation: ownOrientation ?? furnitureOrientation,
    customized,
  };
}

// Chiffre de poignée du texte de génération (« Pg1 », « T2 »…), lu par le générateur Python (qui ne dessine plus les
// poignées) et par la relecture des anciens textes. Émis seulement quand la façade a son propre choix, comme avant.
// 0 sans poignée (« Système push lâche » posé sur cette seule façade), 1 verticale, 2 horizontale, 3 bouton,
// 4 encastrée (ancien type). Le générateur garde le chiffre sans s'en servir : 0 ne change rien au plan.
export function handlePromptCode(zone: Zone, kind: HandleFacadeKind, models: HandleModel[], defaults: HandleDefaults): string {
  const resolved = resolveZoneHandle(zone, kind, models, defaults);
  if (!resolved.customized) return '';
  // « Système push lâche » pour tout le meuble (config_data.handles) ne s'écrit pas : seule la façade qui l'a elle-même
  if (resolved.hidden) return zone.handleHidden ? '0' : '';
  if (resolved.legacyType === 'knob' || resolved.model?.shape === 'knob') return '3';
  if (resolved.legacyType === 'recessed' || resolved.model?.shape === 'recessed') return '4';
  return resolved.orientation === 'vertical' ? '1' : '2';
}

// Relecture d'un chiffre de poignée : champs à poser sur la zone (sans modèle : celui du meuble s'applique)
export function zoneHandleFromPromptCode(code: string): Pick<Zone, 'handleOrientation' | 'handleType' | 'handleHidden'> {
  if (code === '0') return { handleHidden: true };
  if (code === '1') return { handleOrientation: 'vertical' };
  if (code === '2') return { handleOrientation: 'horizontal' };
  if (code === '3') return { handleType: 'knob' };
  if (code === '4') return { handleType: 'recessed' };
  return {};
}

// config_data.handles relu (configuration enregistrée, lien de partage, sauvegarde locale) : valeurs inconnues ignorées
export function parseHandleDefaults(value: unknown): HandleDefaults {
  if (!value || typeof value !== 'object') return { ...DEFAULT_HANDLE_DEFAULTS };
  const raw = value as Record<string, unknown>;
  const modelId = typeof raw.modelId === 'number' && Number.isInteger(raw.modelId) && raw.modelId > 0 ? raw.modelId : null;
  return {
    modelId,
    doorOrientation: isHandleOrientation(raw.doorOrientation) ? raw.doorOrientation : DEFAULT_HANDLE_DEFAULTS.doorOrientation,
    drawerOrientation: isHandleOrientation(raw.drawerOrientation)
      ? raw.drawerOrientation
      : DEFAULT_HANDLE_DEFAULTS.drawerOrientation,
    // Absent côté type (et ici) quand faux : ne change pas la forme de l'objet pour les configurations déjà
    // enregistrées avant ce champ
    ...(raw.noHandles === true ? { noHandles: true } : {}),
  };
}

// Choisir un modèle ou un sens de pose pour tout le meuble remet ses poignées : sans ça, après « Retirer toutes les
// poignées », le choix était enregistré mais le meuble restait sans poignée
export function withFurnitureHandles(defaults: HandleDefaults): HandleDefaults {
  if (!defaults.noHandles) return defaults;
  const next = { ...defaults };
  delete next.noHandles;
  return next;
}

// Retire le choix propre aux zones visées (et l'ancien type) : elles suivent de nouveau le choix du meuble
export function clearZoneHandles(
  root: Zone,
  fields: Array<'model' | 'orientation'>,
  only?: HandleFacadeKind
): Zone {
  const visit = (zone: Zone): Zone => {
    const kind = handleFacadeKind(zone);
    let next = zone;
    if (kind && (!only || only === kind)) {
      next = { ...zone };
      delete next.handleType;
      delete next.handleHidden;
      if (fields.includes('model')) delete next.handleModelId;
      if (fields.includes('orientation')) delete next.handleOrientation;
    }
    if (zone.children) {
      const children = zone.children.map(visit);
      if (children.some((child, index) => child !== zone.children![index])) {
        next = next === zone ? { ...zone } : next;
        next.children = children;
      }
    }
    return next;
  };
  return visit(root);
}

// Pose (ou retire, avec null) le choix propre d'une porte ou d'un tiroir. hidden : « Système push lâche »
// posé sur cette seule façade, qui écrase le modèle et le sens de pose (ignorés quand il est présent). Refusé sur
// une porte coulissante : la zone reste telle quelle.
export function setZoneHandle(
  root: Zone,
  zoneId: string,
  choice: { modelId: number | null; orientation: HandleOrientation | null; hidden?: boolean } | null
): Zone {
  const visit = (zone: Zone): Zone => {
    if (zone.id === zoneId) {
      if (choice?.hidden && !canRemoveHandle(zone)) return zone;
      const next: Zone = { ...zone };
      delete next.handleType;
      delete next.handleModelId;
      delete next.handleOrientation;
      delete next.handleHidden;
      if (choice?.hidden) {
        next.handleHidden = true;
      } else {
        if (choice?.modelId != null) next.handleModelId = choice.modelId;
        if (choice?.orientation) next.handleOrientation = choice.orientation;
      }
      return next;
    }
    if (!zone.children) return zone;
    const children = zone.children.map(visit);
    return children.some((child, index) => child !== zone.children![index]) ? { ...zone, children } : zone;
  };
  return visit(root);
}

// Id des façades d'un type (portes, ou tiroirs), dans l'ordre de l'arbre
function kindFacadeIds(root: Zone, kind: HandleFacadeKind): string[] {
  return listHandleFacades(root)
    .filter((facade) => facade.kind === kind)
    .map((facade) => facade.zone.id);
}

// Pose le même modèle (et le même sens de pose) sur toutes les façades d'un type à la fois : un raccourci pour
// ne pas cliquer chaque porte ou chaque tiroir une par une, qui remplace le choix propre de chacune
export function setKindModel(root: Zone, kind: HandleFacadeKind, modelId: number, orientation: HandleOrientation | null): Zone {
  return kindFacadeIds(root, kind).reduce((acc, id) => setZoneHandle(acc, id, { modelId, orientation }), root);
}

// Change seulement le sens de pose de toutes les façades d'un type à la fois : chacune garde son propre modèle
export function setKindOrientation(root: Zone, kind: HandleFacadeKind, orientation: HandleOrientation): Zone {
  return kindFacadeIds(root, kind).reduce((acc, id) => {
    const zone = findZoneById(acc, id);
    return setZoneHandle(acc, id, { modelId: zone?.handleModelId ?? null, orientation });
  }, root);
}

// Retire (hidden true), ou remet (false), la poignée de toutes les façades d'un type à la fois. Les portes
// coulissantes gardent la leur (voir setZoneHandle).
export function setKindHidden(root: Zone, kind: HandleFacadeKind, hidden: boolean): Zone {
  return kindFacadeIds(root, kind).reduce(
    (acc, id) => setZoneHandle(acc, id, hidden ? { modelId: null, orientation: null, hidden: true } : null),
    root
  );
}

// Ligne « Poignées » des récapitulatifs : « Barre ronde noire (verticale) », ou plusieurs modèles séparés par des virgules
export function summarizeHandles(root: Zone, models: HandleModel[], defaults: HandleDefaults): string | null {
  const facades = listHandleFacades(root);
  if (facades.length === 0) return null;
  const labels = new Map<string, number>();
  for (const { zone, kind } of facades) {
    const resolved = resolveZoneHandle(zone, kind, models, defaults);
    const name = resolved.hidden
      ? 'Système push lâche'
      : resolved.model?.name ?? (resolved.legacyType ? LEGACY_HANDLE_LABELS[resolved.legacyType] : 'Poignée standard');
    const hasOrientation =
      !resolved.hidden &&
      (resolved.model ? shapeHasOrientation(resolved.model.shape) : legacyOrientation(resolved.legacyType) !== null || !resolved.legacyType);
    const label = hasOrientation ? `${name} (${HANDLE_ORIENTATION_LABELS[resolved.orientation].toLowerCase()})` : name;
    labels.set(label, (labels.get(label) ?? 0) + 1);
  }
  return Array.from(labels, ([label, count]) => (labels.size > 1 ? `${label} ×${count}` : label)).join(', ');
}

export const LEGACY_HANDLE_LABELS: Record<HandleType, string> = {
  vertical_bar: 'Barre verticale',
  horizontal_bar: 'Barre horizontale',
  knob: 'Bouton',
  recessed: 'Poignée encastrée',
};

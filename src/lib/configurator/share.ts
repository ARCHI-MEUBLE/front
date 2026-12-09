// Partage d'une configuration par lien court et QR code, et demande de projet envoyée par e-mail.
// Le backend garde le meuble seul sous un code de 8 caractères (aucune donnée sur la personne) ; le lien ouvre le
// configurateur avec ?partage=<code>. La demande de projet part par e-mail chez ArchiMeuble sans être enregistrée.

import { parseHandleDefaults } from './handles';
import { parsePlinthHeight } from './plinth';
import { parseWorktopJoint } from './worktop';

export const SHARE_QUERY_PARAM = 'partage';

const SHARE_ENDPOINT = '/backend/api/configurations/share.php';
const REQUEST_ENDPOINT = '/backend/api/configurations/request.php';
const NETWORK_ERROR = 'Connexion impossible. Vérifiez votre réseau puis réessayez.';

// Le format que « Valider » enregistre en base : dimensions, styling, features, advancedZones…
export type ConfigData = Record<string, unknown>;

export interface SharedConfiguration {
  code: string;
  configurator_id: string;
  prompt: string;
  config_data: ConfigData;
}

// Demande de devis : le prénom et le nom figurent sur le devis, l'e-mail reçoit le devis et le lien pour l'accepter.
// Le lieu de pose et l'adresse du client (vide : la même) viennent de lib/quoteAddresses.ts.
export interface ProjectRequest {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  message: string;
  installationAddress: string;
  customerAddress: string;
  shareCode: string;
  price: number;
}

async function callBackend<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json' } });
  } catch {
    throw new Error(NETWORK_ERROR);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : `Erreur ${response.status}. Réessayez dans un instant.`);
  }
  return data as T;
}

export async function createConfigurationShare(configuratorId: string, prompt: string, configData: ConfigData): Promise<string> {
  const data = await callBackend<{ code: string }>(SHARE_ENDPOINT, {
    method: 'POST',
    body: JSON.stringify({ configurator_id: configuratorId, prompt, config_data: configData }),
  });
  return data.code;
}

export async function fetchConfigurationShare(code: string): Promise<SharedConfiguration> {
  const data = await callBackend<{ share: SharedConfiguration }>(`${SHARE_ENDPOINT}?code=${encodeURIComponent(code)}`);
  return data.share;
}

export async function sendProjectRequest(request: ProjectRequest): Promise<void> {
  await callBackend(REQUEST_ENDPOINT, {
    method: 'POST',
    body: JSON.stringify({
      first_name: request.firstName,
      last_name: request.lastName,
      phone: request.phone,
      email: request.email,
      message: request.message,
      installation_address: request.installationAddress,
      customer_address: request.customerAddress,
      share_code: request.shareCode,
      price: request.price,
    }),
  });
}

export function configurationShareUrl(origin: string, configuratorId: string, code: string): string {
  const url = new URL(`/configurator/${encodeURIComponent(configuratorId)}`, origin);
  url.searchParams.set(SHARE_QUERY_PARAM, code);
  return url.toString();
}

// Valeurs à appliquer au configurateur, lues dans le format enregistré (configuration client, modèle du catalogue,
// lien partagé). Le format vient de la base : rien n'y est garanti.
export function configDataToRestore(data: any) {
  return {
    width: data.dimensions?.width,
    height: data.dimensions?.height,
    depth: data.dimensions?.depth,
    socle: data.styling?.socle || 'none',
    // Hauteur du caisson bois : absente des configurations d'avant le réglage, donc 100 mm comme alors
    socleHeight: parsePlinthHeight(data.styling?.socleHeight),
    rootZone: data.advancedZones,
    finish: data.styling?.finish,
    color: data.styling?.color,
    colorLabel: data.styling?.colorLabel,
    colorImage: data.styling?.colorImage,
    selectedColorId: data.styling?.selectedColorId,
    useMultiColor: data.useMultiColor,
    componentColors: data.componentColors,
    doorType: data.features?.doorType,
    doorSide: data.features?.doorSide,
    mountingStyle: data.features?.mountingStyle,
    // Rétrocompatible : les meubles enregistrés avant qu'on sépare les deux côtés n'ont que
    // features.roundedEdges (un seul bouton, les deux côtés à la fois, largeur/profondeur fixes).
    roundedLeft: data.features?.roundedLeft ?? data.features?.roundedEdges ?? false,
    roundedLeftWidth: data.features?.roundedLeftWidth,
    roundedLeftDepth: data.features?.roundedLeftDepth,
    roundedRight: data.features?.roundedRight ?? data.features?.roundedEdges ?? false,
    roundedRightWidth: data.features?.roundedRightWidth,
    roundedRightDepth: data.features?.roundedRightDepth,
    // Pose et montage chez le client : seulement si elle a été choisie (les modèles du catalogue ne l'ont pas)
    installation: data.features?.installation === true,
    // Plateau de meuble : absent des configurations d'avant l'option, donc sans plateau
    worktop: data.features?.worktop === true,
    worktopJoint: parseWorktopJoint(data.features?.worktopJoint),
    deletedPanelIds: data.deletedPanelIds,
    // Poignées du meuble ; absentes des configurations d'avant les modèles : réglages par défaut
    handleDefaults: parseHandleDefaults(data.handles),
  };
}

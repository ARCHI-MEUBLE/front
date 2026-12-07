// Configurateur ouvert depuis l'admin sur une configuration enregistrée. En lecture seule (mode view), la page
// propose elle-même « Modifier » à l'admin. Le modèle de l'adresse donne le nom et les réglages de départ du meuble :
// celui de la configuration, sinon celui de son prompt (« M1(...) »).
export function adminConfiguratorUrl(
  config: { id: number; model_id?: number | null; prompt?: string | null },
  mode: 'view' | 'edit' = 'view'
): string {
  const match = config.prompt?.match(/^(M[1-5])\(/);
  const templateKey = config.model_id ? String(config.model_id) : match ? match[1] : 'M1';
  return `/configurator/${templateKey}?mode=${mode}&configId=${config.id}&fromAdmin=true`;
}

// Meuble partagé (« /configurator/1?partage=XXXXXXXX ») ouvert depuis l'admin : en lecture seule, comme une
// configuration enregistrée. « Modifier » y ramène au configurateur ordinaire.
export function adminShareViewUrl(sharePath: string): string {
  const [path, search = ''] = sharePath.split('?');
  const params = new URLSearchParams(search);
  params.set('mode', 'view');
  params.set('fromAdmin', 'true');
  return `${path}?${params.toString()}`;
}

// Hauteur du caisson bois (le socle de la tuile « Caisson bois », à l'étape Base & bords). Quatre hauteurs au choix ;
// elle compte dans la hauteur totale du meuble, comme le plateau : le caisson perd cette hauteur (voir getCarcassHeightMm
// dans zoneBounds.ts). Les pieds métal restent à la hauteur d'origine (PLINTH_DEFAULT_HEIGHT_MM), sans réglage.
//
// Enregistrée dans config_data.styling.socleHeight (en mm), que le backend compte dans le prix (WoodBase.php). Texte de
// génération : « S2(hauteur) » (voir char=="S" dans procedure_real.py). Sans la parenthèse, « S2 » veut dire 100 mm.

export const PLINTH_HEIGHTS_MM = [80, 100, 120, 150] as const;

export type PlinthHeightMm = (typeof PLINTH_HEIGHTS_MM)[number];

// Hauteur d'origine du socle (avant qu'elle se règle) : celle des meubles déjà enregistrés et des pieds métal
export const PLINTH_DEFAULT_HEIGHT_MM: PlinthHeightMm = 100;

// Valeur lue dans une configuration enregistrée : rien d'y est garanti, toute autre valeur donne la hauteur d'origine
export function parsePlinthHeight(value: unknown): PlinthHeightMm {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return PLINTH_HEIGHTS_MM.find((height) => height === n) ?? PLINTH_DEFAULT_HEIGHT_MM;
}

// Hauteur (mm) du socle d'un meuble qui en a un : la hauteur choisie pour le caisson bois, celle d'origine pour les pieds
// métal. À lire avec « le meuble a un socle » (socle !== 'none') : sans socle, cette hauteur n'est pas comptée.
export function plinthHeightMm(socle: string | null | undefined, wood: unknown): number {
  return socle === 'metal' ? PLINTH_DEFAULT_HEIGHT_MM : parsePlinthHeight(wood);
}

// Code de génération du socle : « S » (pieds métal), « S2(120) » (caisson bois de 120 mm), rien sans socle
export function socleCode(socle: string | null | undefined, wood: unknown): string {
  if (socle === 'metal') return 'S';
  if (socle === 'wood') return `S2(${parsePlinthHeight(wood)})`;
  return '';
}

// Options d'un texte de génération (« bFS2(120) ») sans le code du socle, hauteur comprise
export function stripSocleCode(options: string): string {
  return options.replace(/S2?(?:\(\d+\))?/g, '');
}

// Caisson bois lu dans un texte de génération : « S2 » (100 mm) ou « S2(120) ». null : pas de caisson bois.
export function promptWoodPlinth(prompt: string): PlinthHeightMm | null {
  const match = prompt.replace(/\s+/g, '').match(/S2(?:\((\d+)\))?/);
  return match ? parsePlinthHeight(match[1]) : null;
}

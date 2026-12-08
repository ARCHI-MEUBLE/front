// Disponibilité de la 3D dans le navigateur. three.js (r170) ne sait dessiner qu'avec WebGL 2.
//
// WebGL peut manquer même sur un téléphone récent : Chrome le bloque pour un site après des plantages du processeur
// graphique (usage intensif, mémoire saturée), une politique d'entreprise peut le désactiver (téléphone professionnel
// géré), et certains navigateurs anciens ne le proposent pas. Sans ce contrôle, la création de la scène levait une
// exception qui remplaçait toute la page par « Application error: a client-side exception has occurred ».

export class WebGLUnavailableError extends Error {
  constructor(message = "La 3D n'est pas disponible sur cet appareil.") {
    super(message);
    this.name = 'WebGLUnavailableError';
  }
}

let cached: boolean | null = null;

export function isWebGLAvailable(): boolean {
  if (cached !== null) return cached;
  if (typeof document === 'undefined') return true;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    cached = gl !== null;
    // Le contexte d'essai est rendu tout de suite : les navigateurs mobiles n'en gardent que quelques-uns à la fois
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    cached = false;
  }
  return cached;
}

// Tests seulement : oublier le résultat mémorisé
export function resetWebGLAvailabilityForTests(): void {
  cached = null;
}

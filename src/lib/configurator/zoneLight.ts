// Éclairage LED d'un compartiment (Zone.hasLight) : un spot plat posé sous le dessus du compartiment, dont le boîtier est
// blanc ou noir (Zone.lightColor, choisi à l'étape Finitions). Dimensions du produit réel : 88 × 67 mm, 17 mm d'épaisseur.

export const LED_COLORS = ['white', 'black'] as const;

export type LedColor = (typeof LED_COLORS)[number];

// Blanc pour les configurations enregistrées avant le choix de la couleur
export const LED_DEFAULT_COLOR: LedColor = 'white';

export const LED_COLOR_LABELS: Record<LedColor, string> = { white: 'Blanc', black: 'Noir' };

// Boîtier du spot : largeur (le long du meuble), profondeur (vers l'avant) et épaisseur
export const LED_SIZE_MM = { width: 88, depth: 67, height: 17 } as const;
// Les mêmes, en mètres comme la scène 3D
export const LED_SIZE_M = {
  width: LED_SIZE_MM.width / 1000,
  depth: LED_SIZE_MM.depth / 1000,
  height: LED_SIZE_MM.height / 1000,
} as const;

// Rectangle de lumière dans le boîtier, relevé sur le plan du fabricant (88 × 67 mm) : environ 58 × 49 mm, décalé de 6,6 mm
// vers la gauche pour laisser la place du détecteur (13 × 12 mm) à droite
export const LED_LIT_SIZE_M = { width: 0.058, depth: 0.049, offsetX: -0.0066 } as const;
export const LED_SENSOR_SIZE_M = { width: 0.013, depth: 0.012, offsetX: LED_SIZE_M.width / 2 - 0.0065 } as const;

// Le blanc est un peu grisé : dans le compartiment, la lumière de la LED surexpose un boîtier tout à fait blanc et le
// rectangle de lumière ne s'y distingue plus
export const LED_HOUSING_HEX: Record<LedColor, string> = { white: '#d4d4cf', black: '#161618' };

// Teinte de la lumière du rectangle (blanc chaud, comme la lumière projetée dans le compartiment)
export const LED_LIGHT_HEX = '#ffe9ae';

// Valeur lue dans une configuration enregistrée : rien d'y est garanti, toute autre valeur donne la couleur par défaut
export function parseLedColor(value: unknown): LedColor {
  return LED_COLORS.find((color) => color === value) ?? LED_DEFAULT_COLOR;
}

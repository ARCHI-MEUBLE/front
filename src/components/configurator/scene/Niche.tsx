import { TexturedMaterial } from './TexturedMaterial';
import { PanelGeometry } from './panelGeometry';

// Intérieur d'une niche : le fond et les quatre côtés du compartiment, habillés d'une couleur propre.
// `position` est le centre du compartiment, `depth` la profondeur libre devant le panneau arrière,
// `liningThickness` l'épaisseur des plaques posées contre les parois (pour l'instant la même que les
// autres plaques du meuble).
export function NicheLining({
                                width,
                                height,
                                depth,
                                position,
                                hexColor,
                                imageUrl,
                                liningThickness
                            }: {
    width: number;
    height: number;
    depth: number;
    position: [number, number, number];
    hexColor: string;
    imageUrl?: string | null;
    liningThickness: number;
}) {
    const LINING = liningThickness;
    const sideDepth = depth - LINING;
    const sideZ = LINING / 2;
    const material = <TexturedMaterial hexColor={hexColor} imageUrl={imageUrl} realScale />;

    return (
        <group position={position}>
            <mesh position={[0, 0, -depth / 2 + LINING / 2]} receiveShadow>
                {/* Fond de la niche : fil vertical, comme le fond du meuble */}
                <PanelGeometry args={[width, height, LINING]} grain="vertical" />
                {material}
            </mesh>
            {[1, -1].map((side) => (
                <mesh key={`y${side}`} position={[0, side * (height / 2 - LINING / 2), sideZ]} receiveShadow>
                    <PanelGeometry args={[width, LINING, sideDepth]} />
                    {material}
                </mesh>
            ))}
            {[1, -1].map((side) => (
                <mesh key={`x${side}`} position={[side * (width / 2 - LINING / 2), 0, sideZ]} receiveShadow>
                    <PanelGeometry args={[LINING, height - 2 * LINING, sideDepth]} />
                    {material}
                </mesh>
            ))}
        </group>
    );
}

import { SHELF_PIN_HOLE_RADIUS_M, shelfPinHoles } from '@/lib/configurator/movableShelves';

// Trous de perçage d'une tablette mobile : de petits ronds noirs sur la face intérieure des deux plaques latérales de
// l'étagère, au-dessus et en dessous d'elle (voir shelfPinHoles pour leur place). Un simple repère : aucun relief, et le
// pointeur les traverse, la sélection des compartiments et des planches reste celle des zones derrière.
export function ShelfPinHoles({
    x,
    y,
    z,
    width,
    thickness,
    depth,
}: {
    // Centre de l'étagère, sa largeur entre les plaques, son épaisseur et sa profondeur (m)
    x: number;
    y: number;
    z: number;
    width: number;
    thickness: number;
    depth: number;
}) {
    return (
        <group>
            {shelfPinHoles({ x, y, z, width, thickness, depth }).map((hole, index) => (
                <mesh key={index} position={hole.position} rotation={[0, hole.rotationY, 0]} raycast={() => null}>
                    <circleGeometry args={[SHELF_PIN_HOLE_RADIUS_M, 16]} />
                    <meshBasicMaterial color="#111" />
                </mesh>
            ))}
        </group>
    );
}

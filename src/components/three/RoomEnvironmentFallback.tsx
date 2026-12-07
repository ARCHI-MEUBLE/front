import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

// Reflets calculés par three.js à partir d'une pièce virtuelle (murs, plafonniers), sans aucun fichier. Les panneaux
// lumineux de drei (<Environment><Lightformer/></Environment>) voilaient toute la scène d'un blanc laiteux.
// Réglée à l'œil sur le rendu avec le fichier .hdr : la pièce de three.js est plus lumineuse
const ROOM_INTENSITY = 0.25;

export default function RoomEnvironmentFallback({ environmentIntensity = 1 }: { environmentIntensity?: number }) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const texture = pmrem.fromScene(room, 0.04).texture;
    const previous = { environment: scene.environment, intensity: scene.environmentIntensity };
    scene.environment = texture;
    scene.environmentIntensity = environmentIntensity * ROOM_INTENSITY;
    return () => {
      scene.environment = previous.environment;
      scene.environmentIntensity = previous.intensity;
      texture.dispose();
      room.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, environmentIntensity]);

  return null;
}

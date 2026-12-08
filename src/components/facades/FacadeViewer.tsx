import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState, Suspense } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, ContactShadows, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { Archive, DoorClosed, DoorOpen, RectangleVertical } from 'lucide-react';
import { useSmoothedRotationY } from '@/components/configurator/scene/useSmoothed';
import { FacadeConfig, FacadeDrilling } from '@/types/facade';
import { WebGLFallbackMessage, WebGLGuard } from '@/components/three/WebGLGuard';
import { HINGE_HOLES_NAME } from './facadeHinges';
import { HINGE_PLATE_SIZE, exampleFurniture, hingeLayout, rotateWithDoor, type FurnitureBoard, type HingeLayout } from './facadeFurniture';

interface FacadeViewerProps {
  config: FacadeConfig;
  showGrid?: boolean;
}

export interface FacadeViewerHandle {
  captureScreenshot: () => string | null;
}

// Composant pour une face unique - accepte soit une couleur soit une texture pré-chargée
function FacadeFace({
  colorHex,
  texture,
  position,
  rotation,
  args,
  side
}: {
  colorHex: string;
  texture: THREE.Texture | null;
  position: [number, number, number];
  rotation?: [number, number, number];
  args: [number, number];
  side?: typeof THREE.FrontSide | typeof THREE.DoubleSide;
}) {
  return (
    <mesh castShadow receiveShadow position={position} rotation={rotation}>
      <planeGeometry args={args} />
      {texture ? (
        <meshStandardMaterial
          color="#ffffff"
          map={texture}
          roughness={0.7}
          metalness={0.1}
          side={side || THREE.FrontSide}
        />
      ) : (
        <meshStandardMaterial
          color={colorHex}
          roughness={0.7}
          metalness={0.1}
          side={side || THREE.FrontSide}
        />
      )}
    </mesh>
  );
}

// Composant qui charge la texture une seule fois et rend toutes les faces
function TexturedFacadeBox({
  textureUrl,
  colorHex,
  w,
  h,
  d,
  drillings,
}: {
  textureUrl: string;
  colorHex: string;
  w: number;
  h: number;
  d: number;
  drillings: FacadeDrilling[];
}) {
  // Charger la texture avec useTexture de drei (gère bien le caching et Suspense)
  const texture = useTexture(textureUrl);

  // Configurer la texture
  React.useEffect(() => {
    if (texture) {
      texture.wrapS = THREE.ClampToEdgeWrapping;
      texture.wrapT = THREE.ClampToEdgeWrapping;
      texture.anisotropy = 8;
      texture.needsUpdate = true;
    }
  }, [texture]);

  return (
    <FacadeBoxContent
      texture={texture}
      colorHex={colorHex}
      w={w}
      h={h}
      d={d}
      drillings={drillings}
    />
  );
}

// Composant qui rend la boîte avec couleur uniquement
function ColoredFacadeBox({
  colorHex,
  w,
  h,
  d,
  drillings,
}: {
  colorHex: string;
  w: number;
  h: number;
  d: number;
  drillings: FacadeDrilling[];
}) {
  return (
    <FacadeBoxContent
      texture={null}
      colorHex={colorHex}
      w={w}
      h={h}
      d={d}
      drillings={drillings}
    />
  );
}

// Contenu commun de la boîte (6 faces + perçages + bordures)
function FacadeBoxContent({
  texture,
  colorHex,
  w,
  h,
  d,
  drillings,
}: {
  texture: THREE.Texture | null;
  colorHex: string;
  w: number;
  h: number;
  d: number;
  drillings: FacadeDrilling[];
}) {
  return (
    <>
      {/* Face avant */}
      <FacadeFace
        colorHex={colorHex}
        texture={texture}
        position={[0, 0, d / 2]}
        args={[w, h]}
        side={THREE.FrontSide}
      />

      {/* Face arrière */}
      <FacadeFace
        colorHex={colorHex}
        texture={texture}
        position={[0, 0, -d / 2]}
        rotation={[0, Math.PI, 0]}
        args={[w, h]}
        side={THREE.FrontSide}
      />

      {/* Haut */}
      <FacadeFace
        colorHex={colorHex}
        texture={texture}
        position={[0, h / 2, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        args={[w, d]}
        side={THREE.DoubleSide}
      />

      {/* Bas */}
      <FacadeFace
        colorHex={colorHex}
        texture={texture}
        position={[0, -h / 2, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        args={[w, d]}
        side={THREE.DoubleSide}
      />

      {/* Gauche */}
      <FacadeFace
        colorHex={colorHex}
        texture={texture}
        position={[-w / 2, 0, 0]}
        rotation={[0, Math.PI / 2, 0]}
        args={[d, h]}
        side={THREE.DoubleSide}
      />

      {/* Droite */}
      <FacadeFace
        colorHex={colorHex}
        texture={texture}
        position={[w / 2, 0, 0]}
        rotation={[0, -Math.PI / 2, 0]}
        args={[d, h]}
        side={THREE.DoubleSide}
      />

      {/* Rendu des perçages */}
      {drillings.map((drilling: FacadeDrilling) => (
        <Drilling
          key={drilling.id}
          drilling={drilling}
          panelWidth={w}
          panelHeight={h}
          panelDepth={d}
        />
      ))}

      {/* Cadre/bordure */}
      <EdgesHelper width={w} height={h} depth={d} />
    </>
  );
}

// La façade seule, immobile : ce n'est pas une porte montée, elle ne s'ouvre pas. Les trous de charnières sont au dos.
function FacadePanel({ config }: { config: FacadeConfig }) {
  const { width, height, depth, material, drillings } = config;

  // Conversion mm -> mètres pour Three.js
  const w = width / 1000;
  const h = height / 1000;
  const d = depth / 1000;

  const colorHex = material.color_hex || '#D8C7A1';
  const textureUrl = material.texture_url || '';
  const colored = <ColoredFacadeBox colorHex={colorHex} w={w} h={h} d={d} drillings={drillings} />;

  return textureUrl.trim() !== '' ? (
    <Suspense fallback={colored}>
      <TexturedFacadeBox textureUrl={textureUrl} colorHex={colorHex} w={w} h={h} d={d} drillings={drillings} />
    </Suspense>
  ) : (
    colored
  );
}

// Même angle d'ouverture que les portes du configurateur de meubles
const DOOR_OPEN_ANGLE = Math.PI * 0.39;

// Acier des charnières
function HingeMetal({ shade = '#B9BEC5' }: { shade?: string }) {
  return <meshStandardMaterial color={shade} metalness={0.7} roughness={0.35} />;
}

// Partie de la charnière fixée à la porte : boîtier encastré au dos, corps et articulation. Tourne avec la porte.
function HingeDoorPart({ layout, holeX, y, radius, halfDepth }: { layout: HingeLayout; holeX: number; y: number; radius: number; halfDepth: number }) {
  const bodyEnd = layout.knuckle.x + layout.side * 0.004;
  const bodyLength = Math.max(0.012, Math.abs(bodyEnd - holeX));
  return (
    <group>
      {/* Boîtier : affleure au dos de la porte, fond plus sombre */}
      <mesh position={[holeX, y, -halfDepth - 0.0003]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[radius + 0.002, radius + 0.002, 0.0006, 32]} />
        <HingeMetal />
      </mesh>
      <mesh position={[holeX, y, -halfDepth - 0.0007]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[radius * 0.75, radius * 0.75, 0.0004, 32]} />
        <HingeMetal shade="#7E848B" />
      </mesh>
      {/* Corps posé sur le boîtier, jusqu'à l'articulation */}
      <mesh position={[(holeX + bodyEnd) / 2, y, -halfDepth - 0.005]} castShadow>
        <boxGeometry args={[bodyLength, 0.018, 0.008]} />
        <HingeMetal />
      </mesh>
      <mesh position={[layout.knuckle.x, y, layout.knuckle.z]} castShadow>
        <cylinderGeometry args={[0.005, 0.005, 0.022, 16]} />
        <HingeMetal shade="#A7ACB3" />
      </mesh>
    </group>
  );
}

// Partie fixée au meuble : embase vissée, et biellette jusqu'à l'articulation de la porte, recalculée à chaque image
// pour rester accrochée pendant l'ouverture
function HingeCabinetPart({ layout, y, swingRef }: { layout: HingeLayout; y: number; swingRef: React.RefObject<THREE.Group | null> }) {
  const linkRef = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const link = linkRef.current;
    if (!link) return;
    const knuckle = rotateWithDoor(layout, layout.knuckle, swingRef.current?.rotation.y ?? 0);
    const dx = knuckle.x - layout.anchor.x;
    const dz = knuckle.z - layout.anchor.z;
    link.position.set((layout.anchor.x + knuckle.x) / 2, y, (layout.anchor.z + knuckle.z) / 2);
    link.rotation.set(0, Math.atan2(-dz, dx), 0);
    link.scale.set(Math.hypot(dx, dz), 1, 1);
  });
  return (
    <group>
      <mesh position={[layout.plate.x, y, layout.plate.z]} castShadow>
        <boxGeometry args={HINGE_PLATE_SIZE} />
        <HingeMetal />
      </mesh>
      <mesh ref={linkRef} castShadow>
        <boxGeometry args={[1, 0.014, 0.008]} />
        <HingeMetal shade="#A7ACB3" />
      </mesh>
    </group>
  );
}

// Façade montée sur le meuble d'exemple, avec ses charnières : elle pivote sur le bord de ses charnières, axe sur sa
// face avant pour ne pas heurter le caisson. mountOffset : face du meuble où se vissent les embases.
function HingedFacade({ config, open, mountOffset }: { config: FacadeConfig; open: boolean; mountOffset: number }) {
  const swingRef = useRef<THREE.Group>(null);
  const layout = hingeLayout(config.width, config.depth, config.hinges.direction, mountOffset);
  const holes = config.drillings.filter((drilling) => drilling.typeName === HINGE_HOLES_NAME);
  const w = config.width / 1000;
  const h = config.height / 1000;
  const halfDepth = config.depth / 2000;
  useSmoothedRotationY(swingRef, open ? layout.side * DOOR_OPEN_ANGLE : 0);

  // Trous en % de la façade (même repère que les perçages dessinés au dos)
  const hinges = holes.map((hole) => ({
    id: hole.id,
    x: (hole.x / 100 - 0.5) * w,
    y: (hole.y / 100 - 0.5) * h,
    radius: (hole.diameter ?? 26) / 2000,
  }));

  return (
    <group>
      <group position={[layout.pivot.x, 0, layout.pivot.z]}>
        <group ref={swingRef}>
          <group position={[-layout.pivot.x, 0, -layout.pivot.z]}>
            <FacadePanel config={config} />
            {hinges.map((hinge) => (
              <HingeDoorPart key={hinge.id} layout={layout} holeX={hinge.x} y={hinge.y} radius={hinge.radius} halfDepth={halfDepth} />
            ))}
          </group>
        </group>
      </group>
      {hinges.map((hinge) => (
        <HingeCabinetPart key={hinge.id} layout={layout} y={hinge.y} swingRef={swingRef} />
      ))}
    </group>
  );
}

// Composant pour les perçages (visibles uniquement sur la face arrière)
function Drilling({
  drilling,
  panelWidth,
  panelHeight,
  panelDepth,
}: {
  drilling: FacadeDrilling;
  panelWidth: number;
  panelHeight: number;
  panelDepth: number;
}) {
  // Conversion des pourcentages en position réelle
  const xPos = (drilling.x / 100 - 0.5) * panelWidth;
  const yPos = (drilling.y / 100 - 0.5) * panelHeight;
  const zPos = -panelDepth / 2 - 0.001; // Sur la face arrière

  if (drilling.type === 'circular' || drilling.diameter) {
    // Perçage circulaire - cercle noir sur la face arrière
    const radius = (drilling.diameter || 30) / 1000 / 2;
    return (
      <mesh position={[xPos, yPos, zPos]} rotation={[0, Math.PI, 0]}>
        <circleGeometry args={[radius, 32]} />
        <meshStandardMaterial
          color="#000000"
          roughness={1}
          metalness={0}
          side={THREE.FrontSide}
        />
      </mesh>
    );
  } else if (drilling.type === 'rectangular' || (drilling.width && drilling.height)) {
    // Perçage rectangulaire - rectangle noir sur la face arrière
    const w = (drilling.width || 100) / 1000;
    const h = (drilling.height || 50) / 1000;
    return (
      <mesh position={[xPos, yPos, zPos]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial
          color="#000000"
          roughness={1}
          metalness={0}
          side={THREE.FrontSide}
        />
      </mesh>
    );
  }

  return null;
}

// Helper pour afficher les bordures
function EdgesHelper({
  width,
  height,
  depth,
}: {
  width: number;
  height: number;
  depth: number;
}) {
  const geometry = new THREE.BoxGeometry(width, height, depth);
  const edges = new THREE.EdgesGeometry(geometry);

  return (
    <lineSegments geometry={edges}>
      <lineBasicMaterial color="#000000" linewidth={2} />
    </lineSegments>
  );
}

// Grille de référence optionnelle
function Grid({ width, height }: { width: number; height: number }) {
  const divisions = 10;
  
  return (
    <group position={[0, 0, -0.01]}>
      <gridHelper
        args={[Math.max(width, height), divisions, '#E8E6E3', '#E8E6E3']}
        rotation={[Math.PI / 2, 0, 0]}
      />
    </group>
  );
}

// Planche du meuble d'exemple : teinte claire et neutre, pour que la façade reste ce qu'on regarde
function CarcassBoard({ board }: { board: FurnitureBoard }) {
  const [bw, bh, bd] = board.size;
  const edges = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(bw, bh, bd)), [bw, bh, bd]);
  return (
    <group position={board.position}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={board.size} />
        <meshStandardMaterial color="#EEEBE5" roughness={0.85} metalness={0} />
      </mesh>
      <lineSegments geometry={edges}>
        <lineBasicMaterial color="#A8A49C" />
      </lineSegments>
    </group>
  );
}

// Recule ou avance la caméra pour garder toute la façade dans le cadre quand ses dimensions changent ; l'angle de vue
// choisi par le client est conservé
function FitCamera({ width, height }: { width: number; height: number }) {
  const { camera } = useThree();
  useEffect(() => {
    const perspective = camera as THREE.PerspectiveCamera;
    const halfFov = THREE.MathUtils.degToRad(perspective.fov ?? 45) / 2;
    const aspect = perspective.aspect || 1;
    const fit = Math.max(height / 2 / Math.tan(halfFov), width / 2 / (Math.tan(halfFov) * aspect));
    camera.position.setLength(THREE.MathUtils.clamp(fit * 1.35 + 0.1, 0.6, 6));
  }, [camera, width, height]);
  return null;
}

// Composant de capture de screenshot
function ScreenshotCapture({
  onCapture,
}: {
  onCapture: (fn: () => string | null) => void;
}) {
  const { gl, scene, camera } = useThree();

  React.useEffect(() => {
    const captureScreenshot = () => {
      try {
        gl.render(scene, camera);
        const dataUrl = gl.domElement.toDataURL('image/png');
        return dataUrl;
      } catch (error) {
        console.error('Erreur lors de la capture:', error);
        return null;
      }
    };

    onCapture(captureScreenshot);
  }, [gl, scene, camera, onCapture]);

  return null;
}

// Composant principal exporté
const FacadeViewer = forwardRef<FacadeViewerHandle, FacadeViewerProps>(
  ({ config, showGrid = false }, ref) => {
    const captureRef = useRef<(() => string | null) | null>(null);

    useImperativeHandle(
      ref,
      () => ({
        captureScreenshot: () => {
          if (captureRef.current) {
            return captureRef.current();
          }
          return null;
        },
      }),
      []
    );

    const handleCapture = (fn: () => string | null) => {
      captureRef.current = fn;
    };

    // Façade posée sur un meuble d'exemple (bouton en bas à droite) : le meuble suit le montage des charnières
    const [inFurniture, setInFurniture] = useState(false);
    // Portes ouvertes sur le meuble d'exemple (bouton comme sur le configurateur de meubles) ; une façade sans
    // charnières ne s'ouvre pas, et seule elle reste immobile
    const [doorsOpen, setDoorsOpen] = useState(false);
    // Sans charnières, le bouton reste affiché (grisé) et explique pourquoi la porte ne s'ouvre pas, au lieu de
    // disparaître : « Sans perçage » est le choix par défaut, un bouton absent passerait pour un oubli
    const [noHingeNotice, setNoHingeNotice] = useState(false);
    // Au survol ou au focus, l'explication s'affiche dans le repère du bas plutôt que dans l'infobulle du navigateur,
    // qui débordait sur le panneau du prix
    const [noHingeHover, setNoHingeHover] = useState(false);
    const furniture = useMemo(
      () => (inFurniture ? exampleFurniture(config) : null),
      [inFurniture, config]
    );
    // Seconde porte jumelée : même façade, charnières et trous de l'autre côté
    const mirroredConfig = useMemo<FacadeConfig>(
      () => ({
        ...config,
        hinges: { ...config.hinges, direction: config.hinges.direction === 'left' ? 'right' : 'left' },
        drillings: config.drillings.map((drilling) => ({ ...drilling, x: 100 - drilling.x })),
      }),
      [config]
    );
    const sceneWidth = furniture ? furniture.width : config.width / 1000;
    const sceneHeight = furniture ? furniture.height : config.height / 1000;
    const floor = furniture ? furniture.bottom : -config.height / 2000;
    const hasHinges = config.hinges.type !== 'no-hole-no-hinge';
    const canOpen = furniture !== null && hasHinges;
    const open = canOpen && doorsOpen;
    const plural = (furniture?.facades.length ?? 1) > 1;
    const doorLabel = open ? `Fermer ${plural ? 'les portes' : 'la porte'}` : `Ouvrir ${plural ? 'les portes' : 'la porte'}`;
    const noHingeReason = `Sans perçage, ${plural ? "les portes ne s'ouvrent" : "la porte ne s'ouvre"} pas : choisissez des charnières à l'étape 3`;
    const explainNoHinge = (noHingeNotice || noHingeHover) && furniture !== null && !hasHinges;

    let hint = hasHinges ? 'Glissez pour tourner : les trous de charnières sont au dos' : 'Glissez pour tourner · molette pour zoomer';
    if (furniture) {
      hint = furniture.facades.length > 1 ? 'Exemple : deux portes jumelées sur un meuble non fourni' : "Meuble d'exemple, non fourni";
    }
    if (explainNoHinge) hint = noHingeReason;

    return (
      <div className="relative h-full w-full bg-am-paper">
        {/* Repère et bouton, dans le style des indications du configurateur de meubles */}
        <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex items-end justify-between gap-2 lg:inset-x-4 lg:bottom-4">
          {/* L'explication « sans perçage » passe à la ligne au lieu d'être coupée, et elle est lue par les lecteurs d'écran */}
          <div
            aria-live="polite"
            className={`min-w-0 border bg-white/95 px-3 py-1.5 text-[11px] font-medium shadow-sm ${
              explainNoHinge ? 'border-am-navy text-black' : 'truncate border-black/10 text-black/65'
            }`}
            style={{ borderRadius: '2px' }}
          >
            {hint}
          </div>
          {/* Boutons du configurateur de meubles : empilés en bas à droite */}
          <div className="pointer-events-auto flex flex-shrink-0 flex-col items-stretch gap-2">
            {furniture && (
              <button
                type="button"
                aria-pressed={canOpen ? open : undefined}
                aria-disabled={!canOpen || undefined}
                onClick={() => (canOpen ? setDoorsOpen((value) => !value) : setNoHingeNotice(true))}
                onPointerEnter={(event) => event.pointerType === 'mouse' && setNoHingeHover(true)}
                onPointerLeave={() => setNoHingeHover(false)}
                onFocus={() => setNoHingeHover(true)}
                onBlur={() => setNoHingeHover(false)}
                className={`flex h-9 items-center gap-2 border px-3 text-xs font-medium shadow-sm transition-all lg:h-10 lg:px-4 lg:text-sm ${
                  !canOpen
                    ? 'cursor-help border-black/10 bg-white text-black/35'
                    : open
                      ? 'border-am-navy bg-am-navy text-white'
                      : 'border-black/10 bg-white text-black/65 hover:border-am-navy hover:text-black'
                }`}
                style={{ borderRadius: '2px' }}
              >
                {open ? <DoorClosed className="h-4 w-4" /> : <DoorOpen className="h-4 w-4" />}
                <span>{doorLabel}</span>
              </button>
            )}
            <button
              type="button"
              aria-pressed={inFurniture}
              onClick={() => {
                setInFurniture((value) => !value);
                setDoorsOpen(false);
                setNoHingeNotice(false);
                setNoHingeHover(false);
              }}
              className={`flex h-9 items-center gap-2 border px-3 text-xs font-medium shadow-sm transition-all lg:h-10 lg:px-4 lg:text-sm ${
                inFurniture ? 'border-am-navy bg-am-navy text-white' : 'border-black/10 bg-white text-black/65 hover:border-am-navy hover:text-black'
              }`}
              style={{ borderRadius: '2px' }}
            >
              {inFurniture ? <RectangleVertical className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
              <span>{inFurniture ? 'Façade seule' : 'Voir sur un meuble'}</span>
            </button>
          </div>
        </div>

        <WebGLGuard fallback={<WebGLFallbackMessage>L&apos;aperçu 3D de la façade ne peut pas s&apos;afficher sur cet appareil. Vos réglages restent pris en compte.</WebGLFallbackMessage>}>
        <Canvas
          shadows
          dpr={[1, 2]}
          camera={{ position: [0, 0, 2], fov: 45 }}
          onCreated={({ gl }) => {
            gl.setClearColor('#FAFAF9');
            gl.toneMapping = THREE.ACESFilmicToneMapping;
            gl.toneMappingExposure = 1.0;
          }}
          gl={{ antialias: true, alpha: false, preserveDrawingBuffer: true }}
        >
          <ScreenshotCapture onCapture={handleCapture} />
          <FitCamera width={sceneWidth} height={sceneHeight} />

          <OrbitControls
            enableDamping
            minDistance={0.5}
            maxDistance={6}
            maxPolarAngle={Math.PI / 2}
            target={[0, 0, 0]}
          />

          <ambientLight intensity={0.5} />
          <hemisphereLight intensity={0.5} groundColor="#ffffff" color="#ffffff" />
          <directionalLight
            position={[3, 5, 2]}
            intensity={1.2}
            castShadow
            shadow-mapSize={[1024, 1024]}
          />

          {showGrid && (
            <Grid
              width={config.width / 1000}
              height={config.height / 1000}
            />
          )}

          {furniture ? (
            <>
              {furniture.boards.map((board, index) => (
                <CarcassBoard key={index} board={board} />
              ))}
              {furniture.facades.map((placed) => (
                <group key={placed.mirrored ? 'mirrored' : 'own'} position={[placed.x, 0, 0]}>
                  <HingedFacade
                    config={placed.mirrored ? mirroredConfig : config}
                    open={open}
                    mountOffset={furniture.hingeMountOffset}
                  />
                </group>
              ))}
            </>
          ) : (
            <FacadePanel config={config} />
          )}

          <ContactShadows
            position={[0, floor - 0.01, 0]}
            opacity={0.3}
            scale={Math.max(sceneWidth, sceneHeight) * 1.5}
            blur={2}
            far={1}
          />

        </Canvas>
        </WebGLGuard>
      </div>
    );
  }
);

FacadeViewer.displayName = 'FacadeViewer';

export default FacadeViewer;

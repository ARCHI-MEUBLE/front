import { Component, Suspense, useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { Environment } from '@react-three/drei';
import RoomEnvironmentFallback from './RoomEnvironmentFallback';

// Éclairage d'ambiance (reflets) des scènes 3D. Le fichier est servi par le site : avec preset="city", drei le
// téléchargeait sur raw.githack.com, un service tiers. Quand ce site était lent, bloqué ou injoignable depuis le réseau
// du visiteur, toute la scène plantait et le configurateur annonçait « La vue 3D ne peut pas s'afficher sur cet
// appareil » alors que WebGL marchait. C'est le fichier du preset « city » (Poly Haven, domaine public).
export const ENVIRONMENT_FILE = '/textures/environment/potsdamer_platz_1k.hdr';

// Au-delà, la connexion est jugée bloquée (filtre d'entreprise qui garde la requête sans jamais répondre)
export const ENVIRONMENT_TIMEOUT_MS = 15000;

type EnvironmentProps = Omit<ComponentProps<typeof Environment>, 'files' | 'preset' | 'children'>;

// Sans le fichier (filtre d'entreprise qui bloque les .hdr, par exemple), le meuble garde des reflets calculés par
// three.js au lieu de les perdre
function StudioEnvironment({ environmentIntensity }: EnvironmentProps) {
  return <RoomEnvironmentFallback environmentIntensity={environmentIntensity} />;
}

// Le fichier est d'abord téléchargé ici, et confié au chargeur 3D seulement s'il est arrivé : il le relit alors dans le
// cache du navigateur. Laissé au chargeur de drei, un refus levait une erreur non interceptée (console, écran d'erreur
// de Next en développement) même quand la scène s'en remettait. Une seule vérification par visite, partagée par les scènes.
let availability: Promise<boolean> | null = null;

export function checkEnvironmentFile(): Promise<boolean> {
  if (!availability) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ENVIRONMENT_TIMEOUT_MS);
    availability = fetch(ENVIRONMENT_FILE, { signal: controller.signal })
      .then(async (response) => response.ok && (await response.arrayBuffer()).byteLength > 0)
      .catch(() => false)
      .finally(() => clearTimeout(timer))
      .then((ok) => {
        if (!ok) console.warn("Éclairage d'ambiance 3D indisponible : reflets dessinés sans fichier.");
        return ok;
      });
  }
  return availability;
}

// Tests seulement : oublier la vérification mémorisée
export function resetEnvironmentCheckForTests(): void {
  availability = null;
}

// Dernier filet : un fichier arrivé mais illisible (abîmé par un proxy, par exemple)
class OptionalEnvironment extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    console.warn("Éclairage d'ambiance 3D illisible :", error.message);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

// Pendant la vérification, la scène est éclairée par ses lumières seules : le meuble ne l'attend jamais
export function SceneEnvironment(props: EnvironmentProps) {
  const [status, setStatus] = useState<'checking' | 'ready' | 'failed'>('checking');

  useEffect(() => {
    let active = true;
    checkEnvironmentFile().then((ok) => {
      if (active) setStatus(ok ? 'ready' : 'failed');
    });
    return () => {
      active = false;
    };
  }, []);

  if (status === 'checking') return null;
  if (status === 'failed') return <StudioEnvironment {...props} />;
  return (
    <OptionalEnvironment fallback={<StudioEnvironment {...props} />}>
      <Suspense fallback={null}>
        <Environment files={ENVIRONMENT_FILE} {...props} />
      </Suspense>
    </OptionalEnvironment>
  );
}

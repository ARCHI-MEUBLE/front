import { Component, type ComponentProps, type ReactNode } from 'react';
import { Environment } from '@react-three/drei';

// Éclairage d'ambiance (reflets) des scènes 3D. Le fichier est servi par le site : avec preset="city", drei le
// téléchargeait sur raw.githack.com, un service tiers. Quand ce site était lent, bloqué ou injoignable depuis le réseau
// du visiteur, toute la scène plantait et le configurateur annonçait « La vue 3D ne peut pas s'afficher sur cet
// appareil » alors que WebGL marchait. C'est le fichier du preset « city » (Poly Haven, domaine public).
export const ENVIRONMENT_FILE = '/textures/environment/potsdamer_platz_1k.hdr';

// Sans ce fichier, la scène reste dessinée avec ses lumières : seuls les reflets manquent
class OptionalEnvironment extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    console.warn("Éclairage d'ambiance 3D indisponible :", error.message);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function SceneEnvironment(props: Omit<ComponentProps<typeof Environment>, 'files' | 'preset'>) {
  return (
    <OptionalEnvironment>
      <Environment files={ENVIRONMENT_FILE} {...props} />
    </OptionalEnvironment>
  );
}

import { Component, useEffect, useState, type ErrorInfo, type ReactNode } from 'react';
import { isWebGLAvailable, WebGLUnavailableError } from '@/lib/webgl';

// Scène 3D protégée : sans WebGL, ou si la scène plante, seule la scène est remplacée par `fallback`. Avant, l'exception
// remontait jusqu'à Next.js, qui remplaçait toute la page par « Application error: a client-side exception has
// occurred » (configurateur, panier, paiement…).
//
// La scène n'est montée qu'une fois WebGL vérifié, après le premier rendu : le rendu serveur et le premier rendu du
// navigateur sont identiques (rien), sans écart d'hydratation.

interface WebGLGuardProps {
  children: ReactNode;
  // Affiché à la place de la scène quand la 3D est indisponible
  fallback?: ReactNode;
  // Prévenu une seule fois, quand la 3D est indisponible ou que la scène a planté
  onUnavailable?: (error: Error) => void;
}

class SceneBoundary extends Component<{ children: ReactNode; fallback: ReactNode; onError: (error: Error) => void }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.warn('Scène 3D indisponible :', error.message, info.componentStack ?? '');
    this.props.onError(error);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function WebGLGuard({ children, fallback = null, onUnavailable }: WebGLGuardProps) {
  const [available, setAvailable] = useState<boolean | null>(null);

  useEffect(() => {
    const ok = isWebGLAvailable();
    setAvailable(ok);
    if (!ok) onUnavailable?.(new WebGLUnavailableError());
    // Vérifié une fois au montage : onUnavailable peut changer à chaque rendu du parent
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (available === null) return null;
  if (!available) return <>{fallback}</>;
  return (
    <SceneBoundary fallback={fallback} onError={(error) => onUnavailable?.(error)}>
      {children}
    </SceneBoundary>
  );
}

// Message commun, posé à la place d'une scène 3D indisponible
export function WebGLFallbackMessage({ children }: { children?: ReactNode }) {
  return (
    <div role="status" className="flex h-full w-full items-center justify-center bg-am-paper p-6 text-center">
      <p className="m-0 max-w-sm text-sm leading-relaxed text-black/70">
        {children ?? "La vue 3D ne peut pas s'afficher sur cet appareil."}
      </p>
    </div>
  );
}

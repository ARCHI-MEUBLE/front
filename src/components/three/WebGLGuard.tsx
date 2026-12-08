import { Component, useCallback, useEffect, useState, type ErrorInfo, type ReactNode } from 'react';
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

// Contexte graphique perdu (processeur graphique planté ou à court de mémoire, onglet remis au premier plan…) : three.js
// attend que le navigateur le rende. Quand il ne revient jamais (Chrome le refuse au site après des plantages
// répétés), la scène restait blanche, sans message ni plan 2D. Passé ce délai, la scène est remontée sur un canvas neuf,
// et après MAX_SCENE_REMOUNTS essais la 3D est déclarée indisponible.
export const CONTEXT_RESTORE_WAIT_MS = 3000;
export const MAX_SCENE_REMOUNTS = 2;

export function WebGLGuard({ children, fallback = null, onUnavailable }: WebGLGuardProps) {
  const [available, setAvailable] = useState<boolean | null>(null);
  const [remounts, setRemounts] = useState(0);
  const exhausted = remounts > MAX_SCENE_REMOUNTS;

  useEffect(() => {
    const ok = isWebGLAvailable();
    setAvailable(ok);
    if (!ok) onUnavailable?.(new WebGLUnavailableError());
    // Vérifié une fois au montage : onUnavailable peut changer à chaque rendu du parent
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (exhausted) onUnavailable?.(new WebGLUnavailableError('Le navigateur a coupé la 3D sur cet appareil.'));
    // Prévenu une fois, quand les essais sont épuisés
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exhausted]);

  // Les événements de contexte ne remontent pas : on les écoute en phase de capture, sur un parent du canvas
  const watchContext = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const remountIfStillLost = () => {
      // Onglet en arrière-plan : le navigateur rend souvent le contexte au retour, on attend
      if (document.hidden) {
        timer = setTimeout(remountIfStillLost, CONTEXT_RESTORE_WAIT_MS);
        return;
      }
      console.warn('Scène 3D : contexte graphique perdu et jamais rendu, nouvel essai sur un canvas neuf');
      setRemounts((count) => count + 1);
    };
    const onLost = () => {
      clearTimeout(timer);
      timer = setTimeout(remountIfStillLost, CONTEXT_RESTORE_WAIT_MS);
    };
    const onRestored = () => clearTimeout(timer);
    node.addEventListener('webglcontextlost', onLost, true);
    node.addEventListener('webglcontextrestored', onRestored, true);
    return () => {
      clearTimeout(timer);
      node.removeEventListener('webglcontextlost', onLost, true);
      node.removeEventListener('webglcontextrestored', onRestored, true);
    };
  }, []);

  if (available === null) return null;
  if (!available || exhausted) return <>{fallback}</>;
  return (
    // display: contents : ce parent n'existe que pour écouter le canvas, il ne change pas la mise en page
    <div key={remounts} ref={watchContext} style={{ display: 'contents' }}>
      <SceneBoundary fallback={fallback} onError={(error) => onUnavailable?.(error)}>
        {children}
      </SceneBoundary>
    </div>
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

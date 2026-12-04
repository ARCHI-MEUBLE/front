import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import type * as THREE from 'three';
import StepSection from '@/components/configurator/steps/StepSection';
import type { ThreeViewerProps } from '@/components/configurator/ThreeViewer';
import ArLaunchButton from '@/components/ar/ArLaunchButton';
import AndroidArLauncher from '@/components/ar/AndroidArLauncher';
import { AR_MESSAGES, arErrorDetail, arErrorMessage } from '@/components/ar/arMessages';
import { useArDevice } from '@/components/ar/useArViewer';
import { apiClient } from '@/lib/apiClient';
import { arModelFileFromUrl, arModelPath } from '@/lib/ar/arModelFile';
import { furnitureToGlb, furnitureToUsdzUrl, prepareFurnitureForExport } from '@/lib/ar/exportFurniture';
import { isQuickLookReliable, openQuickLook } from '@/lib/ar/launchAr';
import { WebGLUnavailableError } from '@/lib/webgl';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

// Scène hors écran montée le temps d'un export (WebGL : navigateur seulement)
const FurnitureSnapshot = dynamic(() => import('@/components/ar/FurnitureSnapshot'), { ssr: false });

interface ArViewSectionProps {
  // Le meuble tel que le montre le configurateur
  furniture: ThreeViewerProps;
  // Change à chaque modification du meuble : la vue AR préparée pour une version précédente est écartée
  configKey: string;
  // Raison pour laquelle le meuble ne peut pas être montré (configuration hors limites)
  disabledReason?: string | null;
}

type QrState =
  | { status: 'loading' }
  | { status: 'ready'; image: string; link: string }
  | { status: 'error'; message: string; detail: string | null };
// Vue AR prête pour une version du meuble, créée dans le navigateur : USDZ (iPhone, iPad) ou GLB (Android). Le GLB
// d'Android n'est déposé sur le backend que si Scene Viewer en a besoin (il le télécharge lui-même) : la réalité
// augmentée dans la page et la vue 3D le lisent sur place, sans envoi à chaque réglage.
type Prepared = { key: string; usdzUrl: string } | { key: string; glb: ArrayBuffer; glbUrl: string };
type SnapshotRequest = { id: number; key: string; purpose: 'device' | 'qr' };

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];
const AR_TITLE = 'Votre meuble';

// Gardés hors du composant : la section est démontée quand on quitte l'étape Finitions. En y revenant, un meuble
// inchangé n'est ni réexporté ni redéposé.
let preparedCache: Prepared | null = null;
let uploadedCache: { key: string; file: string } | null = null;

// Dernière section des Finitions : le meuble à taille réelle dans la pièce, par la caméra du téléphone.
// La vue AR est exportée de la scène du configurateur elle-même (portes et tiroirs fermés, poignées, couleurs et
// textures comprises), pas du modèle simplifié du générateur Python.
// Sur téléphone, elle est préparée dès l'arrivée sur la section, pour que le bouton ouvre la vue AR dans le clic.
// Sur ordinateur, le bouton affiche un QR code qui ouvre ce meuble sur le téléphone (page /ar).
export default function ArViewSection({ furniture, configKey, disabledReason }: ArViewSectionProps) {
  const device = useArDevice();
  const arCapable = device === 'quick-look' || device === 'scene-viewer';

  const [snapshot, setSnapshot] = useState<SnapshotRequest | null>(null);
  const [prepared, setPrepared] = useState<Prepared | null>(() => preparedCache);
  const [failed, setFailed] = useState<{ key: string; message: string; detail: string | null } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [qr, setQr] = useState<QrState | null>(null);
  const [copied, setCopied] = useState(false);

  const requestId = useRef(0);
  const qrRequest = useRef(0);
  const latestKey = useRef(configKey);

  useEffect(() => {
    latestKey.current = configKey;
  }, [configKey]);

  // Téléphone : prépare la vue AR du meuble affiché, après un court délai (plusieurs réglages à la suite = un export)
  useEffect(() => {
    if (!arCapable || disabledReason || preparedCache?.key === configKey) return;
    const timer = window.setTimeout(() => {
      setSnapshot({ id: ++requestId.current, key: configKey, purpose: 'device' });
    }, 700);
    return () => window.clearTimeout(timer);
  }, [arCapable, configKey, disabledReason, attempt]);

  // Nouvelle vue AR prête : le fichier de la précédente n'est plus utile
  const storePrepared = useCallback((next: Prepared) => {
    const previous = preparedCache;
    if (previous && previous !== next) URL.revokeObjectURL('usdzUrl' in previous ? previous.usdzUrl : previous.glbUrl);
    preparedCache = next;
    setPrepared(next);
  }, []);

  // Le GLB d'un meuble inchangé n'est déposé qu'une fois (et le backend nomme les fichiers d'après leur contenu)
  const uploadGlb = useCallback(async (glb: ArrayBuffer | (() => Promise<ArrayBuffer>), key: string) => {
    if (uploadedCache?.key === key) return uploadedCache.file;
    const file = arModelFileFromUrl(await apiClient.arModels.upload(typeof glb === 'function' ? await glb() : glb));
    if (!file) throw new Error('Adresse du fichier 3D inattendue');
    uploadedCache = { key, file };
    return file;
  }, []);

  const showQrCode = useCallback(
    async (file: string, request: number) => {
      const link = new URL('/ar', window.location.origin);
      link.searchParams.set('m', file);
      link.searchParams.set('l', String(furniture.width));
      link.searchParams.set('p', String(furniture.depth));
      link.searchParams.set('h', String(furniture.height));
      const { toDataURL } = await import('qrcode');
      const image = await toDataURL(link.toString(), { margin: 1, width: 480, errorCorrectionLevel: 'M' });
      if (request === qrRequest.current) setQr({ status: 'ready', image, link: link.toString() });
    },
    [furniture.width, furniture.depth, furniture.height]
  );

  const handleSnapshotReady = useCallback(
    (object: THREE.Object3D) => {
      const request = snapshot;
      if (!request) return;
      const root = prepareFurnitureForExport(object);
      setSnapshot(null);

      if (request.purpose === 'qr') {
        const qrId = qrRequest.current;
        uploadGlb(() => furnitureToGlb(root), request.key)
          .then((file) => showQrCode(file, qrId))
          .catch((error) => {
            console.warn('QR code de la réalité augmentée impossible :', error instanceof Error ? error.message : error);
            if (qrId === qrRequest.current) setQr({ status: 'error', message: arErrorMessage(error), detail: arErrorDetail(error) });
          });
        return;
      }

      const stale = () => request.key !== latestKey.current;
      const fail = (error: unknown) => {
        console.warn('Vue en réalité augmentée impossible :', error instanceof Error ? error.message : error);
        if (!stale()) setFailed({ key: request.key, message: arErrorMessage(error), detail: arErrorDetail(error) });
      };
      if (device === 'quick-look') {
        furnitureToUsdzUrl(root)
          .then((usdzUrl) => {
            if (stale()) URL.revokeObjectURL(usdzUrl);
            else storePrepared({ key: request.key, usdzUrl });
          })
          .catch(fail);
      } else {
        furnitureToGlb(root)
          .then((glb) => {
            if (stale()) return;
            const glbUrl = URL.createObjectURL(new Blob([glb], { type: 'model/gltf-binary' }));
            storePrepared({ key: request.key, glb, glbUrl });
          })
          .catch(fail);
      }
    },
    [snapshot, device, uploadGlb, showQrCode, storePrepared]
  );

  // 3D indisponible sur l'appareil : la capture n'aura pas lieu, on le dit au lieu d'attendre indéfiniment
  const handleSnapshotError = useCallback(
    (error: Error) => {
      const request = snapshot;
      if (!request) return;
      setSnapshot(null);
      const reason = new WebGLUnavailableError(error.message);
      if (request.purpose === 'qr') {
        setQr({ status: 'error', message: arErrorMessage(reason), detail: arErrorDetail(error) });
        return;
      }
      if (request.key === latestKey.current) setFailed({ key: request.key, message: arErrorMessage(reason), detail: arErrorDetail(error) });
    },
    [snapshot]
  );

  const openQrCode = () => {
    const qrId = ++qrRequest.current;
    setQr({ status: 'loading' });
    setCopied(false);
    if (uploadedCache?.key === configKey) {
      showQrCode(uploadedCache.file, qrId).catch(
        (error) => qrId === qrRequest.current && setQr({ status: 'error', message: arErrorMessage(error), detail: arErrorDetail(error) })
      );
      return;
    }
    setSnapshot({ id: ++requestId.current, key: configKey, purpose: 'qr' });
  };

  const closeQrCode = () => {
    qrRequest.current++;
    setQr(null);
  };

  // Lien à envoyer soi-même (message, e-mail) quand scanner n'est pas pratique
  const copyLink = (link: string) => {
    navigator.clipboard
      ?.writeText(link)
      .then(() => setCopied(true))
      .catch(() => setCopied(false));
  };

  // iPhone : Quick Look. Android passe par AndroidArLauncher, qui vérifie le téléphone avant de lancer
  const launch = () => {
    if (prepared?.key === configKey && 'usdzUrl' in prepared) openQuickLook(prepared.usdzUrl);
  };

  let button: { label: string; onClick?: () => void; disabled?: boolean; busy?: boolean };
  let note: string | null = null;
  let detail: string | null = null;
  let androidModel: { glb: ArrayBuffer; glbUrl: string; key: string } | null = null;

  if (device === null) {
    button = { label: AR_MESSAGES.launch, disabled: true };
  } else if (disabledReason) {
    button = { label: AR_MESSAGES.launch, disabled: true };
    note = disabledReason;
  } else if (device === 'phone-without-ar') {
    button = { label: AR_MESSAGES.launch, disabled: true };
    note = AR_MESSAGES.wrongBrowser;
  } else if (device === 'desktop') {
    button = { label: AR_MESSAGES.launch, onClick: openQrCode };
    note = 'Sur ordinateur, un QR code ouvre le meuble sur votre téléphone.';
  } else if (prepared?.key === configKey) {
    button = { label: AR_MESSAGES.launch, onClick: launch };
    note = device === 'quick-look' && !isQuickLookReliable() ? `${AR_MESSAGES.tip} ${AR_MESSAGES.quickLookFallbackConfigurator}` : AR_MESSAGES.tip;
    if ('glbUrl' in prepared) androidModel = prepared;
  } else if (failed?.key === configKey) {
    button = {
      label: AR_MESSAGES.retry,
      onClick: () => {
        setFailed(null);
        setAttempt((value) => value + 1);
      },
    };
    note = failed.message;
    detail = failed.detail;
  } else {
    button = { label: AR_MESSAGES.preparing, busy: true };
  }

  // Copie constante : le rappel de dépôt ci-dessous la garde telle quelle
  const android = androidModel;
  const onLocalHost = typeof window !== 'undefined' && LOCAL_HOSTS.includes(window.location.hostname);
  // Scene Viewer (Android) ne télécharge le meuble qu'en https
  const onHttp = typeof window !== 'undefined' && window.location.protocol === 'http:';

  return (
    <StepSection title="Voir chez moi" aside="Réalité augmentée">
      <p className="text-xs leading-relaxed text-black/65">
        Posez le meuble à taille réelle dans votre pièce, avec la caméra de votre téléphone ou de votre tablette.
      </p>
      {android ? (
        <AndroidArLauncher
          key={android.key}
          glbPath={android.glbUrl}
          title={AR_TITLE}
          getSceneViewerPath={() => uploadGlb(android.glb, android.key).then(arModelPath)}
        />
      ) : (
        <>
          <ArLaunchButton {...button} />
          {note && (
            <p className="text-[11px] leading-relaxed text-black/65" role="status">
              {note}
            </p>
          )}
        </>
      )}
      {detail && <p className="break-all font-mono text-[10px] leading-relaxed text-am-wine">Détail (développement) : {detail}</p>}

      {snapshot && <FurnitureSnapshot key={snapshot.id} furniture={furniture} onReady={handleSnapshotReady} onError={handleSnapshotError} />}

      {!arCapable && (
        <Dialog open={qr !== null} onOpenChange={(open) => !open && closeQrCode()}>
          <DialogContent className="bg-white sm:max-w-[400px]">
            <DialogHeader>
              <DialogTitle>Voir chez moi</DialogTitle>
              <DialogDescription>
                Visez ce code avec l&apos;appareil photo de votre téléphone : le meuble s&apos;ouvre en réalité augmentée, à
                taille réelle.
              </DialogDescription>
            </DialogHeader>
            <div className="flex min-h-[240px] items-center justify-center">
              {qr?.status === 'ready' ? (
                // eslint-disable-next-line @next/next/no-img-element -- image générée dans la page (data:), rien à optimiser
                <img src={qr.image} alt="QR code vers la vue en réalité augmentée" width={240} height={240} />
              ) : qr?.status === 'error' ? (
                <div className="flex flex-col items-center gap-3 text-center">
                  <p className="text-sm text-black/65">{qr.message}</p>
                  {qr.detail && (
                    <p className="break-all font-mono text-[10px] leading-relaxed text-am-wine">Détail (développement) : {qr.detail}</p>
                  )}
                  <button
                    type="button"
                    onClick={openQrCode}
                    className="border border-am-navy px-4 py-2 text-xs font-medium text-am-navy transition-colors hover:bg-am-navy hover:text-white"
                    style={{ borderRadius: '2px' }}
                  >
                    {AR_MESSAGES.retry}
                  </button>
                </div>
              ) : (
                <span
                  aria-label={AR_MESSAGES.preparing}
                  role="status"
                  className="h-8 w-8 animate-spin rounded-full border-[3px] border-am-navy border-t-transparent"
                />
              )}
            </div>
            {qr?.status === 'ready' && (
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={qr.link}
                  aria-label="Lien vers la vue en réalité augmentée"
                  onFocus={(event) => event.currentTarget.select()}
                  className="min-w-0 flex-1 border border-black/10 bg-am-paper px-2 py-2 font-mono text-[11px] text-black/70"
                  style={{ borderRadius: '2px' }}
                />
                <button
                  type="button"
                  onClick={() => copyLink(qr.link)}
                  className="flex-shrink-0 border border-am-navy px-3 py-2 text-xs font-medium text-am-navy transition-colors hover:bg-am-navy hover:text-white"
                  style={{ borderRadius: '2px' }}
                >
                  {copied ? 'Lien copié' : 'Copier le lien'}
                </button>
              </div>
            )}
            {qr?.status === 'ready' && onLocalHost && (
              <p className="text-[11px] leading-relaxed text-am-wine">
                Le site est ouvert sur localhost : votre téléphone ne peut pas joindre cette adresse. Ouvrez-le avec
                l&apos;adresse réseau de l&apos;ordinateur (par exemple http://192.168.x.x:3000) puis réaffichez ce code.
                Cela suffit pour un iPhone ; Android, lui, n&apos;ouvre la réalité augmentée que depuis le site en ligne
                (https).
              </p>
            )}
            {qr?.status === 'ready' && !onLocalHost && onHttp && (
              <p className="text-[11px] leading-relaxed text-am-wine">
                Adresse en http : la réalité augmentée s&apos;ouvrira sur iPhone, mais Android ne l&apos;ouvre que depuis
                le site en ligne (https).
              </p>
            )}
          </DialogContent>
        </Dialog>
      )}
    </StepSection>
  );
}

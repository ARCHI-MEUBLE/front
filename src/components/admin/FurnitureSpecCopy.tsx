import { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { IconCheck, IconCopy, IconLoader2, IconRefresh } from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { samplesApi } from '@/lib/apiClient';
import { buildFurnitureSpec } from '@/lib/configurator/furnitureSpec';
import type { HandleModel } from '@/lib/configurator/handles';
import { displayColorName } from '@/lib/displayNames';
import { handleModelsApi } from '@/lib/handleModelsApi';

interface SpecReferences {
  handleModels: HandleModel[];
  colorNames: Map<number, string>;
  colorMaterials: Map<number, string>;
}

// Modèles de poignées et noms des teintes, chargés une fois pour toutes les fiches de la page (oublié en cas d'échec)
let referencesPromise: Promise<SpecReferences> | null = null;

function loadReferences(): Promise<SpecReferences> {
  referencesPromise ??= Promise.all([handleModelsApi.adminList(), samplesApi.adminList()])
    .then(([models, types]) => ({
      // Actifs d'abord, dans l'ordre du configurateur : le premier est la poignée d'un meuble qui n'en a pas choisi
      handleModels: [...models].sort((a, b) => Number(b.active) - Number(a.active) || a.position - b.position),
      colorNames: new Map(types.flatMap((type) => type.colors.map((color) => [color.id, displayColorName(color.name)] as const))),
      colorMaterials: new Map(types.flatMap((type) => type.colors.map((color) => [color.id, type.material] as const))),
    }))
    .catch((error: unknown) => {
      referencesPromise = null;
      throw error;
    });
  return referencesPromise;
}

interface FurnitureSpecCopyProps {
  configData: unknown;
  name?: string | null;
  orderNumber?: string | null;
  configurationId?: number | null;
  quantity?: number | null;
  unitPrice?: number | string | null;
  prompt?: string | null;
}

// Fiche texte d'un meuble commandé, à copier pour la donner à une IA. La copie n'est possible qu'une fois les noms
// des poignées et des teintes chargés : sans eux, la fiche serait fausse (poignée « standard », couleurs sans nom).
export function FurnitureSpecCopy(props: FurnitureSpecCopyProps) {
  const [references, setReferences] = useState<SpecReferences | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [copied, setCopied] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    let active = true;
    loadReferences()
      .then((loaded) => active && setReferences(loaded))
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [attempt]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const { configData, name, orderNumber, configurationId, quantity, unitPrice, prompt } = props;
  const spec = useMemo(
    () =>
      references
        ? buildFurnitureSpec({ configData, name, orderNumber, configurationId, quantity, unitPrice, prompt, ...references })
        : '',
    [references, configData, name, orderNumber, configurationId, quantity, unitPrice, prompt]
  );

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(spec);
    } catch {
      // Presse-papiers refusé (page non sécurisée, permission) : copie de la sélection du champ
      const field = textareaRef.current;
      field?.select();
      if (!field || !document.execCommand('copy')) {
        toast.error('Copie impossible : sélectionnez le texte et copiez-le à la main.');
        return;
      }
    }
    setCopied(true);
    toast.success('Fiche copiée');
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase text-muted-foreground">Fiche pour une IA</p>
          <p className="text-xs text-muted-foreground">Toutes les spécificités du meuble, à coller dans une IA.</p>
        </div>
        {failed && !references ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setFailed(false);
              setAttempt((n) => n + 1);
            }}
          >
            <IconRefresh className="mr-2 h-4 w-4" />
            Réessayer
          </Button>
        ) : (
          <Button variant="outline" size="sm" onClick={copy} disabled={!references}>
            {!references ? (
              <IconLoader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : copied ? (
              <IconCheck className="mr-2 h-4 w-4" />
            ) : (
              <IconCopy className="mr-2 h-4 w-4" />
            )}
            {copied ? 'Copiée' : 'Copier'}
          </Button>
        )}
      </div>
      {failed && !references ? (
        <p role="alert" className="text-xs text-destructive">
          Impossible de charger les modèles de poignées et les teintes : la fiche ne peut pas être préparée.
        </p>
      ) : (
        <textarea
          ref={textareaRef}
          readOnly
          value={references ? spec : 'Préparation de la fiche…'}
          aria-label={`Fiche technique de ${name || 'ce meuble'}`}
          onFocus={(event) => event.currentTarget.select()}
          className="h-56 w-full resize-y rounded-md border bg-muted p-3 font-mono text-xs leading-relaxed"
        />
      )}
    </div>
  );
}

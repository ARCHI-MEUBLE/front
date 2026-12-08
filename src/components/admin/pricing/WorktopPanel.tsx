// Onglet « Plateau » : supplément pour l'ajout d'un plateau de meuble, et sa couleur de base, choisie parmi les couleurs
// des échantillons. Le configurateur la lit (GET pricing/worktop) et l'applique au plateau tant que le client n'en
// choisit pas une autre ; « Aucune » : le plateau prend la couleur de la structure du meuble.
import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Check, Loader2 } from 'lucide-react';
import { apiClient, type SampleColor, type SampleType } from '@/lib/apiClient';
import { displayColorName, displayMaterialName } from '@/lib/displayNames';
import { pricingErrorMessage, type PricingParam } from '@/lib/pricingAdminApi';
import { ParamRow } from './ParamRow';
import { paramKey } from './gridUnits';

const COLOR_KEY = 'worktop.default.color_id';

interface WorktopPanelProps {
  // Lignes « worktop » de la grille : le supplément et la couleur de base
  params: PricingParam[];
  onSaveParam: (param: PricingParam, value: number) => Promise<void>;
}

// Couleurs de chaque matière, une seule fois chacune, triées par nom
function colorsByMaterial(materials: Record<string, SampleType[]>): Array<[string, SampleColor[]]> {
  return Object.entries(materials)
    .sort(([a], [b]) => a.localeCompare(b, 'fr'))
    .map(([material, types]): [string, SampleColor[]] => {
      const seen = new Set<number>();
      const colors = types
        .flatMap((type) => type.colors || [])
        .filter((color) => !seen.has(color.id) && !!seen.add(color.id))
        .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'fr'));
      return [material, colors];
    })
    .filter(([, colors]) => colors.length > 0);
}

export function WorktopPanel({ params, onSaveParam }: WorktopPanelProps) {
  const colorParam = params.find((param) => paramKey(param) === COLOR_KEY);
  const otherParams = params.filter((param) => param !== colorParam);
  const [materials, setMaterials] = useState<Record<string, SampleType[]> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiClient.samples
      .listPublic()
      .then((data) => {
        if (!cancelled) setMaterials(data);
      })
      .catch((err) => {
        if (!cancelled) setError(pricingErrorMessage(err, 'Couleurs des échantillons indisponibles'));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const groups = useMemo(() => (materials ? colorsByMaterial(materials) : []), [materials]);
  const selectedId = colorParam ? Math.round(colorParam.param_value) : 0;
  const selected = groups.flatMap(([, colors]) => colors).find((color) => color.id === selectedId) ?? null;

  const choose = async (id: number) => {
    if (!colorParam || id === selectedId || saving !== null) return;
    setSaving(id);
    try {
      await onSaveParam(colorParam, id);
    } catch (err) {
      toast.error(pricingErrorMessage(err, 'Couleur de base non enregistrée'));
    } finally {
      setSaving(null);
    }
  };

  const swatchClass = (active: boolean) =>
    `relative flex h-10 w-10 items-center justify-center overflow-hidden rounded-md border-2 transition-colors ${
      active ? 'border-primary ring-2 ring-primary/30' : 'border-border hover:border-primary/60'
    }`;

  return (
    <div className="space-y-6">
      {otherParams.length > 0 && (
        <ul className="divide-y" aria-label="Prix du plateau">
          {otherParams.map((param) => (
            <ParamRow key={param.id} param={param} onSave={onSaveParam} />
          ))}
        </ul>
      )}

      {colorParam && (
        <section className="space-y-3" aria-label="Couleur de base du plateau">
          <div className="space-y-0.5">
            <p className="text-sm font-medium">Couleur de base du plateau</p>
            <p className="text-xs text-muted-foreground">
              Actuelle :{' '}
              <span className="font-medium text-foreground">
                {selectedId === 0
                  ? 'aucune, le plateau prend la couleur de la structure du meuble'
                  : selected
                    ? `${displayColorName(selected.name) || 'Sans nom'}`
                    : materials
                      ? `couleur n° ${selectedId}, introuvable dans les échantillons : le plateau prend la couleur de la structure`
                      : `couleur n° ${selectedId}`}
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={() => choose(0)}
            aria-pressed={selectedId === 0}
            disabled={saving !== null}
            className={`flex items-center gap-2 rounded-md border px-3 py-2 text-sm transition-colors ${
              selectedId === 0 ? 'border-primary bg-primary/5 font-medium' : 'border-border hover:border-primary/60'
            }`}
          >
            {saving === 0 ? <Loader2 className="size-4 animate-spin" /> : selectedId === 0 && <Check className="size-4 text-primary" />}
            Aucune : couleur de la structure
          </button>

          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : !materials ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Chargement des couleurs…
            </div>
          ) : (
            groups.map(([material, colors]) => (
              <div key={material} className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">{displayMaterialName(material)}</p>
                <div className="flex flex-wrap gap-2">
                  {colors.map((color) => {
                    const active = color.id === selectedId;
                    const name = displayColorName(color.name) || 'Sans nom';
                    return (
                      <button
                        key={color.id}
                        type="button"
                        onClick={() => choose(color.id)}
                        aria-pressed={active}
                        aria-label={name}
                        title={name}
                        disabled={saving !== null}
                        className={swatchClass(active)}
                        style={{ backgroundColor: color.hex || '#D8C7A1' }}
                      >
                        {color.image_url && <img src={color.image_url} alt="" className="absolute inset-0 h-full w-full object-cover" />}
                        {saving === color.id ? (
                          <Loader2 className="relative size-4 animate-spin text-white drop-shadow" />
                        ) : (
                          active && <Check className="relative size-4 text-white drop-shadow" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </section>
      )}
    </div>
  );
}

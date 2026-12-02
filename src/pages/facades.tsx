import { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { ChevronLeft, ShoppingBag } from 'lucide-react';
import FacadeControls from '@/components/facades/FacadeControls';
import { useFacadeSettings } from '@/components/facades/facadePricing';
import { withHingeHoles } from '@/components/facades/facadeHinges';
import { useCartCount } from '@/hooks/useCartCount';
import { DEFAULT_COLOR_HEX, DEFAULT_COLOR_NAME } from '@/lib/configurator/materials';
import type { FacadeConfig, FacadeMaterial } from '@/types/facade';

// Import dynamique pour éviter les erreurs SSR avec Three.js
const FacadeViewer = dynamic(() => import('@/components/facades/FacadeViewer'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-am-paper">
      <div className="h-8 w-8 animate-spin border-2 border-am-navy border-t-transparent" style={{ borderRadius: '50%' }} />
    </div>
  ),
});

// Configuration de départ. Couleur provisoire sans prix, remplacée par la première couleur d'Échantillons dès son
// chargement : les façades utilisent les mêmes couleurs et les mêmes prix au m² que les meubles.
const INITIAL_CONFIG: FacadeConfig = {
  width: 600,
  height: 800,
  depth: 19,
  material: {
    id: 0,
    name: DEFAULT_COLOR_NAME,
    color_hex: DEFAULT_COLOR_HEX,
    texture_url: null,
    price_per_m2: 0,
  },
  hinges: { type: 'no-hole-no-hinge', count: 3, direction: 'right' },
  drillings: [],
};

// Configurateur de façades seules, sur le modèle du configurateur de meubles : vue 3D à gauche, étapes à droite
export default function FacadesPage() {
  const [materials, setMaterials] = useState<FacadeMaterial[]>([]);
  const [loading, setLoading] = useState(true);
  const [config, setConfig] = useState<FacadeConfig>(INITIAL_CONFIG);
  // Réglages publics de l'admin : prix des charnières, majoration, prix au m² par défaut, dimensions, épaisseur
  const { settings } = useFacadeSettings();
  const cartCount = useCartCount();

  // Épaisseur fixe réglée dans l'admin
  const fixedDepth = settings.fixedDepth;
  useEffect(() => {
    if (fixedDepth && fixedDepth > 0) setConfig((prev) => ({ ...prev, depth: fixedDepth }));
  }, [fixedDepth]);

  useEffect(() => {
    const fetchMaterials = async () => {
      try {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
        // Couleurs actives d'Échantillons, avec leur matière et leur prix au m² calculé par le serveur
        const response = await fetch(`${apiUrl}/backend/api/facade-colors.php`);
        const data = await response.json();
        if (data.success && data.data.length > 0) {
          setMaterials(data.data);
          setConfig((prev) => ({ ...prev, material: data.data[0] }));
        }
      } catch (error) {
        console.error('Erreur lors du chargement des couleurs :', error);
      } finally {
        setLoading(false);
      }
    };
    fetchMaterials();
  }, []);

  // Trous de charnières recalculés à chaque changement (hauteur, nombre, côté, réglages de l'admin)
  const fullConfig = useMemo(() => withHingeHoles(config, settings), [config, settings]);
  const updateConfig = (updates: Partial<FacadeConfig>) => setConfig((prev) => ({ ...prev, ...updates }));

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-am-paper">
        <div className="text-center">
          <div className="mx-auto h-8 w-8 animate-spin border-2 border-am-navy border-t-transparent" style={{ borderRadius: '50%' }} />
          <p className="mt-4 text-sm text-black/65">Chargement du configurateur…</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <Head>
        <title>Configurateur de Façades | ArchiMeuble</title>
        <meta name="description" content="Configurez vos façades sur mesure avec notre visualiseur 3D interactif" />
      </Head>

      <div className="flex min-h-screen flex-col bg-am-paper lg:h-screen lg:overflow-hidden">
        <header className="flex-shrink-0 border-b border-black/10 bg-am-paper">
          <div className="mx-auto flex h-14 items-center justify-between px-4 lg:h-16 lg:max-w-screen-2xl lg:px-6">
            <div className="flex items-center gap-3 lg:gap-4">
              <Link
                href="/"
                aria-label="Retour à l'accueil"
                className="flex h-9 w-9 items-center justify-center border border-black/10 text-black/65 transition-colors hover:border-am-navy hover:text-black lg:h-10 lg:w-10"
                style={{ borderRadius: '2px' }}
              >
                <ChevronLeft className="h-5 w-5" />
              </Link>
              <div>
                <h1 className="text-base text-black lg:text-lg">Façade sur mesure</h1>
                <p className="hidden text-xs text-black/65 sm:block">Configurateur de façades</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Link
                href="/cart"
                aria-label={`Panier, ${cartCount} article${cartCount > 1 ? 's' : ''}`}
                className="relative flex h-9 w-9 items-center justify-center border border-black/10 text-black/65 transition-colors hover:border-am-navy hover:text-black lg:h-10 lg:w-10"
                style={{ borderRadius: '2px' }}
              >
                <ShoppingBag className="h-[18px] w-[18px]" strokeWidth={1.6} />
                {cartCount > 0 && (
                  <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-am-wine font-mono text-[11px] text-white">
                    {cartCount}
                  </span>
                )}
              </Link>
              <Link href="/" className="text-base font-semibold tracking-[-0.05em] text-black lg:text-lg">
                ArchiMeuble
              </Link>
            </div>
          </div>
        </header>

        <div className="flex flex-col lg:min-h-0 lg:flex-1 lg:flex-row lg:overflow-hidden">
          <div className="sticky top-0 z-30 flex flex-col bg-am-paper lg:static lg:z-auto lg:flex-1">
            <div className="relative h-[40vh] min-h-[260px] lg:h-auto lg:flex-1">
              <div className="absolute inset-0">
                <FacadeViewer config={fullConfig} />
              </div>
            </div>
          </div>

          <FacadeControls config={fullConfig} materials={materials} settings={settings} onUpdateConfig={updateConfig} />
        </div>
      </div>
    </>
  );
}

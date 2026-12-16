import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useRouter } from 'next/router';
import dynamic from 'next/dynamic';
import type { GetServerSideProps } from 'next';
import { Seo } from '@/components/Seo';
import { breadcrumbJsonLd } from '@/lib/seo';
import { PUBLIC_PAGE_CACHE, fetchBackend } from '@/lib/backendServer';
import Link from 'next/link';
import { goToAdmin } from '@/lib/adminPath';

const ThreeViewer = dynamic(() => import('@/components/configurator/ThreeViewer'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-am-paper" style={{ minHeight: '500px' }}>
      <div className="flex flex-col items-center gap-3">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-am-navy border-t-transparent" />
        <p className="text-sm font-medium text-black/65">Chargement du studio 3D...</p>
      </div>
    </div>
  ),
});
import DimensionsPanel from '@/components/configurator/DimensionsPanel';
import StepNav from '@/components/configurator/steps/StepNav';
import StepIntro from '@/components/configurator/steps/StepIntro';
import StepHelp from '@/components/configurator/steps/StepHelp';
import StepSection from '@/components/configurator/steps/StepSection';
import DivisionSteps, { zoneAtLevel, type DivisionLevel } from '@/components/configurator/steps/DivisionSteps';
import ZoneQuickMenu from '@/components/configurator/steps/ZoneQuickMenu';
import ZoneEmptyState from '@/components/configurator/steps/ZoneEmptyState';
import ConfigRecap from '@/components/configurator/steps/ConfigRecap';
import ArViewSection from '@/components/configurator/ArViewSection';
import type { ThreeViewerProps } from '@/components/configurator/ThreeViewer';
import MountingStyleSelector from '@/components/configurator/steps/MountingStyleSelector';
import {
  CONFIG_STEPS,
  LAST_STEP,
  STEP,
  type ConfigStep,
} from '@/components/configurator/steps/steps';
import ZoneEditor, { Zone, ZoneContent, ZoneColor, stringToPanelId, PANEL_META } from '@/components/configurator/ZoneEditor';
import ZoneColorPicker from '@/components/configurator/ZoneColorPicker';
import SocleSelector from '@/components/configurator/SocleSelector';
import RoundedEdgesSelector from '@/components/configurator/RoundedEdgesSelector';
import InstallationToggle from '@/components/configurator/InstallationToggle';
import { LimitRulesProvider } from '@/components/configurator/LimitRulesContext';
import WorktopToggle from '@/components/configurator/WorktopToggle';
import MaterialSelector, { ComponentColors, type ColorComponent } from '@/components/configurator/MaterialSelector';
import PriceDisplay from '@/components/configurator/PriceDisplay';
import { cachedPriceEstimate, fetchPriceEstimate, formatPriceRange, savedQuoteFrom, type PriceEstimate, type PricedConfiguration } from '@/lib/pricing';
import { formatPrice } from '@/lib/format';
import ShareButton from '@/components/configurator/ShareButton';
import ProjectRequestDialog from '@/components/configurator/ProjectRequestDialog';
import {
  SHARE_QUERY_PARAM,
  configDataToRestore,
  configurationShareUrl,
  createConfigurationShare,
  fetchConfigurationShare,
} from '@/lib/configurator/share';
import { apiClient, isBackAllowed, type FurnitureModel, type SampleType, type SampleColor, type FurnitureColors } from '@/lib/apiClient';
import { useCustomer } from '@/context/CustomerContext';
import { ArrowLeft, ArrowRight, ChevronLeft, Box, DoorClosed, DoorOpen, EyeOff, RotateCcw, Sparkles, Undo2, Redo2, Sofa, BedDouble, Square, Lightbulb, LightbulbOff } from 'lucide-react';
import { ROOM_SCENES, type RoomScene } from '@/components/configurator/scene/Room';
import {
  IconInfoCircle,
  IconEdit,
  IconPlus,
  IconRefresh,
  IconX as IconTablerX
} from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { useHistory } from '@/hooks/useHistory';
import { 
  Dialog, 
  DialogContent, 
  DialogDescription, 
  DialogFooter, 
  DialogHeader, 
  DialogTitle 
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import toast, { Toaster } from 'react-hot-toast';
import { planResizeNotice, resizeFromPlan } from '@/lib/configurator/planDimensions';
import { useIsMobile } from '@/hooks/useIsMobile';
import {
  DEFAULT_COLOR_HEX,
  DEFAULT_COLOR_NAME,
  normalizeMaterialKey,
} from '@/lib/configurator/materials';
import {
  DEFAULT_HANDLE_DEFAULTS,
  handleFacadeKind,
  listHandleFacades,
  parseHandleDefaults,
  summarizeHandles,
  type HandleDefaults,
  type HandleModel,
} from '@/lib/configurator/handles';
import { buildFurniturePromptText } from '@/lib/configurator/promptWriter';
import { parsePromptRootZone, parsePromptWholeDoor } from '@/lib/configurator/promptZones';
import {
  DEFAULT_WORKTOP_JOINT,
  fetchWorktopDefaultColorId,
  parseWorktopJoint,
  promptHasWorktop,
  worktopColorChoice,
  type WorktopJoint,
} from '@/lib/configurator/worktop';
import { handleModelsApi } from '@/lib/handleModelsApi';
import HandleSelector, { type HandleOpeningType } from '@/components/configurator/HandleSelector';
import { normalizeZoneSplitRatios } from '@/lib/configurator/zoneUtils';
import { ConfigurationSummary } from '@/components/configurator/ConfigurationSummary';
import { computeZoneStats, findParentZone, getZoneSize, listLeafZones } from '@/lib/configurator/zoneStats';

import { getUsableWidthMm, getZoneInteriorSizeMm, ROUNDED_EDGE_DEFAULT_WIDTH_MM, ROUNDED_EDGE_DEFAULT_DEPTH_MM } from '@/lib/configurator/zoneBounds';
import { PLINTH_DEFAULT_HEIGHT_MM, parsePlinthHeight, plinthHeightMm, promptWoodPlinth } from '@/lib/configurator/plinth';

// Défonce pour plinthe (mm) : valeurs de départ, ajustables à la main dans l'étape Base & bords
const PLINTHE_DEFONCE_DEFAULT_HEIGHT_MM = 80;
const PLINTHE_DEFONCE_DEFAULT_WIDTH_MM = 40;
import { nicheDefaultColor } from '@/lib/configurator/niche';
import { displayColorName } from '@/lib/displayNames';
import { findConstraintIssues, type ConstraintIssue, type DimensionKey, type IssueKind } from '@/lib/configurator/constraints';
import { describeConstraintFix, fixConstraintIssues } from '@/lib/configurator/constraintFix';
import { setZoneFacade } from '@/lib/configurator/zoneFacades';
import { extendSelection, groupSelection, removableSelectedIds, selectableNeighborIds, selectedUnitIds, shrinkSelection } from '@/lib/configurator/zoneSelection';
import { removeSection, removeSeparators } from '@/lib/configurator/zoneRemoval';
import { applySplitRatios } from '@/lib/configurator/zoneResize';

// Pièce choisie pour la vue 3D, retenue d'une visite à l'autre
const ROOM_SCENE_KEY = 'archimeuble:room-scene';

// Au-delà de cette largeur (mm), un meuble vierge est automatiquement scindé en 2 caissons
// côte à côte — même seuil que CAISSON_LARGEUR_MAX_MM dans procedure_real.py. La largeur jugée est
// celle du caisson seul, donc sans les bords arrondis (usableWidthMm) : chaque bord arrondi est un
// bloc à part, qui ne compte pas dans la portée d'un caisson.
const CAISSON_WIDTH_THRESHOLD_MM = 1000;

// Si l'utilisateur repasse sous le seuil dans ce délai (ms) sans avoir touché au caisson
// auto-créé, celui-ci est retiré automatiquement. Passé ce délai, il devient définitif.
const CAISSON_AUTO_REMOVE_GRACE_MS = 15000;

// Nombre de caissons actuel de `zone` (1 si c'est encore une simple feuille).
function caissonCount(zone: Zone): number {
  return zone.type === 'vertical' ? (zone.children?.length ?? 1) : 1;
}

function equalCaissonRatios(count: number): number[] {
  const equalRatio = 100 / count;
  const ratios = Array(count).fill(Math.round(equalRatio));
  ratios[ratios.length - 1] += 100 - ratios.reduce((a: number, b: number) => a + b, 0);
  return ratios;
}

// Fait passer `zone` de N à N+1 caissons vides et égaux — rien d'autre ne change. Appelée en
// boucle (voir l'effet plus bas) tant que la largeur dépasse CAISSON_WIDTH_THRESHOLD_MM × N,
// que ce soit un petit glissement de curseur ou un grand saut de largeur d'un coup.
function ajouterCaisson(zone: Zone): Zone {
  const count = caissonCount(zone) + 1;
  const children: Zone[] = Array.from({ length: count }, (_, i) => ({
    id: `root-${i}`,
    type: 'leaf',
    content: 'empty',
  }));
  return {
    id: 'root',
    type: 'vertical',
    splitRatio: count === 2 ? 50 : undefined,
    splitRatios: count > 2 ? equalCaissonRatios(count) : undefined,
    children,
  };
}

// Symétrique : N vers N-1 ; repasse à une simple feuille vide si on retombe à 1 caisson.
function enleverCaisson(zone: Zone): Zone {
  const count = caissonCount(zone) - 1;
  if (count <= 1) {
    return { id: 'root', type: 'leaf', content: 'empty' };
  }
  const children: Zone[] = Array.from({ length: count }, (_, i) => ({
    id: `root-${i}`,
    type: 'leaf',
    content: 'empty',
  }));
  return {
    id: 'root',
    type: 'vertical',
    splitRatio: count === 2 ? 50 : undefined,
    splitRatios: count > 2 ? equalCaissonRatios(count) : undefined,
    children,
  };
}

// Vrai si `zone` n'a encore jamais été configurée (toujours des colonnes vides, quel que soit
// leur nombre) — condition pour laisser la gestion automatique agir dessus.
function isUntouchedCaissonTree(zone: Zone): boolean {
  if (zone.type === 'leaf') return zone.content === 'empty' && !zone.children;
  return zone.type === 'vertical' && !!zone.children?.length
    && zone.children.every((c) => c.type === 'leaf' && c.content === 'empty' && !c.children);
}

// Une seule façade par endroit : prévient quand une porte ou un tiroir superposé a été retiré
function notifyRemovedFacades(removed: number) {
  if (removed === 1) toast('La porte ou le tiroir qui se superposait a été retiré.');
  else if (removed > 1) toast(`${removed} portes ou tiroirs qui se superposaient ont été retirés.`);
}

type SeoModel = Pick<FurnitureModel, 'id' | 'name' | 'description' | 'image_url'>;

// Titre et description d'un modèle, pour Google et les aperçus de partage
function modelSeo(model: SeoModel) {
  return {
    title: `${model.name} sur mesure, à configurer en 3D — ArchiMeuble`,
    description:
      model.description ||
      `Configurez votre ${model.name.toLowerCase()} sur mesure en 3D : dimensions, matériaux, couleurs et façades. Fabriqué et posé par nos menuisiers à Lille.`,
  };
}

interface ConfiguratorRouteProps {
  // Modèle lu par le serveur : titre, description et image sont dans la page dès son arrivée, ce que lisent Google
  // et les aperçus de liens partagés (WhatsApp, Facebook… n'exécutent pas le JavaScript). null : backend
  // injoignable ou adresse sans modèle, la page garde son titre calculé dans le navigateur.
  seoModel: SeoModel | null;
  noindex: boolean;
}

export const getServerSideProps: GetServerSideProps<ConfiguratorRouteProps> = async ({ params, query, res }) => {
  const fromAdmin = Boolean(query.adminMode || query.fromAdmin);
  const id = Number(params?.id);
  if (!Number.isInteger(id) || id <= 0) return { props: { seoModel: null, noindex: true } };

  const result = await fetchBackend(`/backend/api/models.php?id=${id}`);
  // Modèle supprimé : vraie 404, Google le retire de son index (l'administration garde son propre affichage d'erreur)
  if (result.status === 'not-found' && !fromAdmin) return { notFound: true };
  const data = result.status === 'ok' ? (result.data as Partial<SeoModel>) : null;
  const seoModel =
    data && typeof data.name === 'string'
      ? { id, name: data.name, description: data.description ?? null, image_url: data.image_url ?? null }
      : null;

  // Page publique sans réglage propre à un visiteur (seul ?partage= peut s'ajouter) : mise en cache par le CDN
  const publicUrl = Object.keys(query).every((key) => key === 'id' || key === SHARE_QUERY_PARAM);
  if (seoModel && publicUrl && !fromAdmin) res.setHeader('Cache-Control', PUBLIC_PAGE_CACHE);
  return { props: { seoModel, noindex: fromAdmin } };
};

export default function ConfiguratorRoute({ seoModel, noindex }: ConfiguratorRouteProps) {
  return (
    <>
      {seoModel && (
        <Seo
          {...modelSeo(seoModel)}
          image={seoModel.image_url}
          noindex={noindex}
          jsonLd={breadcrumbJsonLd([
            { name: 'Accueil', path: '/' },
            { name: 'Nos modèles', path: '/models' },
            { name: seoModel.name, path: `/configurator/${seoModel.id}` },
          ])}
        />
      )}
      <ConfiguratorPage serverSeo={seoModel !== null} />
    </>
  );
}

function ConfiguratorPage({ serverSeo }: { serverSeo: boolean }) {
  const router = useRouter();
  const { id, mode, configId: queryConfigId, adminMode, modelId, fromAdmin } = router.query;
  const { customer, isAuthenticated } = useCustomer();
  const [isAdmin, setIsAdmin] = useState(false);
  const isAdminCreateModel = adminMode === 'createModel';
  const isAdminEditModel = adminMode === 'editModel';
  const isMobile = useIsMobile();

  const [isCreateModelDialogOpen, setIsCreateModelDialogOpen] = useState(false);
  const [showModelCreatedModal, setShowModelCreatedModal] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [, setIsSavingModel] = useState(false);
  const [availableCategories, setAvailableCategories] = useState<any[]>([]);


  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const response = await fetch('/backend/api/categories.php?active=true');
        if (response.ok) {
          const data = await response.json();
          if (data.categories) {
            setAvailableCategories(data.categories);
            if (isAdminCreateModel && data.categories.length > 0 && !modelForm.category) {
              setModelForm(prev => ({ ...prev, category: data.categories[0].slug }));
            }
          }
        }
      } catch (error) {
        console.error("Erreur chargement categories configurateur:", error);
      }
    };
    fetchCategories();
  }, [isAdminCreateModel]);

  // Pas de prix dans le formulaire : le backend calcule celui du modèle depuis sa configuration
  const [modelForm, setModelForm] = useState({
    name: '',
    description: '',
    category: 'dressing',
    imageUrl: ''
  });

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('image', file);

    try {
      setIsUploading(true);
      const response = await fetch('/api/admin/upload-model-image', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('❌ Erreur serveur upload:', errorText);
        throw new Error('Erreur lors de l\'upload');
      }

      const data = await response.json();
      if (data.success) {
        setModelForm({ ...modelForm, imageUrl: data.url });
        toast.success('Image mise en ligne !');
      }
    } catch (err) {
      console.error('💥 Exception upload:', err);
      toast.error('Échec de l\'upload de l\'image');
    } finally {
      setIsUploading(false);
    }
  };

  const isEditMode = mode === 'edit' && queryConfigId;
  // Lecture seule : une configuration enregistrée (?configId=) ou un meuble partagé (?partage=, ouvert depuis l'admin
  // « Demandes & devis »), sans rien modifier ni écraser la sauvegarde locale du visiteur
  const isViewMode = mode === 'view' && (queryConfigId || typeof router.query[SHARE_QUERY_PARAM] === 'string');
  const configIdToEdit = queryConfigId ? Number(queryConfigId) : null;

  // Session admin vérifiée par le backend : ?fromAdmin=true seul (que n'importe qui peut taper) ne suffit pas pour les
  // réglages réservés à l'admin, comme « Ignorer les limites physiques »
  const [hasAdminSession, setHasAdminSession] = useState(false);

  useEffect(() => {
    const checkAdmin = async () => {
      if (fromAdmin === 'true') {
        setIsAdmin(true);
      }

      try {
        const data = await apiClient.adminAuth.getSession();
        if (data.admin) {
          setIsAdmin(true);
          setHasAdminSession(true);
        }
      } catch (e) {
        if (!(e instanceof Error && 'statusCode' in e && e.statusCode === 401)) {
          console.error('❌ Erreur lors de la vérification admin:', e);
        }
      }
    };
    checkAdmin();
  }, [fromAdmin]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('configurator-sticky');
    return () => root.classList.remove('configurator-sticky');
  }, []);

  const localStorageKey = useMemo(() => `configurator_config_${id}`, [id]);

  const [initialConfig, setInitialConfig] = useState<{
    width: number;
    height: number;
    depth: number;
    socle: string;
    // Hauteur du caisson bois (mm) ; absente : 100
    socleHeight?: number;
    roundedLeft?: boolean;
    roundedLeftWidth?: number;
    roundedLeftDepth?: number;
    roundedRight?: boolean;
    roundedRightWidth?: number;
    roundedRightDepth?: number;
    worktop?: boolean;
    worktopJoint?: WorktopJoint;
    rootZone: Zone;
    finish: string;
    doorType?: 'none' | 'single' | 'double';
    doorSide?: 'left' | 'right';
  } | null>(null);

  const [model, setModel] = useState<FurnitureModel | null>(null);
  const [loading, setLoading] = useState(true);
  const [editingConfiguration, setEditingConfiguration] = useState<any>(null);
  const [generating, setGenerating] = useState(false);
  const [showRestoreDialog, setShowRestoreDialog] = useState(false);
  const [pendingRestoreConfig, setPendingRestoreDialog] = useState<any>(null);
  const [editingConfigId, setEditingConfigId] = useState<number | null>(null);
  const [editingConfigName, setEditingConfigName] = useState<string>('');
  const [initialConfigApplied, setInitialConfigApplied] = useState(false);

  const [templatePrompt, setTemplatePrompt] = useState<string | null>(null);

  const [width, setWidth] = useState(1500);
  const [height, setHeight] = useState(730);
  const [depth, setDepth] = useState(500);
  const [socle, setSocle] = useState('none');
  // Hauteur (mm) du caisson bois : 80, 100, 120 ou 150 (voir lib/configurator/plinth.ts). Sans effet hors caisson bois.
  const [socleHeight, setSocleHeight] = useState<number>(PLINTH_DEFAULT_HEIGHT_MM);
  const [roundedLeft, setRoundedLeft] = useState(false);
  const [roundedLeftWidth, setRoundedLeftWidth] = useState(ROUNDED_EDGE_DEFAULT_WIDTH_MM);
  const [roundedLeftDepth, setRoundedLeftDepth] = useState(ROUNDED_EDGE_DEFAULT_DEPTH_MM);
  const [roundedRight, setRoundedRight] = useState(false);
  const [roundedRightWidth, setRoundedRightWidth] = useState(ROUNDED_EDGE_DEFAULT_WIDTH_MM);
  const [roundedRightDepth, setRoundedRightDepth] = useState(ROUNDED_EDGE_DEFAULT_DEPTH_MM);
  // Défonce pour plinthe (mm) : seulement affichée/utile pour un caisson bois (socle === 'wood')
  const [plintheDefonceHeight, setPlintheDefonceHeight] = useState(PLINTHE_DEFONCE_DEFAULT_HEIGHT_MM);
  const [plintheDefonceWidth, setPlintheDefonceWidth] = useState(PLINTHE_DEFONCE_DEFAULT_WIDTH_MM);
  // Plateau de meuble (étape Base & bords) : une planche posée sur le dessus, comprise dans la hauteur totale comme le
  // socle (voir lib/configurator/worktop.ts)
  const [worktop, setWorktop] = useState(false);
  // Jonction du plateau avec les portes, en applique seulement : il avance sur leur façade, ou elles montent le couvrir
  const [worktopJoint, setWorktopJoint] = useState<WorktopJoint>(DEFAULT_WORKTOP_JOINT);
  // Couleur de base du plateau réglée dans l'admin (Prix & livraison > Plateau) ; null : celle de la structure
  const [worktopDefaultColorId, setWorktopDefaultColorId] = useState<number | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetchWorktopDefaultColorId(controller.signal).then((id) => {
      if (!controller.signal.aborted) setWorktopDefaultColorId(id);
    });
    return () => controller.abort();
  }, []);
  // Largeur réellement disponible pour poser portes/cloisons : la largeur déclarée (width), réduite
  // du côté gauche et/ou droit selon les bords avant arrondis actifs. À utiliser pour toute
  // disposition interne (ZoneEditor, DivisionSteps, taille affichée d'un compartiment...), jamais
  // pour l'enveloppe extérieure (récap, prix, export) qui reste sur `width`.
  const usableWidthMm = getUsableWidthMm(width, roundedLeft ? roundedLeftWidth : 0, roundedRight ? roundedRightWidth : 0);
  const [finish, setFinish] = useState('Aggloméré');
  const [color, setColor] = useState(DEFAULT_COLOR_HEX);
  const [colorLabel, setColorLabel] = useState('Aggloméré naturel');
  const [selectedColorId, setSelectedColorId] = useState<number | null>(null);
  const [selectedColorImage, setSelectedColorImage] = useState<string | null>(null);
  const [materialsMap, setMaterialsMap] = useState<Record<string, SampleType[]>>({});
  const [materialsLoading, setMaterialsLoading] = useState(false);
  const [priceEstimate, setPriceEstimate] = useState<PriceEstimate | null>(null);
  // Message du backend quand le prix ne peut pas être calculé : on affiche « Prix indisponible », jamais l'ancien prix
  const [priceError, setPriceError] = useState<string | null>(null);
  // Modèles de poignées de l'admin, et le choix pour tout le meuble (config_data.handles). Le choix d'une porte ou
  // d'un tiroir vit dans sa zone (handleModelId, handleOrientation).
  const [handleModels, setHandleModels] = useState<HandleModel[]>([]);
  const [handleModelsLoading, setHandleModelsLoading] = useState(true);
  const [handleDefaults, setHandleDefaults] = useState<HandleDefaults>(DEFAULT_HANDLE_DEFAULTS);
  // Étape Poignées : type d'ouverture choisi, propre à cette étape et non enregistré ; les tuiles ouvrent le menu
  // des poignées, restreint par forme. « Système push » écrit directement dans handleDefaults
  // (noHandles) ou dans la zone sélectionnée (handleHidden, voir handles.ts) : un vrai retrait, enregistré comme le reste.
  const [openingType, setOpeningType] = useState<HandleOpeningType | null>(null);

  const [doorsOpen, setDoorsOpen] = useState(true);
  const [showDecorations, setShowDecorations] = useState(true);
  // Affichage seulement (non enregistré) : sans les tiroirs, on voit mieux les séparations
  const [hideFacades, setHideFacades] = useState(false);
  // Pièce de la vue 3D : préférence d'affichage du visiteur, gardée dans son navigateur (pas dans la config)
  const [roomScene, setRoomScene] = useState<RoomScene>('neutral');
  // Salon, Chambre : lampes allumées (ambiance du soir) ou éteintes (lumière du jour)
  const [roomLightsOn, setRoomLightsOn] = useState(false);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(ROOM_SCENE_KEY);
      if (ROOM_SCENES.some((s) => s.id === saved)) setRoomScene(saved as RoomScene);
    } catch {}
  }, []);
  const chooseRoomScene = useCallback((scene: RoomScene) => {
    setRoomScene(scene);
    try {
      localStorage.setItem(ROOM_SCENE_KEY, scene);
    } catch {}
  }, []);
  const doorsOpenRef = useRef(doorsOpen);
  const [doorType, setDoorType] = useState<'none' | 'single' | 'double'>('none');
  const [doorSide, setDoorSide] = useState<'left' | 'right'>('left');
  const [mountingStyle, setMountingStyle] = useState<'applique' | 'encastre'>('applique');
  // Pose et montage chez le client (Finitions) : ajoutés au prix du meuble par le backend
  const [installation, setInstallation] = useState(false);

  useEffect(() => {
    doorsOpenRef.current = doorsOpen;
  }, [doorsOpen]);

  const [useMultiColor, setUseMultiColor] = useState(false);
  const [componentColors, setComponentColors] = useState<ComponentColors>({
    structure: { colorId: null, hex: null },
    drawers: { colorId: null, hex: null },
    doors: { colorId: null, hex: null },
    shelves: { colorId: null, hex: null },
    back: { colorId: null, hex: null },
    base: { colorId: null, hex: null },
  });

  const {
    state: rootZone,
    setState: setRootZone,
    undo: undoZone,
    redo: redoZone,
    canUndo: canUndoZone,
    canRedo: canRedoZone,
  } = useHistory<Zone>({
    id: 'root',
    type: 'leaf',
    content: 'empty',
  }, { maxHistory: 30 });

  // Avec N caissons (S = N-1 séparations), on en ajoute un dès que la largeur dépasse
  // CAISSON_WIDTH_THRESHOLD_MM × N (même seuil que CAISSON_LARGEUR_MAX_MM dans
  // procedure_real.py) — un cran à la fois, via ajouterCaisson/enleverCaisson, en boucle pour
  // couvrir aussi bien un petit glissement de curseur qu'un grand saut de largeur d'un coup.
  // La largeur comparée au seuil est `usableWidthMm` : la largeur déclarée moins celle des bords
  // arrondis actifs, qui sont chacun un bloc en plus du caisson et ne comptent donc pas dedans.
  //
  // AJOUT et RETRAIT n'ont pas la même règle : tant que la structure ne contient toujours que
  // des colonnes vides (isUntouchedCaissonTree — qu'elle ait été posée par l'automatique ou à la
  // main dans le menu Diviser), on continue d'AJOUTER un caisson dès que c'est nécessaire — même
  // sur une cloison posée manuellement (ex. à 800mm, en dessous du seuil) — pour ne jamais
  // laisser un caisson dépasser le seuil. Le RETRAIT, lui, reste limité au délai de grâce
  // suivant le dernier ajustement AUTOMATIQUE : on ne retire jamais une cloison posée
  // manuellement, seulement ce qu'on vient nous-mêmes de faire. justAutoChangedRef distingue
  // "rootZone vient de changer parce qu'on l'a fait nous-mêmes" d'un changement manuel (menu
  // Diviser, contenu ajouté...), qui désarme le retrait automatique sans toucher à l'ajout.
  const autoCaissonPendingRef = useRef(false);
  const justAutoChangedRef = useRef(false);
  const prevRootZoneRef = useRef<Zone | null>(null);
  const caissonTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // "rootZone a-t-il changé depuis le rendu précédent" (pas juste "l'effet s'exécute" — il
    // s'exécute aussi pour un simple changement de largeur, où rootZone n'a pas bougé). Et si
    // oui, est-ce nous qui l'avons changé, ou une action manuelle ?
    const rootZoneChangedExternally = prevRootZoneRef.current !== null
      && rootZone !== prevRootZoneRef.current
      && !justAutoChangedRef.current;
    justAutoChangedRef.current = false;
    prevRootZoneRef.current = rootZone;

    const isBlankLeaf = rootZone.type === 'leaf' && rootZone.content === 'empty' && !rootZone.children;
    if (isBlankLeaf) {
      // Plus aucune ambiguïté possible : rien n'est configuré, le meuble est reparti de zéro
      // (verrouillé ou pas avant) — on peut donc regérer automatiquement, retrait compris.
      autoCaissonPendingRef.current = true;
    } else if (rootZoneChangedExternally) {
      // Ce changement de structure ne vient pas de nous : action manuelle. On ne retire plus
      // rien tant qu'on n'aura pas nous-mêmes retouché la structure depuis.
      autoCaissonPendingRef.current = false;
    }
    if (!isUntouchedCaissonTree(rootZone)) return;

    let zone = rootZone;
    let count = caissonCount(zone);
    let changed = false;

    while (usableWidthMm > CAISSON_WIDTH_THRESHOLD_MM * count) {
      zone = ajouterCaisson(zone);
      count = caissonCount(zone);
      changed = true;
    }
    if (autoCaissonPendingRef.current) {
      while (count > 1 && usableWidthMm <= CAISSON_WIDTH_THRESHOLD_MM * (count - 1)) {
        zone = enleverCaisson(zone);
        count = caissonCount(zone);
        changed = true;
      }
    }

    if (!changed) return;

    justAutoChangedRef.current = true;
    setRootZone(zone);
    autoCaissonPendingRef.current = true;

    if (caissonTimerRef.current) clearTimeout(caissonTimerRef.current);
    caissonTimerRef.current = setTimeout(() => {
      autoCaissonPendingRef.current = false;
      caissonTimerRef.current = null;
    }, CAISSON_AUTO_REMOVE_GRACE_MS);
  }, [usableWidthMm, rootZone, setRootZone]);

  useEffect(() => () => {
    if (caissonTimerRef.current) clearTimeout(caissonTimerRef.current);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
        e.preventDefault();
        if (canUndoZone) undoZone();
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
        e.preventDefault();
        if (canRedoZone) redoZone();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [canUndoZone, canRedoZone, undoZone, redoZone]);

  const [selectedZoneIds, setSelectedZoneIds] = useState<string[]>(['root']);

  const [selectedPanelIds, setSelectedPanelIds] = useState<Set<string>>(new Set());
  const [deletedPanelIds, setDeletedPanelIds] = useState<Set<string>>(new Set());

  // Le menu sur clic n'existe que sur grand écran : en dessous, les planches ne se choisissent pas
  const [wideViewer, setWideViewer] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(min-width: 1024px)');
    const update = () => setWideViewer(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  const toggleSelectedPanelsDeleted = useCallback((action: 'delete' | 'restore') => {
    // Une planche intérieure retirée réunit les deux sections qu'elle séparait (au lieu d'être seulement
    // cachée) ; les panneaux extérieurs, eux, restent simplement masqués
    const separatorIds = Array.from(selectedPanelIds).filter(id => id.startsWith('separator-'));
    if (action === 'delete' && separatorIds.length > 0) {
      const result = removeSeparators(rootZone, separatorIds);
      if (result.removed > 0) {
        setRootZone(result.root);
        toast.success(result.removed > 1 ? 'Planches retirées : les sections sont réunies' : 'Planche retirée : les deux sections sont réunies');
      }
      if (result.blocked > 0) {
        toast.error("Cette planche sépare deux zones elles-mêmes découpées : supprimez d'abord les sections de l'une d'elles.");
      }
    }

    setDeletedPanelIds(prev => {
      const next = new Set(prev);
      selectedPanelIds.forEach(panelId => {
        if (action === 'delete') {
          if (!panelId.startsWith('separator-')) next.add(panelId);
        } else {
          next.delete(panelId);
        }
      });
      return next;
    });
    if (action === 'delete') setSelectedPanelIds(new Set());
  }, [selectedPanelIds, rootZone, setRootZone]);

  // Configurations enregistrées avant ce changement : une planche intérieure « retirée » y était seulement
  // cachée. On réunit ses deux sections une fois la configuration chargée.
  // Une planche entre deux zones découpées ne peut pas être fusionnée : elle reste cachée comme avant.
  useEffect(() => {
    const legacySeparators = Array.from(deletedPanelIds).filter(id => id.startsWith('separator-'));
    if (legacySeparators.length === 0) return;
    const result = removeSeparators(rootZone, legacySeparators);
    const kept = new Set(result.blockedIds);
    const dropped = legacySeparators.filter(id => !kept.has(id));
    if (dropped.length === 0) return;
    if (result.removed > 0) setRootZone(result.root);
    setDeletedPanelIds(prev => new Set(Array.from(prev).filter(id => !dropped.includes(id))));
  }, [deletedPanelIds, rootZone, setRootZone]);

  // Cloison ou étagère glissée dans la vue 3D (relâchement de la poignée) : une seule étape d'historique
  const handleDividerResize = useCallback((zoneId: string, ratios: number[]) => {
    setRootZone(prev => applySplitRatios(prev, zoneId, ratios));
  }, [setRootZone]);

  // Clic sur une planche dans la vue 3D : elle seule est choisie, son menu remplace celui de la zone
  const handlePanelSelect = useCallback((panelId: string | null) => {
    setSelectedPanelIds(panelId ? new Set([panelId]) : new Set());
    if (panelId) setSelectedZoneIds([]);
  }, []);

  const hasZoneSpecificDoors = useMemo(() => {
    const checkZone = (zone: Zone): boolean => {
      if (zone.type === 'leaf' && (zone.content === 'door' || zone.content === 'door_right' || zone.content === 'door_double' || zone.content === 'sliding_door')) {
        return true;
      }
      if (zone.children) {
        return zone.children.some(child => checkZone(child));
      }
      return false;
    };
    return checkZone(rootZone);
  }, [rootZone]);

  const findZone = useCallback((zone: Zone, targetId: string | null): Zone | null => {
    if (!targetId) return null;
    if (zone.id === targetId) return zone;
    if (zone.children) {
      for (const child of zone.children) {
        const found = findZone(child, targetId);
        if (found) return found;
      }
    }
    return null;
  }, []);

  const selectedZone = useMemo(() => findZone(rootZone, selectedZoneIds[0] || null), [rootZone, selectedZoneIds, findZone]);

  const setZoneContent = useCallback((zoneId: string, content: ZoneContent) => {
    const { root, removed } = setZoneFacade(rootZone, zoneId, content);
    setRootZone(root);
    notifyRemovedFacades(removed);
  }, [rootZone]);

  const toggleZoneLight = useCallback((zoneId: string) => {
    const updateZone = (z: Zone): Zone => {
      if (z.id === zoneId && z.type === 'leaf') {
        return { ...z, hasLight: !z.hasLight };
      }
      if (z.children) {
        return { ...z, children: z.children.map(updateZone) };
      }
      return z;
    };
    setRootZone(updateZone(rootZone));
  }, [rootZone]);

  const toggleZoneCableHole = useCallback((zoneId: string) => {
    const updateZone = (z: Zone): Zone => {
      if (z.id === zoneId && z.type === 'leaf') {
        return { ...z, hasCableHole: !z.hasCableHole };
      }
      if (z.children) {
        return { ...z, children: z.children.map(updateZone) };
      }
      return z;
    };
    setRootZone(updateZone(rootZone));
  }, [rootZone]);

  const toggleZoneDressing = useCallback((zoneId: string) => {
    const updateZone = (z: Zone): Zone => {
      if (z.id === zoneId && z.type === 'leaf') {
        return { ...z, hasDressing: !z.hasDressing };
      }
      if (z.children) {
        return { ...z, children: z.children.map(updateZone) };
      }
      return z;
    };
    setRootZone(updateZone(rootZone));
  }, [rootZone]);

  const groupZones = useCallback((zoneIds: string[], forceContent?: ZoneContent) => {
    if (zoneIds.length <= 1) return;

    const result = groupSelection(rootZone, zoneIds, forceContent);
    if (result.error) {
      toast.error("Ces compartiments ne peuvent pas recevoir une porte commune.");
      return;
    }

    setRootZone(result.root);
    setSelectedZoneIds(result.groupId ? [result.groupId] : []);
    toast.success(forceContent ? "Porte ajoutée sur l'ensemble sélectionné" : 'Zones groupées avec succès');
    notifyRemovedFacades(result.removed);
  }, [rootZone]);

  // Supprimer une section : sa voisine (au-dessus ou à gauche, sinon en dessous ou à droite) prend sa place
  const deleteSection = useCallback((zoneId: string) => {
    const result = removeSection(rootZone, zoneId);
    if (!result.root) return;
    setRootZone(result.root);
    setSelectedZoneIds([result.keptId]);
    setSelectedPanelIds(new Set());
    toast.success('Section supprimée (Ctrl+Z pour annuler)');
  }, [rootZone, setRootZone]);

  const setZoneDoorContent = useCallback((zoneId: string, content: ZoneContent) => {
    const { root, removed } = setZoneFacade(rootZone, zoneId, content);
    setRootZone(root);
    notifyRemovedFacades(removed);
  }, [rootZone]);

  const setZoneColor = useCallback((zoneId: string, zoneColor: ZoneColor) => {
    const updateZone = (z: Zone): Zone => {
      if (z.id === zoneId) {
        if (!zoneColor.hex) {
          const { zoneColor: _, ...rest } = z;
          return rest as Zone;
        }
        return { ...z, zoneColor };
      }
      if (z.children) {
        return { ...z, children: z.children.map(updateZone) };
      }
      return z;
    };
    setRootZone(updateZone(rootZone));
  }, [rootZone]);

  const isSelectedZoneColorizable = useMemo(() => {
    if (!selectedZone) return false;

    const colorableContents = ['drawer', 'push_drawer', 'door', 'door_right', 'door_double', 'sliding_door', 'push_door', 'push_door_right', 'mirror_door', 'mirror_door_right', 'niche'];

    if (selectedZone.type === 'leaf' && colorableContents.includes(selectedZone.content || '')) {
      return true;
    }

    if (selectedZone.doorContent && colorableContents.includes(selectedZone.doorContent as string)) {
      return true;
    }

    return false;
  }, [selectedZone]);

  const shelfCount = useMemo(() => {
    if (!rootZone || !rootZone.children) return 0;
    const countHorizontalDivisions = (zone: Zone): number => {
      if (zone.type === 'horizontal' && zone.children) {
        return zone.children.length - 1;
      }
      if (zone.children) {
        return zone.children.reduce((sum, child) => sum + countHorizontalDivisions(child), 0);
      }
      return 0;
    };
    return countHorizontalDivisions(rootZone);
  }, [rootZone]);

  // Mansarde (M2) et sous-escalier (M3) : rendus en buffet. Ne dépend plus du modèle généré par le serveur, qui n'est
  // fait qu'à l'enregistrement.
  const furnitureStructure = useMemo(
    () => ({
      isBuffet: templatePrompt?.startsWith('M2') || templatePrompt?.startsWith('M3'),
      shelfCount,
    }),
    [templatePrompt, shelfCount]
  );

  // Couleur du plateau : choix du client, sinon couleur de base de l'admin ; null : celle de la structure. Ajoutée aux
  // couleurs par partie envoyées à la vue 3D, au calcul du prix, à l'enregistrement et à la génération.
  const worktopColor = useMemo(() => {
    const adminDefault =
      worktopDefaultColorId === null
        ? null
        : Object.values(materialsMap).flatMap((types) => types.flatMap((type) => type.colors || [])).find((option) => option.id === worktopDefaultColorId) ?? null;
    return worktopColorChoice(componentColors.worktop, adminDefault);
  }, [componentColors.worktop, materialsMap, worktopDefaultColorId]);
  const componentColorsWithWorktop = useMemo<ComponentColors>(
    () => (worktop && worktopColor ? { ...componentColors, worktop: worktopColor } : componentColors),
    [worktop, worktopColor, componentColors]
  );

  // Meuble exporté pour la réalité augmentée (section « Voir chez moi ») : celui de la vue 3D, sans pièce ni sélection
  const arFurniture = useMemo<ThreeViewerProps>(() => ({
    width,
    height,
    depth,
    color,
    imageUrl: selectedColorImage,
    hasSocle: socle !== 'none',
    socle,
    socleHeightMm: plinthHeightMm(socle, socleHeight),
    hasWorktop: worktop,
    worktopJoint,
    roundedLeft,
    roundedLeftWidth,
    roundedLeftDepth,
    roundedRight,
    roundedRightWidth,
    roundedRightDepth,
    rootZone,
    isBuffet: templatePrompt?.startsWith('M2') || templatePrompt?.startsWith('M3'),
    componentColors: componentColorsWithWorktop,
    useMultiColor,
    doorType,
    doorSide,
    mountingStyle,
    deletedPanelIds,
    // Poignées : dans configKey aussi, un autre modèle ou sens de pose refait l'export
    handleModels,
    handleDefaults,
  }), [width, height, depth, color, selectedColorImage, socle, socleHeight, worktop, worktopJoint, roundedLeft, roundedLeftWidth, roundedLeftDepth, roundedRight, roundedRightWidth, roundedRightDepth, rootZone, templatePrompt, componentColorsWithWorktop, useMultiColor, doorType, doorSide, mountingStyle, deletedPanelIds, handleModels, handleDefaults]);
  const arConfigKey = useMemo(
    () => JSON.stringify({ ...arFurniture, deletedPanelIds: Array.from(deletedPanelIds) }),
    [arFurniture, deletedPanelIds]
  );

  const [activeStep, setActiveStep] = useState<ConfigStep>(1);
  const [visitedSteps, setVisitedSteps] = useState<ReadonlySet<ConfigStep>>(() => new Set<ConfigStep>([1]));
  // Vue du viewer : 3D par défaut ; le plan 2D s'ouvre de lui-même à l'étape Division tant que
  // l'utilisateur n'a pas choisi sa vue
  // Faux tant qu'aucune zone n'a été choisie : la sélection du meuble entier est alors celle par défaut
  const [zoneTouched, setZoneTouched] = useState(false);
  const [show3DView, setShow3DView] = useState(true);
  const [viewLocked, setViewLocked] = useState(false);
  const chooseView = useCallback((view3D: boolean) => {
    setShow3DView(view3D);
    setViewLocked(true);
  }, []);
  // 3D indisponible sur l'appareil (WebGL bloqué ou absent, voir lib/webgl.ts) : on reste sur le plan 2D, qui permet
  // toute la configuration, au lieu de laisser la page planter
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const handleWebGLUnavailable = useCallback(() => {
    setWebglUnavailable(true);
    setShow3DView(false);
    setViewLocked(true);
  }, []);

  // Les planches ne se choisissent qu'en 3D : au passage au plan 2D, la planche choisie est oubliée
  useEffect(() => {
    if (!show3DView) setSelectedPanelIds(new Set());
  }, [show3DView]);

  const stepContentRef = useRef<HTMLDivElement>(null);
  const [showRequestDialog, setShowRequestDialog] = useState(false);
  const [showConfirmationModal, setShowConfirmationModal] = useState(false);
  const [showErrorModal, setShowErrorModal] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const selectedMaterialKey = useMemo(() => normalizeMaterialKey(finish), [finish]);
  
  const selectedMaterialLabel = useMemo(() => {
    if (!finish) return '';
    if (materialsMap[finish]) return finish;
    
    const keys = Object.keys(materialsMap);
    const normalizedFinish = finish.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const match = keys.find(k => k.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim() === normalizedFinish);
    
    return match || finish;
  }, [materialsMap, finish]);

  const materialTypesForSelection = useMemo<SampleType[]>(() => {
    return materialsMap[selectedMaterialLabel] || [];
  }, [materialsMap, selectedMaterialLabel]);

  const colorsForMaterial = useMemo<SampleColor[]>(() => {
    const list: SampleColor[] = [];
    const seen = new Set<number>();
    for (const type of materialTypesForSelection) {
      for (const colorOption of type.colors || []) {
        if (seen.has(colorOption.id)) continue;
        seen.add(colorOption.id);
        list.push(colorOption);
      }
    }
    return list;
  }, [materialTypesForSelection]);

  // Toutes les couleurs, toutes matières : une partie ou une façade peut venir d'une autre matière que le meuble
  const allColorOptions = useMemo<SampleColor[]>(
    () => Object.values(materialsMap).flatMap((types) => types.flatMap((type) => type.colors || [])),
    [materialsMap]
  );

  const selectedColorOption = useMemo<SampleColor | null>(() => {
    if (selectedColorId == null) return null;
    return colorsForMaterial.find((option) => option.id === selectedColorId) || null;
  }, [colorsForMaterial, selectedColorId]);

  // ── Parcours en étapes ─────────────────────────────────────────────
  const goToStep = useCallback((step: ConfigStep) => {
    setActiveStep(step);
    setVisitedSteps((prev) => (prev.has(step) ? prev : new Set(prev).add(step)));
    if (!viewLocked) setShow3DView(CONFIG_STEPS[step - 1].view !== 'plan');
    stepContentRef.current?.scrollTo({ top: 0 });
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    // Les étapes Portes et Finitions agissent sur un compartiment précis : on en présélectionne un
    const firstLeafId = (zone: Zone | null) => (zone ? listLeafZones(zone)[0]?.id : undefined);
    if (step === STEP.DOORS) {
      const keepSelection =
        selectedZoneIds.length > 1 ||
        (selectedZone !== null && !(selectedZone.id === 'root' && selectedZone.type !== 'leaf'));
      if (!keepSelection) {
        const leafId = firstLeafId(rootZone);
        if (leafId) {
          setSelectedZoneIds([leafId]);
          setZoneTouched(true);
        }
      }
    } else if (step === STEP.HANDLES) {
      // Poignées : sans façade à poignée sélectionnée, on part du choix pour tout le
      // meuble ; un clic sur une porte ou un tiroir règle ensuite sa poignée à part
      const facadeSelected = selectedZoneIds.length === 1 && !!selectedZone && handleFacadeKind(selectedZone) !== null;
      if (!facadeSelected && selectedZoneIds.length > 0) setSelectedZoneIds([]);
    } else if (step === STEP.FINISHES) {
      // Accessoires : un compartiment sélectionné reste sélectionné, sinon le premier
      const keepSelection = selectedZoneIds.length === 1 && selectedZone?.type === 'leaf';
      if (!keepSelection) {
        const leafId = firstLeafId(selectedZone ?? rootZone);
        if (leafId) {
          setSelectedZoneIds([leafId]);
          setZoneTouched(true);
        }
      }
    }
  }, [rootZone, selectedZone, selectedZoneIds, viewLocked]);

  // Sur clic : une seule zone à la fois, sauf à l'étape Portes où cliquer un compartiment voisin
  // (de côté, au-dessus ou en dessous, dans le même caisson) l'ajoute à la sélection pour lui poser une porte commune
  const handleZoneClick = useCallback((zoneId: string | null) => {
    setSelectedPanelIds(new Set());
    if (zoneId && activeStep === STEP.DOORS) {
      const extended = extendSelection(rootZone, selectedZoneIds, zoneId);
      if (extended) {
        setSelectedZoneIds(extended.ids);
        setZoneTouched(true);
        return;
      }
    }
    setSelectedZoneIds(zoneId ? [zoneId] : []);
    if (zoneId) setZoneTouched(true);
  }, [activeStep, rootZone, selectedZoneIds]);

  // Vue 3D : un clic sélectionne toujours une seule zone, y compris à l'étape Portes. Pour grouper des
  // compartiments voisins, on passe par le bouton « + » de leur case (handleAddNeighbor)
  const handleZoneSelect3D = useCallback((zoneId: string | null) => {
    setSelectedPanelIds(new Set());
    setSelectedZoneIds(zoneId ? [zoneId] : []);
    if (zoneId) setZoneTouched(true);
  }, []);

  // Bouton « + » d'un compartiment voisin : ajoute ce compartiment à la sélection actuelle
  const handleAddNeighbor = useCallback((zoneId: string) => {
    const extended = extendSelection(rootZone, selectedZoneIds, zoneId);
    if (!extended) return;
    setSelectedPanelIds(new Set());
    setSelectedZoneIds(extended.ids);
    setZoneTouched(true);
  }, [rootZone, selectedZoneIds]);

  // Bouton « − » d'un compartiment choisi : le retire de la sélection actuelle (seul, il la vide)
  const handleRemoveFromSelection = useCallback((zoneId: string) => {
    const units = selectedUnitIds(rootZone, selectedZoneIds);
    if (units.length === 1 && units[0] === zoneId) {
      setSelectedPanelIds(new Set());
      setSelectedZoneIds([]);
      return;
    }
    const shrunk = shrinkSelection(rootZone, selectedZoneIds, zoneId);
    if (!shrunk) return;
    setSelectedPanelIds(new Set());
    setSelectedZoneIds(shrunk.ids);
  }, [rootZone, selectedZoneIds]);

  // Cote du meuble saisie dans le plan 2D (double-clic), déjà ramenée dans les limites
  const handlePlanDimensionChange = useCallback((key: DimensionKey, valueMm: number) => {
    if (key === 'width') setWidth(valueMm);
    else if (key === 'height') setHeight(valueMm);
    else setDepth(valueMm);
  }, []);

  // Cote intérieure saisie sur la partie sélectionnée, dans la vue 3D : mêmes règles et mêmes messages que le plan 2D
  const handleZoneInteriorResize = useCallback((zoneId: string, axis: 'width' | 'height', interiorMm: number) => {
    const frame = {
      usableWidthMm,
      heightMm: height,
      hasSocle: socle !== 'none',
      plinthHeightMm: plinthHeightMm(socle, socleHeight),
      hasWorktop: worktop,
      roundedWidthMm: (roundedLeft ? roundedLeftWidth : 0) + (roundedRight ? roundedRightWidth : 0),
    };
    const result = resizeFromPlan(rootZone, zoneId, axis, interiorMm, frame);
    if (!result) return;
    if (result.kind === 'zone') {
      if (result.root !== rootZone) setRootZone(result.root);
    } else {
      handlePlanDimensionChange(result.axis, result.furnitureMm);
    }
    const notice = planResizeNotice(result);
    if (notice) toast(notice, { id: 'plan-dimension', duration: 5000 });
  }, [usableWidthMm, height, socle, socleHeight, worktop, roundedLeft, roundedLeftWidth, roundedRight, roundedRightWidth, rootZone, setRootZone, handlePlanDimensionChange]);

  // Voisins que l'on peut ajouter à la sélection : signalés dans la vue 3D
  const neighborZoneIds = useMemo(
    () => (activeStep === STEP.DOORS && !isViewMode ? selectableNeighborIds(rootZone, selectedZoneIds) : []),
    [activeStep, isViewMode, rootZone, selectedZoneIds]
  );

  // Compartiments de la sélection que l'on peut en retirer : signalés dans la vue 3D (une case seule aussi : pour la désélectionner)
  const removableZoneIds = useMemo(
    () => (activeStep === STEP.DOORS && !isViewMode && selectedZoneIds.length > 0 ? removableSelectedIds(rootZone, selectedZoneIds) : []),
    [activeStep, isViewMode, rootZone, selectedZoneIds]
  );

  // Étape Division : le volet ouvert fixe le type d'élément sélectionnable (meuble, caisson, étagère, compartiment)
  const [divisionLevel, setDivisionLevel] = useState<DivisionLevel | null>(1);
  useEffect(() => {
    if (activeStep !== STEP.DIVISION || divisionLevel === null) return;
    // Une planche est choisie : pas de zone tant que son menu est ouvert
    if (selectedPanelIds.size > 0) return;
    const current = selectedZoneIds[0] ?? 'root';
    const target = zoneAtLevel(rootZone, current, divisionLevel).id;
    if (selectedZoneIds.length !== 1 || current !== target) setSelectedZoneIds([target]);
  }, [activeStep, divisionLevel, rootZone, selectedZoneIds, selectedPanelIds]);

  const leafZones = useMemo(() => listLeafZones(rootZone), [rootZone]);
  const zoneStats = useMemo(() => computeZoneStats(rootZone), [rootZone]);
  // Section « Poignées » de l'étape Finitions : seulement s'il y a une porte ou un tiroir à poignée
  const hasHandleFacades = useMemo(() => listHandleFacades(rootZone).length > 0, [rootZone]);
  const handlesSummary = useMemo(
    () => summarizeHandles(rootZone, handleModels, handleDefaults),
    [rootZone, handleModels, handleDefaults]
  );

  // Une porte ou un tiroir ajouté pendant qu'ils sont cachés doit se voir : on les réaffiche
  const facadeCount = zoneStats.drawers + zoneStats.doors;
  const facadeCountRef = useRef(facadeCount);
  useEffect(() => {
    if (facadeCount > facadeCountRef.current) setHideFacades(false);
    facadeCountRef.current = facadeCount;
  }, [facadeCount]);
  const canHideFacades = show3DView && facadeCount > 0;

  // Limites physiques non respectées : le meuble ne peut pas être fabriqué (et le générateur 3D peut
  // échouer), on ne l'envoie donc pas au backend et on ne l'enregistre pas tant que ce n'est pas corrigé
  // Mêmes dimensions pour la vérification et pour le bouton « Corriger » (largeur intérieure : bords arrondis déduits)
  const roundedWidthMm = (roundedLeft ? roundedLeftWidth : 0) + (roundedRight ? roundedRightWidth : 0);
  const constraintDims = useMemo(
    () => ({
      width, height, depth, usableWidth: usableWidthMm, roundedWidth: roundedWidthMm,
      hasSocle: socle !== 'none', hasWorktop: worktop, plinthMm: plinthHeightMm(socle, socleHeight),
      // La façade d'un tiroir prend de la profondeur au meuble (et son retrait en encastré) : le montage fixe la profondeur minimale d'un tiroir
      mountingStyle,
    }),
    [width, height, depth, usableWidthMm, roundedWidthMm, socle, socleHeight, worktop, mountingStyle]
  );
  // Admin : « Ignorer les limites physiques » lève les règles de fabrication du configurateur (portes, tiroirs,
  // penderies, étagères : voir LimitOptions) ; les cotes du meuble et la taille minimale d'une case restent imposées.
  // Désactivé à chaque ouverture du configurateur. Seulement dans le configurateur ouvert depuis l'admin (modèle créé
  // ou modifié, configuration client), avec une session admin : jamais sur le site public, même connecté en admin.
  const [ignoreLimits, setIgnoreLimits] = useState(false);
  const openedFromAdmin = isAdminCreateModel || isAdminEditModel || fromAdmin === 'true';
  const canIgnoreLimits = hasAdminSession && openedFromAdmin;
  const limitRules = useMemo(() => ({ ignoreRules: canIgnoreLimits && ignoreLimits }), [canIgnoreLimits, ignoreLimits]);
  const constraintIssues = useMemo(
    () => findConstraintIssues(rootZone, constraintDims, limitRules),
    [rootZone, constraintDims, limitRules]
  );
  const hasZoneIssues = constraintIssues.length > 0;
  // Points hors des limites habituelles que l'admin a permis : signalés sous l'interrupteur, sans rien bloquer
  const liftedIssues = useMemo(() => {
    if (!limitRules.ignoreRules) return [];
    const blocking = new Set(constraintIssues.map((issue) => `${issue.zoneId}|${issue.message}`));
    return findConstraintIssues(rootZone, constraintDims).filter((issue) => !blocking.has(`${issue.zoneId}|${issue.message}`));
  }, [limitRules, rootZone, constraintDims, constraintIssues]);

  // Ouvre l'étape où se corrige un problème, avec la zone concernée sélectionnée
  const focusIssue = useCallback((issue: ConstraintIssue | undefined) => {
    if (!issue) return;
    const stepByKind: Record<IssueKind, ConfigStep> = {
      dimensions: STEP.DIMENSIONS,
      division: STEP.DIVISION,
      facade: STEP.DOORS,
      accessory: STEP.FINISHES,
    };
    goToStep(stepByKind[issue.kind]);
    if (issue.zoneId) setSelectedZoneIds([issue.zoneId]);
  }, [goToStep]);

  const focusZoneIssue = useCallback(() => focusIssue(constraintIssues[0]), [constraintIssues, focusIssue]);

  // Bouton « Corriger » : rend le meuble fabricable en gardant au mieux ce qui a été dessiné (annulable comme
  // toute modification) ; ce qui ne peut pas être corrigé seul ouvre l'étape concernée
  const fixZoneIssues = useCallback(() => {
    const fix = fixConstraintIssues(rootZone, constraintDims);
    if (fix.root !== rootZone) setRootZone(fix.root);
    if (fix.dims.width !== width) setWidth(fix.dims.width);
    if (fix.dims.height !== height) setHeight(fix.dims.height);
    if (fix.dims.depth !== depth) setDepth(fix.dims.depth);

    // Un seul message à la fois, même si l'on clique plusieurs fois
    if (fix.remaining.length > 0) {
      toast.error(`À corriger à la main : ${fix.remaining[0].message}`, { id: 'constraint-fix' });
      focusIssue(fix.remaining[0]);
      return;
    }
    toast.success(describeConstraintFix(fix.changes), { id: 'constraint-fix', duration: 6000 });
  }, [rootZone, constraintDims, width, height, depth, setRootZone, focusIssue]);

  // Menu de la zone sélectionnée : son titre, sa taille, ses voisines et son groupe parent
  const quickMenu = useMemo(() => {
    if (selectedZoneIds.length === 0 || !selectedZone) return null;

    const isMulti = selectedZoneIds.length > 1;
    const parent = findParentZone(rootZone, selectedZone.id);
    const leafIndex = !isMulti && selectedZone.type === 'leaf' ? leafZones.findIndex((z) => z.id === selectedZone.id) : -1;

    let title = 'Meuble entier';
    if (isMulti) {
      title = `${selectedZoneIds.length} compartiments`;
    } else if (selectedZone.type === 'leaf') {
      if (leafZones.length > 1) title = `Compartiment ${leafIndex + 1} sur ${leafZones.length}`;
    } else if (selectedZone.id !== 'root') {
      title = `Groupe · ${selectedZone.children?.length ?? 0} ${selectedZone.type === 'horizontal' ? 'niveaux' : 'colonnes'}`;
    }

    // Zone voisine : un compartiment passe au suivant dans l'ordre du plan, un groupe à son voisin direct
    let neighbours: { prev: string; next: string } | null = null;
    if (!isMulti && leafIndex >= 0 && leafZones.length > 1) {
      neighbours = {
        prev: leafZones[(leafIndex - 1 + leafZones.length) % leafZones.length].id,
        next: leafZones[(leafIndex + 1) % leafZones.length].id,
      };
    } else if (!isMulti && selectedZone.type !== 'leaf' && parent?.children && parent.children.length > 1) {
      const siblings = parent.children;
      const index = siblings.findIndex((z) => z.id === selectedZone.id);
      neighbours = {
        prev: siblings[(index - 1 + siblings.length) % siblings.length].id,
        next: siblings[(index + 1) % siblings.length].id,
      };
    }

    return {
      title,
      size: isMulti ? null : getZoneInteriorSizeMm(rootZone, selectedZone.id, usableWidthMm, height, socle !== 'none', worktop, plinthHeightMm(socle, socleHeight)),
      neighbours,
      parentId: parent?.id ?? null,
      canDelete: !isMulti && !!parent,
    };
  }, [selectedZone, selectedZoneIds, leafZones, rootZone, usableWidthMm, height, socle, socleHeight, worktop]);

  // Menu de la planche choisie dans la vue 3D : son nom et de quoi la retirer (ou la remettre)
  const panelMenu = useMemo(() => {
    if (selectedPanelIds.size !== 1) return null;
    const panelId = Array.from(selectedPanelIds)[0];
    const deleted = deletedPanelIds.has(panelId);

    // Étagère ou cloison : la retirer réunit les deux sections qu'elle séparait
    if (panelId.startsWith('separator-')) {
      return {
        title: panelId.startsWith('separator-h-') ? 'Étagère' : 'Cloison',
        subtitle: deleted ? 'Planche retirée' : 'Les deux sections seront réunies',
        deleted,
      };
    }
    const panelInfo = stringToPanelId(panelId);
    return {
      title: (panelInfo && PANEL_META[panelInfo.type]?.label) || 'Planche',
      subtitle: deleted ? 'Planche retirée' : 'Panneau extérieur',
      deleted,
    };
  }, [selectedPanelIds, deletedPanelIds]);

  // Hauteur disponible pour le plan 2D : il remplit le viewer au lieu d'être plafonné, ce qui laisse
  // assez de place aux meubles très divisés
  const planViewportRef = useRef<HTMLDivElement>(null);
  const [planViewportHeight, setPlanViewportHeight] = useState(0);
  useEffect(() => {
    const element = planViewportRef.current;
    if (!element) return;
    const update = () => setPlanViewportHeight(element.clientHeight);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [show3DView, loading, model]);

  // Choisit une zone depuis le menu (voisine ou groupe parent)
  const selectZoneFromMenu = useCallback((zoneId: string) => {
    setSelectedPanelIds(new Set());
    setSelectedZoneIds([zoneId]);
    setZoneTouched(true);
  }, []);

  // Zones mises en évidence dans la vue 3D. La sélection par défaut (le meuble entier, jamais choisie par
  // l'utilisateur) n'en fait pas partie : elle teinterait tout le meuble dès le chargement.
  const highlightedZoneIds = useMemo(
    () =>
      isViewMode || (!zoneTouched && selectedZoneIds.length === 1 && selectedZoneIds[0] === 'root') ? [] : selectedZoneIds,
    [isViewMode, zoneTouched, selectedZoneIds]
  );

  // Le menu reste affiché à toutes les étapes, sauf pour la sélection par défaut (meuble entier) aux étapes
  // Dimensions, Base & bords et Matières où il n'apporte rien tant qu'aucune zone n'a été choisie
  const showQuickMenu =
    !!quickMenu &&
    !panelMenu &&
    !(
      !zoneTouched &&
      selectedZoneIds.length === 1 &&
      selectedZoneIds[0] === 'root' &&
      (activeStep === STEP.DIMENSIONS || activeStep === STEP.BASE_AND_EDGES || activeStep === STEP.MATERIALS)
    );

  // Couleur de chaque partie du meuble telle qu'affichée : en couleur unique, toutes les parties la partagent, sauf le
  // plateau qui garde la sienne (voir worktopColor)
  const singleColorEntry = { colorId: selectedColorId, hex: color || DEFAULT_COLOR_HEX, imageUrl: selectedColorImage };
  const displayedComponentColors: ComponentColors = useMultiColor
    ? { ...componentColors, worktop: worktopColor ?? componentColors.structure }
    : {
        structure: singleColorEntry,
        doors: singleColorEntry,
        drawers: singleColorEntry,
        shelves: singleColorEntry,
        back: singleColorEntry,
        base: singleColorEntry,
        worktop: worktopColor ?? singleColorEntry,
      };

  // Le fond (panneau de 8 mm) n'existe pas dans toutes les couleurs : case « Disponible en fond » de l'admin. Choisir
  // pour tout le meuble une couleur interdite laisse le fond dans sa couleur (handleApplyColorToAll). Si le fond tombe
  // malgré tout sur une couleur interdite (configuration rouverte, couleur décochée depuis, fond déjà interdit), il
  // passe dans une couleur permise, de la même matière si possible ; le reste du meuble garde sa couleur.
  // Le backend refuse d'estimer ou d'enregistrer un fond dans une couleur interdite.
  // Sans couleur propre, le fond suit la couleur principale du meuble (même règle que le backend)
  const backColorId = displayedComponentColors.back.colorId ?? selectedColorId;
  useEffect(() => {
    if (!initialConfigApplied || backColorId == null) return;
    const current = allColorOptions.find((option) => option.id === backColorId);
    if (!current || isBackAllowed(current) || !allColorOptions.some(isBackAllowed)) return;
    const sameMaterial = Object.values(materialsMap).find((types) => types.some((type) => type.colors?.some((c) => c.id === current.id)));
    // Le fond par défaut choisi dans l'admin, sinon la première couleur permise de la même matière, sinon de toutes
    const fallback =
      allColorOptions.find((option) => option.back_default === true && isBackAllowed(option)) ??
      sameMaterial?.flatMap((type) => type.colors || []).find(isBackAllowed) ??
      allColorOptions.find(isBackAllowed);
    if (!fallback) return;
    setComponentColors({
      ...displayedComponentColors,
      worktop: componentColors.worktop,
      back: { colorId: fallback.id, hex: fallback.hex || DEFAULT_COLOR_HEX, imageUrl: fallback.image_url || null },
    });
    setUseMultiColor(true);
    toast(`Le fond n'existe pas en ${displayColorName(current.name)} : il passe en ${displayColorName(fallback.name)}.`, { id: 'back-colour' });
    // Ne se relance que si la couleur du fond change : le reste est lu au moment du changement
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialConfigApplied, backColorId, allColorOptions, materialsMap]);

  // Couleur « par défaut » de la façade sélectionnée : celle de la partie du meuble (portes ou tiroirs),
  // qui peut différer de la structure
  const selectedFacadeDefault =
    displayedComponentColors[
      selectedZone?.content === 'drawer' || selectedZone?.content === 'push_drawer' ? 'drawers' : 'doors'
    ];
  const selectedFacadeDefaultName =
    allColorOptions.find((option) => option.id === selectedFacadeDefault.colorId)?.name ?? null;
  // Une niche, elle, prend par défaut le fond du meuble en plus sombre
  const selectedIsNiche = selectedZone?.content === 'niche';

  // Récapitulatif : couleur des façades seulement si elle diffère de la structure
  const facadeSameAsStructure =
    !useMultiColor ||
    (componentColors.doors.colorId === componentColors.structure.colorId &&
      componentColors.drawers.colorId === componentColors.structure.colorId);
  const facadeColorLabel = facadeSameAsStructure
    ? null
    : allColorOptions.find((option) => option.id === componentColors.doors.colorId)?.name || 'Personnalisée';

  // Prix : estimé par le backend, qui refait le même calcul à l'enregistrement. Un quart de seconde après le dernier
  // changement ; la requête précédente est annulée pour qu'une réponse lente n'écrase pas une plus récente. On envoie
  // tout ce que config_data enregistre et qui compte dans le prix : la couleur de chaque partie (chaque partie est
  // comptée au prix de sa matière), le montage, les panneaux retirés. En cas d'échec, le prix précédent est effacé.
  // Configuration déjà estimée (annuler, rétablir, retour à un réglage déjà essayé) : prix réaffiché sans requête.
  useEffect(() => {
    if (!initialConfigApplied) return;
    const pricedConfig: PricedConfiguration = {
      dimensions: { width, height, depth },
      styling: { materialKey: selectedMaterialKey, finish, socle, socleHeight: parsePlinthHeight(socleHeight), colorId: selectedColorId },
      features: { doorType, mountingStyle, installation, worktop },
      advancedZones: rootZone,
      handles: handleDefaults,
      useMultiColor,
      componentColors: componentColorsWithWorktop,
      deletedPanelIds: Array.from(deletedPanelIds),
    };
    const cached = cachedPriceEstimate(pricedConfig);
    if (cached) {
      setPriceEstimate(cached);
      setPriceError(null);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetchPriceEstimate(pricedConfig, controller.signal)
        .then((estimate) => {
          setPriceEstimate(estimate);
          setPriceError(null);
        })
        .catch((error) => {
          if (controller.signal.aborted) return;
          setPriceEstimate(null);
          setPriceError(error instanceof Error ? error.message : 'Estimation du prix impossible');
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [initialConfigApplied, width, height, depth, selectedMaterialKey, finish, socle, socleHeight, selectedColorId, doorType, mountingStyle, installation, worktop, rootZone, handleDefaults, useMultiColor, componentColorsWithWorktop, deletedPanelIds]);

  // Devis de la configuration ouverte (prix enregistré, éventuellement ajusté par l'atelier) : c'est lui qui est payé
  const savedQuote = useMemo(() => (editingConfiguration ? savedQuoteFrom(editingConfiguration) : null), [editingConfiguration]);

  // Prix à joindre à une demande ou à un enregistrement : jamais un ancien prix. null si le calcul a échoué ou n'est
  // pas encore arrivé, avec le message à montrer au client.
  const currentPriceOrReason = (): { price: number } | { reason: string } => {
    if (priceError) return { reason: `Le prix de ce meuble ne peut pas être calculé : ${priceError}` };
    if (!priceEstimate) return { reason: 'Le prix est en cours de calcul, réessayez dans un instant.' };
    return { price: priceEstimate.price };
  };

  useEffect(() => {
    if (!id || loading || isViewMode || !initialConfigApplied || showRestoreDialog) return;

    const configToSave = {
      width,
      height,
      depth,
      socle,
      socleHeight,
      roundedLeft,
      roundedLeftWidth,
      roundedLeftDepth,
      roundedRight,
      roundedRightWidth,
      roundedRightDepth,
      plintheDefonceHeight,
      plintheDefonceWidth,
      worktop,
      worktopJoint,
      rootZone,
      finish,
      color,
      colorLabel,
      colorImage: selectedColorImage,
      selectedColorId,
      useMultiColor,
      componentColors,
      doorType,
      doorSide,
      mountingStyle,
      installation,
      doorsOpen,
      showDecorations,
      deletedPanelIds: Array.from(deletedPanelIds),
      handles: handleDefaults,
      timestamp: Date.now(),
    };

    try {
      localStorage.setItem(localStorageKey, JSON.stringify(configToSave));
    } catch (e) {
      console.warn('❌ Impossible de sauvegarder dans localStorage', e);
    }
  }, [id, loading, width, height, depth, socle, socleHeight, roundedLeft, roundedLeftWidth, roundedLeftDepth, roundedRight, roundedRightWidth, roundedRightDepth, plintheDefonceHeight, plintheDefonceWidth, worktop, worktopJoint, rootZone, finish, selectedColorId, useMultiColor, componentColors, doorType, doorSide, mountingStyle, installation, color, localStorageKey, isViewMode, initialConfigApplied, showRestoreDialog, doorsOpen, showDecorations, deletedPanelIds, handleDefaults]);

  useEffect(() => {
    let cancelled = false;
    const loadMaterials = async () => {
      try {
        setMaterialsLoading(true);
        const data = await apiClient.samples.listPublic();
        if (!cancelled) setMaterialsMap(data);
      } catch (error) {
        console.warn('Impossible de récupérer les matériaux', error);
      } finally {
        if (!cancelled) setMaterialsLoading(false);
      }
    };
    loadMaterials();
    return () => { cancelled = true; };
  }, []);

  // Modèles de poignées : sans eux, l'étape Finitions le dit et la vue 3D garde sa poignée par défaut
  useEffect(() => {
    let cancelled = false;
    handleModelsApi
      .listPublic()
      .then((models) => {
        if (!cancelled) setHandleModels(models);
      })
      .catch((error) => {
        console.warn('Impossible de récupérer les modèles de poignées', error);
        if (!cancelled) setHandleModels([]);
      })
      .finally(() => {
        if (!cancelled) setHandleModelsLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  // Modèle du meuble absent (nouvelle configuration) ou retiré par l'admin : le premier modèle proposé
  useEffect(() => {
    if (handleModels.length === 0) return;
    if (handleDefaults.modelId !== null && handleModels.some((model) => model.id === handleDefaults.modelId)) return;
    setHandleDefaults((prev) => ({ ...prev, modelId: handleModels[0].id }));
  }, [handleModels, handleDefaults.modelId]);

  useEffect(() => {
    const materialKeys = Object.keys(materialsMap);
    if (materialKeys.length === 0) return;

    const currentFinish = finish || '';
    const normalizedCurrent = currentFinish.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    
    const exactMatch = materialKeys.find(k => k === currentFinish);
    const caseMatch = materialKeys.find(k => k.toLowerCase() === currentFinish.toLowerCase());
    const normalizedMatch = materialKeys.find(k => k.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim() === normalizedCurrent);
    
    const bestMatch = exactMatch || caseMatch || normalizedMatch;

    if (!bestMatch) {
      const firstMaterial = materialKeys[0];
      setFinish(firstMaterial);
    } else if (bestMatch !== finish) {
      setFinish(bestMatch);
    }
  }, [materialsMap, finish]);

  useEffect(() => {
    if (!colorsForMaterial.length || !initialConfigApplied) {
      return;
    }
    if (selectedColorId !== null && colorsForMaterial.some((o) => o.id === selectedColorId)) return;
    // Garde la teinte en cours si la matière la propose, sinon le chêne naturel, sinon la première
    const fallback = colorsForMaterial.find((o) => o.name?.toLowerCase() === colorLabel.toLowerCase())
      || colorsForMaterial.find((o) => displayColorName(o.name) === DEFAULT_COLOR_NAME);
    const nextColor = fallback || colorsForMaterial[0];
    setSelectedColorId(nextColor.id);
  }, [colorsForMaterial, selectedColorId, colorLabel, initialConfigApplied]);

  useEffect(() => {
    if (!initialConfigApplied || !colorsForMaterial.length) return;
    
    if (selectedColorOption) {
      setColor(selectedColorOption.hex || DEFAULT_COLOR_HEX);
      setColorLabel(selectedColorOption.name || selectedMaterialLabel);
      setSelectedColorImage(selectedColorOption.image_url || null);
    } else {
      if (selectedColorId === null && !useMultiColor) {
        setColor(DEFAULT_COLOR_HEX);
        setColorLabel(selectedMaterialLabel);
      }
    }
  }, [selectedColorOption, selectedMaterialLabel, initialConfigApplied, colorsForMaterial.length, selectedColorId, useMultiColor]);

  const parsePromptToConfig = useCallback((prompt: string) => {
    const dims = prompt.match(/\((\d+),(\d+),(\d+)\)/);
    if (dims) {
      setWidth(parseInt(dims[1]));
      setDepth(parseInt(dims[2]));
      setHeight(parseInt(dims[3]));
    }

    const compact = prompt.replace(/\s+/g, '');
    // « S2 » (caisson bois de 100 mm) ou « S2(120) » (hauteur choisie) ; « S » : pieds métal
    const woodPlinth = promptWoodPlinth(compact);
    if (woodPlinth !== null) setSocle('wood');
    else if (/S(?!\d)/.test(compact)) setSocle('metal');
    else setSocle('none');
    setSocleHeight(woodPlinth ?? PLINTH_DEFAULT_HEIGHT_MM);

    // "Zg(largeur,profondeur)"/"Zd(largeur,profondeur)" par côté (voir char=="Z" dans
    // procedure_real.py) ; paramètres optionnels (-> valeurs par défaut) ; "Z" seul (rétrocompatible,
    // sans Zg/Zd à proximité) = les deux côtés avec les mêmes réglages. On relit le reste complet du
    // prompt (pas seulement les lettres qui suivent les dimensions, ce qui couperait les parenthèses).
    const afterDims = compact.match(/M\d+\([^)]+\)(.*)/)?.[1] || '';
    const zgMatch = afterDims.match(/Zg(?:\(([\d.]+),([\d.]+)\))?/);
    const zdMatch = afterDims.match(/Zd(?:\(([\d.]+),([\d.]+)\))?/);
    const zBothMatch = !zgMatch && !zdMatch ? afterDims.match(/Z(?:\(([\d.]+),([\d.]+)\))?(?![gd])/) : null;
    const applySide = (
      match: RegExpMatchArray | null,
      setEnabled: (v: boolean) => void,
      setWidth: (v: number) => void,
      setDepth: (v: number) => void
    ) => {
      setEnabled(!!match);
      setWidth(match?.[1] ? parseFloat(match[1]) : ROUNDED_EDGE_DEFAULT_WIDTH_MM);
      setDepth(match?.[2] ? parseFloat(match[2]) : ROUNDED_EDGE_DEFAULT_DEPTH_MM);
    };
    applySide(zgMatch || zBothMatch, setRoundedLeft, setRoundedLeftWidth, setRoundedLeftDepth);
    applySide(zdMatch || zBothMatch, setRoundedRight, setRoundedRightWidth, setRoundedRightDepth);
    setWorktop(promptHasWorktop(compact));
    // Porte battante du meuble entier : jamais une porte coulissante, vitrée ou push (portes de case)
    const wholeDoor = parsePromptWholeDoor(compact);
    setDoorType(wholeDoor.doorType);
    setDoorSide(wholeDoor.doorSide);

    // Arbre de zones du texte, proportions ramenées en pourcentages (voir lib/configurator/promptZones.ts)
    setRootZone(parsePromptRootZone(compact));
  }, []);

  const loadModel = useCallback(async () => {
    setLoading(true);
    try {
      let configDataToUse: any = null;
      let configToRestore: any = null;

      if ((isEditMode || isViewMode) && configIdToEdit) {
        const savedConfigKey = `archimeuble:configuration:${configIdToEdit}`;
        const savedConfigStr = (!isViewMode && fromAdmin !== 'true') ? localStorage.getItem(savedConfigKey) : null;

        if (savedConfigStr) {
          configDataToUse = JSON.parse(savedConfigStr);
        } else {
          try {
            const response = await fetch(`/backend/api/admin/configurations.php?id=${configIdToEdit}`, { credentials: 'include' });
            if (response.ok) {
              const data = await response.json();
              if (data.configuration) {
                configDataToUse = data.configuration;
              }
            } else {
              const resClient = await fetch(`/backend/api/configurations/list.php?id=${configIdToEdit}`, { credentials: 'include' });
              if (resClient.ok) {
                const data = await resClient.json();
                if (data.configuration) {
                  configDataToUse = data.configuration;
                }
              }
            }
          } catch (apiErr) {
            console.warn('❌ Erreur lors du chargement API:', apiErr);
          }
        }

        if (configDataToUse) {
          let configDataObj = configDataToUse.config_data || configDataToUse.config_string;
          if (typeof configDataObj === 'string') {
            try {
              configDataObj = JSON.parse(configDataObj);
            } catch (e) {
              console.warn('❌ Impossible de parser config_data:', e);
            }
          }

          if (configDataObj) {
            configToRestore = {
              ...configDataToRestore(configDataObj),
              prompt: configDataToUse.prompt || configDataObj.prompt,
              name: configDataToUse.name || configDataObj.name
            };

            setEditingConfiguration(configDataToUse);
            setEditingConfigId(configIdToEdit);
            if (configToRestore.name) {
              setEditingConfigName(configToRestore.name);
            }
          }
        }
      }

      // Lien partagé (?partage=…) : le meuble enregistré au moment du partage. Lu dans l'adresse plutôt que dans
      // router.query, pour que le retrait du paramètre une fois le meuble affiché ne recharge pas le modèle.
      const shareCode = new URLSearchParams(window.location.search).get(SHARE_QUERY_PARAM);
      if (shareCode && !configToRestore && !isAdminCreateModel && !isAdminEditModel) {
        try {
          const share = await fetchConfigurationShare(shareCode);
          configToRestore = { ...configDataToRestore(share.config_data), prompt: share.prompt };
        } catch (shareErr) {
          toast.error(shareErr instanceof Error ? shareErr.message : 'Ce lien de configuration est introuvable');
        }
      }

      let modelData = null;
      if (isAdminEditModel && modelId) {
        modelData = await apiClient.models.getById(Number(modelId));
      } else if (id && !isNaN(Number(id))) {
        modelData = await apiClient.models.getById(Number(id));
      }

      if (modelData) {
        setModel(modelData);
        
        if (isAdminEditModel) {
          setModelForm({
            name: modelData.name || '',
            description: modelData.description || '',
            category: modelData.category || 'dressing',
            imageUrl: modelData.image_url || ''
          });
        }

        if (modelData.config_data && !configToRestore) {
          try {
            const dataObj = typeof modelData.config_data === 'string' ? JSON.parse(modelData.config_data) : modelData.config_data;
            configToRestore = {
              ...configDataToRestore(dataObj),
              prompt: modelData.prompt,
              name: modelData.name
            };
            
            if (configToRestore.rootZone) {
              setRootZone(normalizeZoneSplitRatios(configToRestore.rootZone));
            }
          } catch (e) {
            console.warn('⚠️ Erreur lors du parsing de config_data du modèle:', e);
          }
        }

        if (modelData.prompt) {
          setTemplatePrompt(modelData.prompt);

          if (!configToRestore) {
            parsePromptToConfig(modelData.prompt);
          }

          const dims = modelData.prompt.match(/\((\d+),(\d+),(\d+)\)/);
          
          if (configToRestore) {
            setInitialConfig({
              width: configToRestore.width || (dims ? parseInt(dims[1]) : 1000),
              height: configToRestore.height || (dims ? parseInt(dims[3]) : 2000),
              depth: configToRestore.depth || (dims ? parseInt(dims[2]) : 400),
              socle: configToRestore.socle || 'none',
              socleHeight: parsePlinthHeight(configToRestore.socleHeight),
              roundedLeft: configToRestore.roundedLeft || false,
              roundedLeftWidth: configToRestore.roundedLeftWidth || ROUNDED_EDGE_DEFAULT_WIDTH_MM,
              roundedLeftDepth: configToRestore.roundedLeftDepth || ROUNDED_EDGE_DEFAULT_DEPTH_MM,
              roundedRight: configToRestore.roundedRight || false,
              roundedRightWidth: configToRestore.roundedRightWidth || ROUNDED_EDGE_DEFAULT_WIDTH_MM,
              roundedRightDepth: configToRestore.roundedRightDepth || ROUNDED_EDGE_DEFAULT_DEPTH_MM,
              worktop: configToRestore.worktop === true,
              worktopJoint: parseWorktopJoint(configToRestore.worktopJoint),
              rootZone: JSON.parse(JSON.stringify(configToRestore.rootZone)),
              finish: configToRestore.finish || 'Aggloméré',
              doorType: configToRestore.doorType || 'none',
              doorSide: configToRestore.doorSide || 'left',
            });
          } else {
            const compact = modelData.prompt.replace(/\s+/g, '');
            const initWoodPlinth = promptWoodPlinth(compact);
            let initSocle = 'none';
            if (initWoodPlinth !== null) initSocle = 'wood';
            else if (/S(?!\d)/.test(compact)) initSocle = 'metal';

            const { doorType: initDoorType, doorSide: initDoorSide } = parsePromptWholeDoor(compact);

            // Même lecture que le configurateur : le modèle par défaut est celui qui s'affiche
            const initRootZone = parsePromptRootZone(compact);

            setInitialConfig({
              width: dims ? parseInt(dims[1]) : 1500,
              height: dims ? parseInt(dims[3]) : 1130,
              depth: dims ? parseInt(dims[2]) : 350,
              socle: initSocle,
              socleHeight: initWoodPlinth ?? PLINTH_DEFAULT_HEIGHT_MM,
              worktop: promptHasWorktop(compact),
              rootZone: JSON.parse(JSON.stringify(initRootZone)),
              finish: 'Aggloméré',
              doorType: initDoorType,
              doorSide: initDoorSide,
            });
          }
        }
      } else {
        let promptToUse = (router.query.prompt as string) || configToRestore?.prompt || null;
        
        if (isAdminCreateModel && !promptToUse) {
          const type = String(id).toUpperCase();
          if (type === 'M1') promptToUse = 'M1(1000,400,2000)bFS';
          else if (type === 'M2') promptToUse = 'M2(1200,400,2000)bFS';
          else if (type === 'M3') promptToUse = 'M3(1500,400,2000)bFS';
          else if (type === 'M4') promptToUse = 'M4(1800,400,2000)bFS';
          else if (type === 'M5') promptToUse = 'M5(2000,400,2000)bFS';
          else promptToUse = 'M1(1000,400,2000)bFS';
        }

        if (promptToUse || configToRestore) {
          const virtualModel = {
            id: 0,
            name: configToRestore?.name || `Template ${id}`,
            description: null,
            prompt: promptToUse || configToRestore?.prompt,
            price: 0,
            image_url: null,
            created_at: new Date().toISOString(),
          } as FurnitureModel;
          
          setModel(virtualModel);

          if (promptToUse) {
            setTemplatePrompt(promptToUse);
            if (!configToRestore) {
              parsePromptToConfig(promptToUse);
            }

            const dims = promptToUse.match(/\((\d+),(\d+),(\d+)\)/);
            const compact = promptToUse.replace(/\s+/g, '');
            const initWoodPlinth = promptWoodPlinth(compact);
            let initSocle = 'none';
            if (initWoodPlinth !== null) initSocle = 'wood';
            else if (/S(?!\d)/.test(compact)) initSocle = 'metal';

            const { doorType: initDoorType, doorSide: initDoorSide } = parsePromptWholeDoor(compact);

            // Même lecture que le configurateur : le modèle par défaut est celui qui s'affiche
            const initRootZone = parsePromptRootZone(compact);

            setInitialConfig({
              width: dims ? parseInt(dims[1]) : 1500,
              height: dims ? parseInt(dims[3]) : 1130,
              depth: dims ? parseInt(dims[2]) : 350,
              socle: initSocle,
              socleHeight: initWoodPlinth ?? PLINTH_DEFAULT_HEIGHT_MM,
              worktop: promptHasWorktop(compact),
              rootZone: JSON.parse(JSON.stringify(initRootZone)),
              finish: 'Aggloméré',
              doorType: initDoorType,
              doorSide: initDoorSide,
            });
          }
        }
      }

      if (configToRestore) {
        if (configToRestore.width) setWidth(configToRestore.width);
        if (configToRestore.height) setHeight(configToRestore.height);
        if (configToRestore.depth) setDepth(configToRestore.depth);
        if (configToRestore.socle) setSocle(configToRestore.socle);
        setSocleHeight(parsePlinthHeight(configToRestore.socleHeight));
        if (configToRestore.roundedLeft !== undefined) setRoundedLeft(configToRestore.roundedLeft);
        if (configToRestore.roundedLeftWidth !== undefined) setRoundedLeftWidth(configToRestore.roundedLeftWidth);
        if (configToRestore.roundedLeftDepth !== undefined) setRoundedLeftDepth(configToRestore.roundedLeftDepth);
        if (configToRestore.roundedRight !== undefined) setRoundedRight(configToRestore.roundedRight);
        if (configToRestore.roundedRightWidth !== undefined) setRoundedRightWidth(configToRestore.roundedRightWidth);
        if (configToRestore.roundedRightDepth !== undefined) setRoundedRightDepth(configToRestore.roundedRightDepth);
        if (configToRestore.plintheDefonceHeight !== undefined) setPlintheDefonceHeight(configToRestore.plintheDefonceHeight);
        if (configToRestore.plintheDefonceWidth !== undefined) setPlintheDefonceWidth(configToRestore.plintheDefonceWidth);
        if (configToRestore.worktop !== undefined) setWorktop(configToRestore.worktop === true);
        if (configToRestore.worktopJoint !== undefined) setWorktopJoint(parseWorktopJoint(configToRestore.worktopJoint));
        if (configToRestore.rootZone) setRootZone(normalizeZoneSplitRatios(configToRestore.rootZone));
        if (configToRestore.finish) setFinish(configToRestore.finish);
        if (configToRestore.color) setColor(configToRestore.color);
        if (configToRestore.colorLabel) setColorLabel(configToRestore.colorLabel);
        if (configToRestore.colorImage !== undefined) setSelectedColorImage(configToRestore.colorImage);
        if (configToRestore.selectedColorId !== undefined) setSelectedColorId(configToRestore.selectedColorId);
        if (configToRestore.useMultiColor !== undefined) setUseMultiColor(configToRestore.useMultiColor);
        if (configToRestore.componentColors) setComponentColors(configToRestore.componentColors);
        if (configToRestore.doorType) setDoorType(configToRestore.doorType);
        if (configToRestore.doorSide) setDoorSide(configToRestore.doorSide);
        if (configToRestore.mountingStyle) setMountingStyle(configToRestore.mountingStyle);
        if (configToRestore.installation !== undefined) setInstallation(configToRestore.installation === true);
        if (configToRestore.deletedPanelIds) setDeletedPanelIds(new Set(configToRestore.deletedPanelIds));
        if (configToRestore.handleDefaults) setHandleDefaults(configToRestore.handleDefaults);
        setInitialConfigApplied(true);
      } else {
        let restoreFound = false;
        if (!isAdminCreateModel && !isViewMode) {
          const savedConfigStr = localStorage.getItem(localStorageKey);
          if (savedConfigStr) {
            try {
              const localRestore = JSON.parse(savedConfigStr);
              if (localRestore.timestamp && (Date.now() - localRestore.timestamp < 24 * 60 * 60 * 1000)) {
                setPendingRestoreDialog(localRestore);
                setShowRestoreDialog(true);
                restoreFound = true;
              }
            } catch (e) {
              console.warn('Erreur parsing localStorage restore:', e);
            }
          }
        }
        
        if (!restoreFound) {
          setInitialConfigApplied(true);
        }
      }
    } catch (error) {
      console.error('Error loading model:', error);
    } finally {
      setLoading(false);
    }
  }, [id, router.query.prompt, parsePromptToConfig, localStorageKey, isEditMode, isViewMode, configIdToEdit, isAdminEditModel, modelId, fromAdmin]);

  useEffect(() => {
    if (!router.isReady) return;
    if (id) loadModel();
  }, [id, loadModel, router.isReady]);

  // Meuble partagé affiché : ?partage quitte l'adresse. Un rechargement propose alors de reprendre les modifications
  // faites depuis (sauvegarde locale) au lieu de rouvrir le meuble tel qu'il a été partagé.
  useEffect(() => {
    // En lecture seule, le lien partagé reste dans l'adresse : c'est lui qui garde la page en lecture seule
    if (!initialConfigApplied || typeof router.query[SHARE_QUERY_PARAM] !== 'string' || router.query.mode === 'view') return;
    const query = { ...router.query };
    delete query[SHARE_QUERY_PARAM];
    router.replace({ pathname: router.pathname, query }, undefined, { shallow: true });
  }, [initialConfigApplied, router]);

  const resetConfiguration = useCallback(() => {
    if (!initialConfig) {
      console.warn('⚠️ Aucune configuration initiale disponible');
      return;
    }

    setWidth(initialConfig.width);
    setHeight(initialConfig.height);
    setDepth(initialConfig.depth);
    setSocle(initialConfig.socle);
    setSocleHeight(parsePlinthHeight(initialConfig.socleHeight));
    setRoundedLeft(initialConfig.roundedLeft || false);
    setRoundedLeftWidth(initialConfig.roundedLeftWidth || ROUNDED_EDGE_DEFAULT_WIDTH_MM);
    setRoundedLeftDepth(initialConfig.roundedLeftDepth || ROUNDED_EDGE_DEFAULT_DEPTH_MM);
    setRoundedRight(initialConfig.roundedRight || false);
    setRoundedRightWidth(initialConfig.roundedRightWidth || ROUNDED_EDGE_DEFAULT_WIDTH_MM);
    setRoundedRightDepth(initialConfig.roundedRightDepth || ROUNDED_EDGE_DEFAULT_DEPTH_MM);
    setWorktop(initialConfig.worktop === true);
    setWorktopJoint(parseWorktopJoint(initialConfig.worktopJoint));
    setRootZone(normalizeZoneSplitRatios(JSON.parse(JSON.stringify(initialConfig.rootZone))));
    setFinish(initialConfig.finish);
    setDoorType(initialConfig.doorType || 'none');
    setDoorSide(initialConfig.doorSide || 'left');
    setSelectedZoneIds(['root']);
    setDeletedPanelIds(new Set());
    setSelectedPanelIds(new Set());

    try {
      localStorage.removeItem(localStorageKey);
    } catch (e) {
      console.warn('❌ Erreur lors de la suppression de localStorage', e);
    }
  }, [initialConfig, localStorageKey]);

  const applyPendingRestore = () => {
    if (!pendingRestoreConfig) return;
    const c = pendingRestoreConfig;
    
    setInitialConfigApplied(false);

    if (c.width) setWidth(c.width);
    if (c.height) setHeight(c.height);
    if (c.depth) setDepth(c.depth);
    if (c.socle) setSocle(c.socle);
    setSocleHeight(parsePlinthHeight(c.socleHeight));
    if (c.roundedLeft !== undefined) setRoundedLeft(c.roundedLeft);
    if (c.roundedLeftWidth !== undefined) setRoundedLeftWidth(c.roundedLeftWidth);
    if (c.roundedLeftDepth !== undefined) setRoundedLeftDepth(c.roundedLeftDepth);
    if (c.roundedRight !== undefined) setRoundedRight(c.roundedRight);
    if (c.roundedRightWidth !== undefined) setRoundedRightWidth(c.roundedRightWidth);
    if (c.roundedRightDepth !== undefined) setRoundedRightDepth(c.roundedRightDepth);
    if (c.worktop !== undefined) setWorktop(c.worktop === true);
    if (c.worktopJoint !== undefined) setWorktopJoint(parseWorktopJoint(c.worktopJoint));
    if (c.rootZone) {
      setRootZone(normalizeZoneSplitRatios(JSON.parse(JSON.stringify(c.rootZone))));
    }
    if (c.finish) setFinish(c.finish);
    if (c.color) setColor(c.color);
    if (c.colorLabel) setColorLabel(c.colorLabel);
    if (c.colorImage !== undefined) setSelectedColorImage(c.colorImage);
    if (c.selectedColorId !== undefined) setSelectedColorId(c.selectedColorId);
    if (c.useMultiColor !== undefined) setUseMultiColor(c.useMultiColor);
    if (c.componentColors) setComponentColors(JSON.parse(JSON.stringify(c.componentColors)));
    if (c.doorType) setDoorType(c.doorType);
    if (c.doorSide) setDoorSide(c.doorSide);
    if (c.mountingStyle) setMountingStyle(c.mountingStyle);
    if (c.installation !== undefined) setInstallation(c.installation === true);
    if (c.doorsOpen !== undefined) setDoorsOpen(c.doorsOpen);
    if (c.showDecorations !== undefined) setShowDecorations(c.showDecorations);
    if (c.deletedPanelIds) setDeletedPanelIds(new Set(c.deletedPanelIds));
    if (c.handles) setHandleDefaults(parseHandleDefaults(c.handles));

    setTimeout(() => {
      setInitialConfigApplied(true);
      setShowRestoreDialog(false);
      setPendingRestoreDialog(null);
      toast.success('Configuration restaurée');
    }, 100);
  };

  const discardPendingRestore = () => {
    localStorage.removeItem(localStorageKey);
    setShowRestoreDialog(false);
    setPendingRestoreDialog(null);
    setInitialConfigApplied(true);
  };

  // Texte de génération du meuble affiché (lib/configurator/promptWriter.ts) : le même pour le générateur Python, la
  // configuration enregistrée et le modèle du catalogue. `forGenerator` : type « M1 », le seul que le générateur lit
  // avec les 3 cotes du configurateur.
  const buildPromptText = useCallback(
    (forGenerator: boolean): string =>
      buildFurniturePromptText({
        type: templatePrompt?.match(/^(M[1-5])\(/)?.[1] ?? (typeof id === 'string' ? id.split('(')[0] : null),
        width,
        depth,
        height,
        roundedLeft: roundedLeft ? { width: roundedLeftWidth, depth: roundedLeftDepth } : null,
        roundedRight: roundedRight ? { width: roundedRightWidth, depth: roundedRightDepth } : null,
        socle,
        socleHeight,
        worktop,
        doorType,
        doorSide,
        root: rootZone,
        deletedPanelIds,
        handleModels,
        handleDefaults,
        forGenerator,
      }),
    [templatePrompt, id, width, depth, height, roundedLeft, roundedLeftWidth, roundedLeftDepth, roundedRight, roundedRightWidth, roundedRightDepth, socle, socleHeight, worktop, doorType, doorSide, rootZone, deletedPanelIds, handleModels, handleDefaults]
  );

  // Code de génération Python (modèle GLB et plan DXF de fabrication) du meuble affiché ; null sans modèle de départ
  const buildGenerationPrompt = useCallback(
    (): string | null => (/^M[1-5]\(/.test(templatePrompt ?? '') ? buildPromptText(true) : null),
    [templatePrompt, buildPromptText]
  );

  // Modèle GLB et plan DXF de fabrication, générés par le serveur au moment d'enregistrer : ils correspondent au meuble
  // enregistré. (Ils étaient refaits à chaque modification : une exécution Python par réglage, inutile tant qu'on
  // n'enregistre pas, et vite bloquée par la limite du serveur, 60 générations par 10 minutes.)
  const generateManufacturingFiles = useCallback(async (): Promise<{ glbUrl: string | null; dxfUrl: string | null }> => {
    const prompt = buildGenerationPrompt();
    if (!prompt) return { glbUrl: null, dxfUrl: null };
    setGenerating(true);
    try {
      let singleColor: string | undefined;
      let furnitureColors: FurnitureColors | undefined;

      // Plateau d'une autre couleur : couleurs par partie, même quand le reste du meuble est d'une seule couleur
      const worktopHex = worktop ? worktopColor?.hex || undefined : undefined;
      if (useMultiColor) {
        furnitureColors = {
          structure: componentColors.structure.hex || DEFAULT_COLOR_HEX,
          drawers: componentColors.drawers.hex || DEFAULT_COLOR_HEX,
          doors: componentColors.doors.hex || DEFAULT_COLOR_HEX,
          base: componentColors.base.hex || DEFAULT_COLOR_HEX,
          shelves: componentColors.shelves.hex || DEFAULT_COLOR_HEX,
          back: componentColors.back.hex || DEFAULT_COLOR_HEX,
          worktop: worktopHex,
        };
      } else if (worktopHex) {
        const single = selectedColorOption?.hex || color || DEFAULT_COLOR_HEX;
        furnitureColors = { structure: single, drawers: single, doors: single, base: single, shelves: single, back: single, worktop: worktopHex };
      } else {
        singleColor = selectedColorOption?.hex || undefined;
      }

      const excludeDoors = !doorsOpenRef.current || doorType === 'none';

      const deletedPanelsArray = Array.from(deletedPanelIds);

      const zonesForSegmentation = deletedPanelsArray.length > 0 ? rootZone : undefined;

      const result = await apiClient.generate.generate(
        prompt,
        excludeDoors,
        singleColor,
        furnitureColors,
        deletedPanelsArray.length > 0 ? deletedPanelsArray : undefined,
        zonesForSegmentation
      );

      return { glbUrl: result.glb_url || null, dxfUrl: result.dxf_url || null };
    } catch (error) {
      // Enregistrement quand même : l'admin garde le DXF générique (Admin › Configurations) et peut régénérer
      console.warn('Génération du modèle de fabrication impossible :', error instanceof Error ? error.message : error);
      return { glbUrl: null, dxfUrl: null };
    } finally {
      setGenerating(false);
    }
  }, [buildGenerationPrompt, selectedColorOption, useMultiColor, componentColors, worktop, worktopColor, color, doorType, deletedPanelIds, rootZone]);

  const handleToggleDoors = useCallback(() => {
    setDoorsOpen(prev => !prev);
  }, []);

  const handleMaterialChange = (key: string) => {
    // Les couleurs déjà choisies sont conservées : le meuble peut mélanger plusieurs matières
    setFinish(key);
  };

  const applySingleColor = (option: SampleColor) => {
    setSelectedColorId(option.id);
    setColor(option.hex || DEFAULT_COLOR_HEX);
    setColorLabel(option.name || selectedMaterialLabel);
    setSelectedColorImage(option.image_url || null);
  };

  // Couleur d'une partie du meuble : les autres parties gardent la leur
  const handleComponentColorChange = (component: ColorComponent, option: SampleColor) => {
    const entry = { colorId: option.id, hex: option.hex || DEFAULT_COLOR_HEX, imageUrl: option.image_url || null };
    // Le plateau a sa couleur à part : le reste du meuble ne change pas
    if (component === 'worktop') {
      setComponentColors((prev) => ({ ...prev, worktop: entry }));
      return;
    }
    setUseMultiColor(true);
    // Le plateau reste sur son propre choix (sinon la couleur de base de l'admin le suivrait)
    setComponentColors({ ...displayedComponentColors, worktop: componentColors.worktop, [component]: entry });
    // La structure donne la couleur principale (récapitulatif, enregistrement)
    if (component === 'structure') applySingleColor(option);
  };

  // Une seule couleur pour tout le meuble
  const handleApplyColorToAll = (option: SampleColor) => {
    applySingleColor(option);
    // Couleur qui n'existe pas en fond : tout le meuble la prend, sauf le fond qui garde sa couleur actuelle
    // (règle désactivée tant qu'aucune couleur n'est cochée « Disponible en fond », comme côté backend)
    if (!isBackAllowed(option) && allColorOptions.some(isBackAllowed)) {
      const entry = { colorId: option.id, hex: option.hex || DEFAULT_COLOR_HEX, imageUrl: option.image_url || null };
      const currentBack = displayedComponentColors.back.colorId != null ? displayedComponentColors.back : singleColorEntry;
      setComponentColors({
        structure: entry,
        doors: entry,
        drawers: entry,
        shelves: entry,
        base: entry,
        back: currentBack,
        worktop: componentColors.worktop,
      });
      setUseMultiColor(true);
      const backName = allColorOptions.find((o) => o.id === currentBack.colorId)?.name;
      toast(
        `${displayColorName(option.name)} n'existe pas en fond${backName ? ` : le fond reste en ${displayColorName(backName)}` : ''}.`,
        { id: 'back-colour' }
      );
      return;
    }
    setUseMultiColor(false);
  };

  const saveAsModel = async () => {
    if (hasZoneIssues) {
      toast.error(`Ce meuble dépasse une limite de fabrication : ${constraintIssues[0].message}`);
      focusZoneIssue();
      return;
    }

    if (!isAdminCreateModel && !isAdminEditModel) {
      toast.error("Vous devez être en mode administration pour effectuer cette action.");
      return;
    }

    try {
      setIsSavingModel(true);

      const finalImageUrl = modelForm.imageUrl;

      // Même texte que celui d'une configuration enregistrée (avant : sans « E », donc sans côtés ni dessus au générateur)
      const fullPrompt = buildPromptText(false);

      const currentConfigData = {
        dimensions: { width, depth, height },
        styling: {
          materialKey: selectedMaterialKey,
          materialLabel: selectedMaterialLabel,
          finish,
          color,
          colorLabel,
          colorId: selectedColorId,
          colorImage: selectedColorImage,
          selectedColorId,
          socle,
          socleHeight: parsePlinthHeight(socleHeight),
        },
        features: { doorsOpen, doorType, doorSide, mountingStyle, roundedLeft, roundedLeftWidth, roundedLeftDepth, roundedRight, roundedRightWidth, roundedRightDepth, worktop, worktopJoint },
        advancedZones: JSON.parse(JSON.stringify(rootZone)),
        handles: handleDefaults,
        useMultiColor,
        componentColors: componentColorsWithWorktop,
        // Comme buildConfigPayload : le prix du modèle, calculé par le backend, suit les panneaux retirés
        deletedPanelIds: Array.from(deletedPanelIds),
      };

      // Sans prix : le backend estime celui du modèle depuis config_data, et le recalcule à chaque affichage
      const payload = {
        name: modelForm.name,
        description: modelForm.description,
        prompt: fullPrompt,
        category: modelForm.category,
        image_url: finalImageUrl || '/images/accueil image/meubletv.jpg',
        config_data: currentConfigData,
      };

      const url = isAdminEditModel ? `/backend/api/models.php?id=${modelId}` : '/backend/api/models.php';
      const method = isAdminEditModel ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method: method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      if (response.status === 401 || response.status === 403) {
        toast.error("Session admin expirée ou accès refusé (Status: " + response.status + ")");
        throw new Error('Votre session administrateur a expiré. Veuillez vous reconnecter au tableau de bord.');
      }

      if (!response.ok) {
        let errorMessage = 'Erreur lors de la création du modèle';
        try {
          const errData = await response.json();
          errorMessage = errData.error || errorMessage;
          console.error('API Error Data:', errData);
        } catch (e) {
          console.error('Failed to parse error response', e);
          const text = await response.text();
          console.error('API Raw response:', text);
          errorMessage += " (Status: " + response.status + ")";
        }
        throw new Error(errorMessage);
      }

      toast.success(isAdminEditModel ? 'Le modèle a été mis à jour avec succès !' : 'Le modèle a été ajouté au catalogue avec succès !');
      setIsCreateModelDialogOpen(false);
      setShowModelCreatedModal(true);
    } catch (err: any) {
      console.error('CRITICAL ERROR saveAsModel:', err);
      toast.error(err.message || 'Erreur lors de l\'enregistrement du modèle');
    } finally {
      setIsSavingModel(false);
    }
  };

  // Meuble hors limites de fabrication : on le signale et on montre la zone en cause
  const reportZoneIssues = () => {
    if (!hasZoneIssues) return false;
    toast.error(`Ce meuble dépasse une limite de fabrication : ${constraintIssues[0].message}`);
    focusZoneIssue();
    return true;
  };

  // Le meuble affiché dans le format enregistré en base, et son code de fabrication : ce que gardent « Valider » et le
  // lien de partage
  const buildConfigPayload = () => {
    const fullPrompt = buildPromptText(false);

    const configData = {
      dimensions: { width, depth, height },
      styling: {
        materialKey: selectedMaterialKey,
        materialLabel: selectedMaterialLabel,
        finish,
        color,
        colorLabel,
        colorId: selectedColorId,
        colorImage: selectedColorImage,
        selectedColorId,
        socle,
        socleHeight: parsePlinthHeight(socleHeight),
      },
      features: { doorsOpen, doorType, doorSide, mountingStyle, installation, roundedLeft, roundedLeftWidth, roundedLeftDepth, roundedRight, roundedRightWidth, roundedRightDepth, worktop, worktopJoint },
      advancedZones: rootZone,
      // Poignée du meuble ; celle d'une porte ou d'un tiroir est dans sa zone
      handles: handleDefaults,
      useMultiColor,
      componentColors: componentColorsWithWorktop,
      deletedPanelIds: Array.from(deletedPanelIds),
    };

    return { fullPrompt, configData };
  };

  // Lien court vers le meuble affiché (bouton Partager, demande de projet). Le backend rend le même code pour un
  // meuble identique : partager deux fois de suite ne crée pas deux liens.
  const shareCurrentConfiguration = async () => {
    const { fullPrompt, configData } = buildConfigPayload();
    const code = await createConfigurationShare(String(id), fullPrompt, configData);
    return { code, link: configurationShareUrl(window.location.origin, String(id), code) };
  };

  // Bouton final. Un client envoie sa demande par e-mail, sans compte. L'admin, ou un client qui modifie une
  // configuration déjà enregistrée dans son compte, enregistre comme avant.
  const validateConfiguration = () => {
    if (isAdmin || (isEditMode && editingConfigId)) {
      saveConfiguration();
      return;
    }
    if (reportZoneIssues()) return;
    // Un meuble que le backend ne sait pas chiffrer ne peut pas partir en demande avec un prix faux ou ancien
    const pricing = currentPriceOrReason();
    if ('reason' in pricing) {
      toast.error(pricing.reason);
      return;
    }
    setShowRequestDialog(true);
  };

  const saveConfiguration = async () => {
    if (reportZoneIssues()) return;
    // Le backend recalcule le prix à l'enregistrement ; on n'envoie jamais un ancien prix
    const pricing = currentPriceOrReason();
    if ('reason' in pricing) {
      setErrorMessage(pricing.reason);
      setShowErrorModal(true);
      return;
    }

    const isAdminEditingConfig = isEditMode && editingConfigId;

    let configNameInput = editingConfigName;

    if (!isAdminEditingConfig && !(isAdmin && editingConfigId)) {
      const promptedName = prompt('Nom de cette configuration :', editingConfigName || '');
      if (promptedName === null) return;
      if (!promptedName.trim()) {
        setErrorMessage('Veuillez donner un nom à la configuration');
        setShowErrorModal(true);
        return;
      }
      configNameInput = promptedName;
    }

    try {
      const { fullPrompt, configData } = buildConfigPayload();
      const { glbUrl, dxfUrl } = await generateManufacturingFiles();

      const payload = {
        id: editingConfigId ?? undefined,
        name: configNameInput.trim(),
        model_id: model?.id ? Number(model.id) : null,
        prompt: fullPrompt,
        config_data: configData,
        glb_url: glbUrl,
        dxf_url: dxfUrl,
        price: pricing.price,
        thumbnail_url: glbUrl,
        status: isAdmin ? (editingConfiguration?.status || 'en_attente_validation') : 'en_attente_validation',
      };

      const response = await fetch('/backend/api/configurations/save.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const backendError = errorData.error || 'Erreur lors de la sauvegarde';

        if (response.status === 401) {
          if (isAdminEditingConfig) {
            setErrorMessage('Votre session admin a expiré.\n\nVeuillez vous reconnecter au panel admin puis réessayer.');
          } else if (isAdmin) {
            setErrorMessage('Un administrateur ne peut pas créer de configuration.\n\nPour créer une configuration, vous devez :\n1. Vous déconnecter du panel admin\n2. Vous connecter en tant que client\n3. Puis créer votre configuration');
          } else {
            setErrorMessage(backendError);
          }
          setShowErrorModal(true);
        } else {
          setErrorMessage(backendError);
          setShowErrorModal(true);
        }
        throw new Error(backendError);
      }

      const result = await response.json();
      
      localStorage.removeItem(localStorageKey);
      
      setEditingConfigName(configNameInput.trim());

      if (result.configuration) {
        setShowConfirmationModal(true);
      }
    } catch (err: unknown) {
      console.error('Erreur saveConfiguration:', err);
    }
  };

  const handleAdminEdit = useCallback(() => {
    const { mode, ...rest } = router.query;
    router.push({
      pathname: router.pathname,
      // Meuble partagé (sans configuration enregistrée) : le configurateur ordinaire, à partager de nouveau une fois modifié
      query: rest.configId ? { ...rest, mode: 'edit' } : rest,
    }, undefined, { shallow: true });
  }, [router]);

  const handleOwnerEdit = useCallback(() => {
    const { mode, configId, ...rest } = router.query;
    router.push({
      pathname: router.pathname,
      query: { ...rest, configId, mode: 'edit' },
    }, undefined, { shallow: false });
  }, [router]);

  const isConfigOwner = useMemo(() => {
    if (!customer) return false;

    if (isViewMode && configIdToEdit && isAuthenticated) {
      return true;
    }

    if (!editingConfiguration) return false;
    const configUserId = editingConfiguration.user_id || editingConfiguration.customer_id;
    return configUserId && String(configUserId) === String(customer.id);
  }, [customer, editingConfiguration, isViewMode, configIdToEdit, isAuthenticated]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-am-paper">
        <div className="text-center">
          <div className="mx-auto h-8 w-8 animate-spin border-2 border-am-navy border-t-transparent" style={{ borderRadius: '50%' }} />
          <p className="mt-4 text-sm text-black/65">Chargement de la configuration...</p>
        </div>
      </div>
    );
  }

  const modelCategories = availableCategories.length > 0 
    ? availableCategories.map(cat => ({ id: cat.slug, label: cat.name }))
    : [
        { id: "dressing", label: "Dressings" },
        { id: "bibliotheque", label: "Bibliothèques" },
        { id: "buffet", label: "Buffets" },
        { id: "bureau", label: "Bureaux" },
        { id: "meuble-tv", label: "Meubles TV" },
        { id: "sous-escalier", label: "Sous-escaliers" },
        { id: "tete-de-lit", label: "Têtes de lit" },
      ];

  if (!model) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-am-paper p-6 text-center">
        <IconInfoCircle className="h-12 w-12 text-am-navy mb-4" />
        <h1 className="text-2xl text-black mb-2">Configuration introuvable</h1>
        <p className="text-black/65 max-w-md mb-8">
          Désolé, nous ne parvenons pas à charger cette configuration. Elle n&apos;existe peut-être plus ou le lien est incorrect.
        </p>
        <button 
          onClick={() => router.push('/')}
          className="bg-am-navy text-white px-8 py-3 text-sm font-medium hover:bg-am-navy/90 transition-colors"
          style={{ borderRadius: '2px' }}
        >
          Retour à l&apos;accueil
        </button>
      </div>
    );
  }

  if (!model) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-am-paper">
        <div className="text-center">
          <h1 className="text-2xl text-black">Modèle non trouvé</h1>
          <button
            onClick={() => router.push('/')}
            className="mt-6 bg-am-navy px-6 py-3 text-sm font-medium text-white"
            style={{ borderRadius: '2px' }}
          >
            Retour à l&apos;accueil
          </button>
        </div>
      </div>
    );
  }

  // Réglages communs à tous les panneaux de zone (Division, Portes, Finitions)
  const zoneEditorProps = {
    rootZone,
    selectedZoneIds,
    onRootZoneChange: setRootZone,
    onSelectedZoneIdsChange: setSelectedZoneIds,
    onToggleLight: toggleZoneLight,
    onToggleCableHole: toggleZoneCableHole,
    onToggleDressing: toggleZoneDressing,
    onGroupZones: groupZones,
    onSetZoneContent: setZoneContent,
    onSetDoorContent: setZoneDoorContent,
    onDeleteSection: deleteSection,
    width: usableWidthMm,
    height,
    depth,
    mountingStyle,
    hasSocle: socle !== 'none',
    plinthHeightMm: plinthHeightMm(socle, socleHeight),
    hasWorktop: worktop,
    onSelectZone: handleZoneClick,
    isAdminCreateModel,
    hideCanvas: true,
  };

  return (
    <LimitRulesProvider value={limitRules}>
      {/* Repli quand le serveur n'a pas pu lire le modèle */}
      {!serverSeo && <Seo {...modelSeo(model)} image={model.image_url} noindex={isAdminCreateModel} />}
      <Toaster position="top-center" />

      <Dialog open={isCreateModelDialogOpen} onOpenChange={setIsCreateModelDialogOpen}>
        <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {isAdminEditModel ? 'Mettre à jour le modèle' : 'Enregistrer comme modèle de catalogue'}
            </DialogTitle>
            <DialogDescription>
              {isAdminEditModel 
                ? 'Les modifications seront appliquées à ce modèle dans le catalogue.'
                : 'Ce meuble sera ajouté à la liste des modèles disponibles pour tous les clients.'}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="name">Nom du modèle</Label>
              <Input
                id="name"
                value={modelForm.name}
                onChange={(e) => {
                  setModelForm({ ...modelForm, name: e.target.value });
                }}
                placeholder="Ex: Dressing Élégance"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="category">Catégorie</Label>
              <Select 
                value={modelForm.category} 
                onValueChange={(value) => setModelForm({ ...modelForm, category: value })}
              >
                <SelectTrigger id="category">
                  <SelectValue placeholder="Choisir une catégorie" />
                </SelectTrigger>
                <SelectContent>
                  {modelCategories.map((cat) => (
                    <SelectItem key={cat.id} value={cat.id}>
                      {cat.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1">
              <span className="text-sm font-medium">Prix estimé du modèle</span>
              <p className={`text-lg font-semibold ${priceError ? 'text-am-wine' : ''}`}>
                {priceError
                  ? 'Prix indisponible'
                  : priceEstimate
                    ? `${formatPrice(priceEstimate.price)} (${formatPriceRange(priceEstimate)})`
                    : '…'}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {priceError
                  ? priceError
                  : 'Calculé par le serveur avec la grille de prix actuelle, puis recalculé à chaque affichage du modèle : rien à saisir. Livraison en plus.'}
              </p>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="image">Photo du modèle</Label>
              <div className="flex flex-col gap-3">
                {modelForm.imageUrl && (
                  <div className="relative aspect-video w-full overflow-hidden rounded-md border">
                    <img 
                      src={modelForm.imageUrl} 
                      alt="Aperçu" 
                      className="h-full w-full object-cover"
                    />
                    <button 
                      onClick={() => setModelForm({ ...modelForm, imageUrl: '' })}
                      className="absolute right-2 top-2 rounded-full bg-black/50 p-1 text-white hover:bg-black/70"
                    >
                      <IconTablerX className="h-4 w-4" />
                    </button>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <Input
                    id="image"
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    disabled={isUploading}
                    className="cursor-pointer"
                  />
                  {isUploading && <IconRefresh className="h-4 w-4 animate-spin text-am-navy" />}
                </div>
                <p className="text-[10px] text-muted-foreground italic">
                  Format JPG, PNG ou WEBP. Max 20Mo.
                </p>
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                value={modelForm.description}
                onChange={(e) => setModelForm({ ...modelForm, description: e.target.value })}
                placeholder="Description du meuble..."
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsCreateModelDialogOpen(false)}>Annuler</Button>
            <Button
              onClick={() => {
                saveAsModel();
              }}
              disabled={!modelForm.name}
              className="bg-am-navy text-white"
            >
              {isAdminEditModel ? 'Mettre à jour' : 'Enregistrer le modèle'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="flex min-h-screen flex-col bg-am-paper lg:h-screen lg:overflow-hidden">
        <header className="flex-shrink-0 border-b border-black/10 bg-am-paper">
          <div className="mx-auto flex h-14 items-center justify-between px-4 lg:h-16 lg:max-w-screen-2xl lg:px-6">
            <div className="flex items-center gap-3 lg:gap-4">
              <Link
                href="/models"
                className="flex h-9 w-9 items-center justify-center border border-black/10 text-black/65 transition-colors hover:border-am-navy hover:text-black lg:h-10 lg:w-10"
                style={{ borderRadius: '2px' }}
              >
                <ChevronLeft className="h-5 w-5" />
              </Link>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-base text-black lg:text-lg">{model.name}</h1>
                  {isViewMode && isAdmin && (
                    <span className="bg-blue-100 text-blue-700 eyebrow px-2 py-0.5 rounded font-medium">Vue Admin</span>
                  )}
                  {isViewMode && !isAdmin && isConfigOwner && (
                    <span className="bg-emerald-100 text-emerald-700 eyebrow px-2 py-0.5 rounded font-medium">Ma configuration</span>
                  )}
                  {isEditMode && editingConfigId && isAdmin && (
                    <span className="bg-orange-100 text-orange-700 eyebrow px-2 py-0.5 rounded font-medium">Édition Admin</span>
                  )}
                  {isEditMode && editingConfigId && !isAdmin && isConfigOwner && (
                    <span className="bg-amber-100 text-amber-700 eyebrow px-2 py-0.5 rounded font-medium">Modification</span>
                  )}
                  {editingConfigName && (isEditMode || isViewMode) && (
                    <span className="text-[11px] text-black/65 font-medium">&quot;{editingConfigName}&quot;</span>
                  )}
                </div>
                <p className="hidden text-xs text-black/65 sm:block">
                  {isViewMode
                    ? (isAdmin ? 'Consultation de la configuration client' : 'Aperçu de votre configuration')
                    : (isEditMode && editingConfigId
                        ? (isAdmin ? 'Modification de la configuration client' : 'Modifier votre configuration')
                        : 'Configurateur sur mesure')}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {!isAdminCreateModel && !isAdminEditModel && isAuthenticated && customer && (
                <span className="hidden text-xs text-black/65 md:block">
                  {customer.first_name} {customer.last_name}
                </span>
              )}
              {!isAdminCreateModel && !isAdminEditModel && (
                <ShareButton
                  getLink={async () => (await shareCurrentConfiguration()).link}
                  disabled={!initialConfigApplied}
                />
              )}
              <Link
                href="/"
                className="text-base font-semibold tracking-[-0.05em] text-black lg:text-lg"
              >
                ArchiMeuble
              </Link>
            </div>
          </div>
        </header>

        <div className="flex flex-col lg:min-h-0 lg:flex-1 lg:flex-row lg:overflow-hidden">
          <div className="sticky top-0 z-30 flex flex-col bg-am-paper lg:static lg:z-auto lg:flex-1">
            <div className="relative h-[40vh] min-h-[260px] lg:h-auto lg:flex-1">
              <div className="absolute inset-0">
                {!show3DView && (
                  <div ref={planViewportRef} className="h-full w-full overflow-auto bg-am-paper px-3 pb-3 pt-14 sm:px-8 sm:pb-8 sm:pt-20">
                    {webglUnavailable && (
                      <p role="status" className="m-0 mb-3 text-center text-xs leading-snug text-black/70 sm:text-sm">
                        La vue 3D ne peut pas s&apos;afficher sur cet appareil : configurez votre meuble avec ce plan.
                      </p>
                    )}
                    <ZoneEditor
                      rootZone={rootZone}
                      selectedZoneIds={selectedZoneIds}
                      onRootZoneChange={setRootZone}
                      onSelectedZoneIdsChange={setSelectedZoneIds}
                      width={usableWidthMm}
                      height={height}
                      depth={depth}
                      hasSocle={socle !== 'none'}
                      plinthHeightMm={plinthHeightMm(socle, socleHeight)}
                      hasWorktop={worktop}
                      roundedLeft={roundedLeft}
                      roundedLeftWidthMm={roundedLeftWidth}
                      roundedRight={roundedRight}
                      roundedRightWidthMm={roundedRightWidth}
                      onFurnitureDimensionChange={isViewMode ? undefined : handlePlanDimensionChange}
                      onSelectZone={isViewMode ? undefined : handleZoneClick}
                      canvasMaxHeight={isMobile ? 190 : planViewportHeight ? Math.min(720, Math.max(240, planViewportHeight - 230)) : undefined}
                      hideControls
                      deletedPanelIds={deletedPanelIds}
                    />
                  </div>
                )}
                {/* La vue 3D reste montée pendant le plan 2D, cachée et en pause : y revenir ne recrée pas le contexte
                    WebGL (textures, ombres, shaders), ce qui faisait ramer chaque passage et perdre le contexte */}
                {!webglUnavailable && (
                  <div
                    className={show3DView ? 'h-full w-full' : 'pointer-events-none invisible absolute inset-0'}
                    aria-hidden={!show3DView || undefined}
                  >
                    <ThreeViewer
                      paused={!show3DView}
                      onWebGLUnavailable={handleWebGLUnavailable}
                      width={width}
                      height={height}
                      depth={depth}
                      color={color}
                      imageUrl={selectedColorImage}
                      hasSocle={socle !== 'none'}
                      socle={socle}
                      socleHeightMm={plinthHeightMm(socle, socleHeight)}
                      hasWorktop={worktop}
                      worktopJoint={worktopJoint}
                      roundedLeft={roundedLeft}
                      roundedLeftWidth={roundedLeftWidth}
                      roundedLeftDepth={roundedLeftDepth}
                      roundedRight={roundedRight}
                      roundedRightWidth={roundedRightWidth}
                      roundedRightDepth={roundedRightDepth}
                      rootZone={rootZone}
                      selectedZoneIds={highlightedZoneIds}
                      selectionTint={activeStep !== STEP.MATERIALS}
                      neighborZoneIds={neighborZoneIds}
                      onAddNeighbor={isViewMode ? undefined : handleAddNeighbor}
                      removableZoneIds={removableZoneIds}
                      onRemoveFromSelection={isViewMode ? undefined : handleRemoveFromSelection}
                      onSelectZone={isViewMode ? undefined : handleZoneSelect3D}
                      isBuffet={furnitureStructure?.isBuffet}
                      doorsOpen={doorsOpen}
                      showDecorations={showDecorations}
                      hideFacades={hideFacades}
                      roomScene={roomScene}
                      roomLightsOn={roomLightsOn}
                      onToggleDoors={isViewMode ? undefined : handleToggleDoors}
                      componentColors={componentColorsWithWorktop}
                      useMultiColor={useMultiColor}
                      doorType={doorType}
                      doorSide={doorSide}
                      mountingStyle={mountingStyle}
                      selectedPanelIds={isViewMode ? new Set<string>() : selectedPanelIds}
                      onSelectPanel={isViewMode || !wideViewer ? undefined : handlePanelSelect}
                      deletedPanelIds={deletedPanelIds}
                      // Poignées de glissement des planches : à l'étape Division seulement
                      onResizeDivider={!isViewMode && activeStep === STEP.DIVISION ? handleDividerResize : undefined}
                      onResizeZoneInterior={isViewMode ? undefined : handleZoneInteriorResize}
                      handleModels={handleModels}
                      handleDefaults={handleDefaults}
                    />
                  </div>
                )}
                <div className="absolute right-3 top-3 z-20 flex overflow-hidden border border-black/10 bg-white shadow-sm lg:right-4 lg:top-4" style={{ borderRadius: '2px' }}>
                  <button
                    type="button"
                    onClick={() => chooseView(false)}
                    aria-pressed={!show3DView}
                    className={`px-3 py-2 text-xs font-medium transition-colors ${
                      !show3DView
                        ? 'bg-am-navy text-white'
                        : 'text-black/65 hover:bg-am-mist/30 hover:text-black'
                    }`}
                  >
                    Plan 2D
                  </button>
                  <button
                    type="button"
                    onClick={() => chooseView(true)}
                    aria-pressed={show3DView}
                    disabled={webglUnavailable}
                    title={webglUnavailable ? "La vue 3D n'est pas disponible sur cet appareil" : undefined}
                    className={`flex items-center gap-1.5 border-l border-black/10 px-3 py-2 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                      show3DView
                        ? 'bg-am-navy text-white'
                        : 'text-black/65 hover:bg-am-mist/30 hover:text-black'
                    }`}
                  >
                    <Box className="h-3.5 w-3.5" />
                    Vue 3D
                  </button>
                </div>
                {/* Mobile : ces commandes du viewer vivaient dans la barre du bas, avec des emoji sans libellé */}
                {!isViewMode && (
                  <div className="absolute left-3 top-3 z-20 flex gap-1 lg:hidden">
                    <button
                      type="button"
                      onClick={undoZone}
                      disabled={!canUndoZone}
                      aria-label="Annuler"
                      className="flex h-10 w-10 items-center justify-center border border-black/10 bg-white text-black shadow-sm disabled:text-black/30"
                      style={{ borderRadius: '2px' }}
                    >
                      <Undo2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={redoZone}
                      disabled={!canRedoZone}
                      aria-label="Rétablir"
                      className="flex h-10 w-10 items-center justify-center border border-black/10 bg-white text-black shadow-sm disabled:text-black/30"
                      style={{ borderRadius: '2px' }}
                    >
                      <Redo2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
                <div className="absolute right-3 top-14 z-20 flex flex-col gap-2 lg:hidden">
                  {show3DView && (
                    <button
                      type="button"
                      onClick={() => {
                        const index = ROOM_SCENES.findIndex((s) => s.id === roomScene);
                        chooseRoomScene(ROOM_SCENES[(index + 1) % ROOM_SCENES.length].id);
                      }}
                      aria-label={`Pièce : ${ROOM_SCENES.find((s) => s.id === roomScene)?.label} (changer)`}
                      className="flex h-10 w-10 items-center justify-center border border-black/10 bg-white text-black shadow-sm"
                      style={{ borderRadius: '2px' }}
                    >
                      {roomScene === 'living' ? <Sofa className="h-4 w-4" /> : roomScene === 'bedroom' ? <BedDouble className="h-4 w-4" /> : <Square className="h-4 w-4" />}
                    </button>
                  )}
                  {show3DView && roomScene !== 'neutral' && (
                    <button
                      type="button"
                      onClick={() => setRoomLightsOn(!roomLightsOn)}
                      aria-pressed={roomLightsOn}
                      aria-label={roomLightsOn ? 'Éteindre les lumières' : 'jour / nuit'}
                      className={`flex h-10 w-10 items-center justify-center border shadow-sm ${
                        roomLightsOn ? 'border-am-navy bg-am-navy text-white' : 'border-black/10 bg-white text-black'
                      }`}
                      style={{ borderRadius: '2px' }}
                    >
                      {roomLightsOn ? <Lightbulb className="h-4 w-4" /> : <LightbulbOff className="h-4 w-4" />}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowDecorations(!showDecorations)}
                    aria-pressed={showDecorations}
                    aria-label={showDecorations ? 'Cacher les décorations' : 'Afficher les décorations'}
                    className={`flex h-10 w-10 items-center justify-center border shadow-sm ${
                      showDecorations ? 'border-am-navy bg-am-navy text-white' : 'border-black/10 bg-white text-black'
                    }`}
                    style={{ borderRadius: '2px' }}
                  >
                    <Sparkles className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleDoors}
                    aria-pressed={doorsOpen}
                    aria-label={doorsOpen ? 'Fermer les portes' : 'Ouvrir les portes'}
                    className={`flex h-10 w-10 items-center justify-center border shadow-sm ${
                      doorsOpen ? 'border-am-navy bg-am-navy text-white' : 'border-black/10 bg-white text-black'
                    }`}
                    style={{ borderRadius: '2px' }}
                  >
                    {doorsOpen ? <DoorClosed className="h-4 w-4" /> : <DoorOpen className="h-4 w-4" />}
                  </button>
                  {canHideFacades && (
                    <button
                      type="button"
                      onClick={() => setHideFacades(!hideFacades)}
                      aria-pressed={hideFacades}
                      aria-label={hideFacades ? 'Afficher les tiroirs et portes' : 'Cacher les tiroirs et portes'}
                      className={`flex h-10 w-10 items-center justify-center border shadow-sm ${
                        hideFacades ? 'border-am-navy bg-am-navy text-white' : 'border-black/10 bg-white text-black'
                      }`}
                      style={{ borderRadius: '2px' }}
                    >
                      <EyeOff className="h-4 w-4" />
                    </button>
                  )}
                </div>
                {!isViewMode && showQuickMenu && quickMenu && (
                  <ZoneQuickMenu
                    title={quickMenu.title}
                    size={quickMenu.size}
                    onPrev={quickMenu.neighbours ? () => selectZoneFromMenu(quickMenu.neighbours!.prev) : undefined}
                    onNext={quickMenu.neighbours ? () => selectZoneFromMenu(quickMenu.neighbours!.next) : undefined}
                    onParent={quickMenu.parentId ? () => selectZoneFromMenu(quickMenu.parentId!) : undefined}
                    onDelete={quickMenu.canDelete ? () => deleteSection(selectedZoneIds[0]) : undefined}
                    onClose={() => setSelectedZoneIds([])}
                  />
                )}
                {!isViewMode && panelMenu && (
                  <ZoneQuickMenu
                    title={panelMenu.title}
                    subtitle={panelMenu.subtitle}
                    deleteLabel="Supprimer la planche"
                    deleteHint="Retirer cette planche du meuble"
                    onDelete={panelMenu.deleted ? undefined : () => toggleSelectedPanelsDeleted('delete')}
                    onRestore={panelMenu.deleted ? () => toggleSelectedPanelsDeleted('restore') : undefined}
                    onClose={() => setSelectedPanelIds(new Set())}
                  />
                )}
                <div className="absolute bottom-4 right-4 z-20 hidden flex-col gap-2 lg:flex">
                  {show3DView && (
                    <div
                      role="group"
                      aria-label="Pièce"
                      className="flex overflow-hidden border border-black/10 bg-white shadow-sm"
                      style={{ borderRadius: '2px' }}
                    >
                      {ROOM_SCENES.map((scene, index) => (
                        <button
                          key={scene.id}
                          type="button"
                          onClick={() => chooseRoomScene(scene.id)}
                          aria-pressed={roomScene === scene.id}
                          className={`h-10 flex-1 px-3 text-sm font-medium transition-colors ${index > 0 ? 'border-l border-black/10' : ''} ${
                            roomScene === scene.id ? 'bg-am-navy text-white' : 'text-black/65 hover:bg-am-mist/30 hover:text-black'
                          }`}
                        >
                          {scene.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {show3DView && roomScene !== 'neutral' && (
                    <button
                      type="button"
                      onClick={() => setRoomLightsOn(!roomLightsOn)}
                      aria-pressed={roomLightsOn}
                      className={`flex h-10 items-center gap-2 border px-4 text-sm font-medium shadow-sm transition-all ${
                        roomLightsOn
                          ? 'border-am-navy bg-am-navy text-white'
                          : 'border-black/10 bg-white text-black/65 hover:border-am-navy hover:text-black'
                      }`}
                      style={{ borderRadius: '2px' }}
                      title={roomLightsOn ? 'Revenir à la lumière du jour' : 'Allumer les lampes de la pièce (ambiance du soir)'}
                    >
                      <Lightbulb className={`h-4 w-4 ${roomLightsOn ? 'text-yellow-400' : ''}`} />
                      <span>{roomLightsOn ? 'Éteindre les lumières' : 'Allumer les lumières'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowDecorations(!showDecorations)}
                    className={`flex h-10 items-center gap-2 border px-4 text-sm font-medium shadow-sm transition-all ${
                      showDecorations
                        ? 'border-am-navy bg-am-navy text-white'
                        : 'border-black/10 bg-white text-black/65 hover:border-am-navy hover:text-black'
                    }`}
                    style={{ borderRadius: '2px' }}
                    title={showDecorations ? "Cacher les décorations" : "Afficher les décorations"}
                  >
                    <Sparkles className={`h-4 w-4 ${showDecorations ? 'text-yellow-400' : ''}`} />
                    <span>Décorations</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleDoors}
                    className={`flex h-10 items-center gap-2 border px-4 text-sm font-medium shadow-sm transition-all ${
                      doorsOpen
                        ? 'border-am-navy bg-am-navy text-white'
                        : 'border-black/10 bg-white text-black/65 hover:border-am-navy hover:text-black'
                    }`}
                    style={{ borderRadius: '2px' }}
                  >
                    <Box className="h-4 w-4" />
                    <span>{doorsOpen ? 'Fermer les portes' : 'Ouvrir les portes'}</span>
                  </button>

                  {canHideFacades && (
                    <button
                      type="button"
                      onClick={() => setHideFacades(!hideFacades)}
                      aria-pressed={hideFacades}
                      className={`flex h-10 items-center gap-2 border px-4 text-sm font-medium shadow-sm transition-all ${
                        hideFacades
                          ? 'border-am-navy bg-am-navy text-white'
                          : 'border-black/10 bg-white text-black/65 hover:border-am-navy hover:text-black'
                      }`}
                      style={{ borderRadius: '2px' }}
                      title="Masquer les tiroirs et les portes pour mieux voir les séparations"
                    >
                      <EyeOff className="h-4 w-4" />
                      <span>{hideFacades ? 'Afficher les tiroirs et portes' : 'Cacher les tiroirs et portes'}</span>
                    </button>
                  )}
                </div>

                {!isViewMode && (
                  <div className="absolute top-4 left-4 z-20 hidden flex-row gap-2 lg:flex">
                    <button
                      type="button"
                      onClick={undoZone}
                      disabled={!canUndoZone}
                      className={`flex h-10 w-10 items-center justify-center border shadow-sm transition-all ${
                        canUndoZone
                          ? 'border-black/10 bg-white text-black/65 hover:border-am-navy hover:text-black'
                          : 'border-black/10 bg-am-mist/15 text-black/30 cursor-not-allowed'
                      }`}
                      style={{ borderRadius: '2px' }}
                      title="Annuler (Ctrl+Z)"
                    >
                      <Undo2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={redoZone}
                      disabled={!canRedoZone}
                      className={`flex h-10 w-10 items-center justify-center border shadow-sm transition-all ${
                        canRedoZone
                          ? 'border-black/10 bg-white text-black/65 hover:border-am-navy hover:text-black'
                          : 'border-black/10 bg-am-mist/15 text-black/30 cursor-not-allowed'
                      }`}
                      style={{ borderRadius: '2px' }}
                      title="Rétablir (Ctrl+Y)"
                    >
                      <Redo2 className="h-4 w-4" />
                    </button>
                  </div>
                )}

                {generating && (
                  <div
                    role="status"
                    className="pointer-events-none absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 border border-black/10 bg-white/95 px-3 py-1.5 text-[11px] font-medium text-black/65 shadow-sm lg:bottom-4"
                    style={{ borderRadius: '2px' }}
                  >
                    <span className="h-3 w-3 animate-spin border-2 border-am-navy border-t-transparent" style={{ borderRadius: '50%' }} />
                    Préparation des plans de fabrication…
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col border-t border-black/10 bg-am-paper lg:min-h-0 lg:w-[620px] lg:flex-none lg:border-l lg:border-t-0">
            {isViewMode ? (
              <ConfigurationSummary
                width={width}
                height={height}
                depth={depth}
                finish={finish}
                color={color}
                colorLabel={colorLabel}
                socle={socle}
                socleHeight={socleHeight}
                worktop={worktop}
                rootZone={rootZone}
                priceEstimate={priceEstimate}
                priceError={priceError}
                savedQuote={savedQuote}
                modelName={model?.name}
                isAdmin={isAdmin}
                onEdit={handleAdminEdit}
                mountingStyle={mountingStyle}
                installation={installation}
                isOwner={isConfigOwner}
                onEditOwn={handleOwnerEdit}
                handleModels={handleModels}
                handleDefaults={handleDefaults}
              />
            ) : (
              <>
                <div className="flex-shrink-0 border-b border-black/10 px-4 pb-3 pt-4 sm:px-6">
                  <StepNav
                    steps={CONFIG_STEPS}
                    activeStep={activeStep}
                    visited={visitedSteps}
                    onSelect={goToStep}
                  />
                </div>

                <div ref={stepContentRef} className="px-4 pb-24 pt-5 sm:px-6 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pb-0">
                  <div className="space-y-6 pb-6">
                    {canIgnoreLimits && (
                      <div className="border border-dashed border-am-navy/40 bg-am-navy/5 px-4 py-3 text-xs" style={{ borderRadius: '2px' }}>
                        <label className="flex cursor-pointer items-start gap-3">
                          <input
                            type="checkbox"
                            checked={ignoreLimits}
                            onChange={(event) => setIgnoreLimits(event.target.checked)}
                            className="mt-0.5 h-4 w-4 flex-shrink-0 accent-am-navy"
                          />
                          <span className="min-w-0 flex-1 leading-relaxed text-black/65">
                            <span className="font-semibold text-black">Ignorer les limites physiques</span> (admin) : portes,
                            tiroirs, penderies et étagères de toute taille. Les cotes du meuble et la taille minimale
                            d&apos;une case restent imposées.
                          </span>
                        </label>
                        {liftedIssues.length > 0 && (
                          <ul className="mt-2 space-y-0.5 pl-7 leading-relaxed text-am-navy">
                            {liftedIssues.slice(0, 3).map((issue, index) => (
                              <li key={`${issue.zoneId}-${index}`}>Hors norme : {issue.message}</li>
                            ))}
                            {liftedIssues.length > 3 && <li>Et {liftedIssues.length - 3} autre(s) point(s).</li>}
                          </ul>
                        )}
                      </div>
                    )}

                    {hasZoneIssues && (
                      <div className="flex items-start gap-3 border border-am-wine/30 bg-am-wine/5 px-4 py-3" style={{ borderRadius: '2px' }} role="alert">
                        <IconInfoCircle className="mt-0.5 h-4 w-4 flex-shrink-0 text-am-wine" />
                        <div className="min-w-0 flex-1 text-xs leading-relaxed text-am-wine">
                          <p className="font-semibold">Ce meuble ne peut pas être fabriqué tel quel</p>
                          <ul className="mt-1 space-y-0.5">
                            {constraintIssues.slice(0, 3).map((issue, index) => (
                              <li key={`${issue.kind}-${issue.zoneId}-${index}`}>{issue.message}</li>
                            ))}
                            {constraintIssues.length > 3 && <li>Et {constraintIssues.length - 3} autre(s) point(s).</li>}
                          </ul>
                        </div>
                        <button
                          type="button"
                          onClick={fixZoneIssues}
                          className="flex-shrink-0 border border-am-wine px-3 py-1.5 text-[11px] font-medium text-am-wine transition-colors hover:bg-am-wine hover:text-white"
                          style={{ borderRadius: '2px' }}
                        >
                          Corriger
                        </button>
                      </div>
                    )}

                    <StepIntro
                      step={CONFIG_STEPS[activeStep - 1]}
                      total={LAST_STEP}
                      help={<StepHelp activeStep={activeStep} onGoToStep={goToStep} />}
                    />

                    {activeStep === STEP.DIMENSIONS && (
                      <div className="space-y-4">
                        {initialConfig && (
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={resetConfiguration}
                              className="flex items-center gap-2 border border-black/10 bg-white px-3 py-2 text-xs font-medium text-black/65 transition-colors hover:border-am-navy hover:text-black"
                              style={{ borderRadius: '2px' }}
                            >
                              <RotateCcw className="h-4 w-4" />
                              Réinitialiser au modèle par défaut
                            </button>
                          </div>
                        )}

                        <DimensionsPanel
                          width={width}
                          depth={depth}
                          height={height}
                          onWidthChange={setWidth}
                          onDepthChange={setDepth}
                          onHeightChange={setHeight}
                        />
                      </div>
                    )}

                    {activeStep === STEP.BASE_AND_EDGES && (
                      <>
                        <StepSection title="Plateau" aside="Pour tout le meuble">
                          <WorktopToggle
                            checked={worktop}
                            onChange={setWorktop}
                            mountingStyle={mountingStyle}
                            joint={worktopJoint}
                            onJointChange={setWorktopJoint}
                          />
                        </StepSection>

                        <StepSection title="Coins avant" aside="Pour tout le meuble">
                          <RoundedEdgesSelector
                            left={roundedLeft}
                            leftWidth={roundedLeftWidth}
                            leftDepth={roundedLeftDepth}
                            onLeftChange={setRoundedLeft}
                            onLeftWidthChange={setRoundedLeftWidth}
                            onLeftDepthChange={setRoundedLeftDepth}
                            right={roundedRight}
                            rightWidth={roundedRightWidth}
                            rightDepth={roundedRightDepth}
                            onRightChange={setRoundedRight}
                            onRightWidthChange={setRoundedRightWidth}
                            onRightDepthChange={setRoundedRightDepth}
                            furnitureDepthMm={depth}
                          />
                        </StepSection>

                        <StepSection title="Socle" aside="Pour tout le meuble">
                          <SocleSelector
                            value={socle}
                            onChange={setSocle}
                            height={socleHeight}
                            onHeightChange={setSocleHeight}
                            defonceHeight={plintheDefonceHeight}
                            defonceWidth={plintheDefonceWidth}
                            onDefonceHeightChange={setPlintheDefonceHeight}
                            onDefonceWidthChange={setPlintheDefonceWidth}
                          />
                        </StepSection>
                      </>
                    )}

                    {activeStep === STEP.DIVISION && (
                      <DivisionSteps
                        rootZone={rootZone}
                        selectedZoneIds={selectedZoneIds}
                        width={usableWidthMm}
                        height={height}
                        hasSocle={socle !== 'none'}
                        plinthHeightMm={plinthHeightMm(socle, socleHeight)}
                        hasWorktop={worktop}
                        onRootZoneChange={setRootZone}
                        onSelectedZoneIdsChange={setSelectedZoneIds}
                        openStep={divisionLevel}
                        onOpenStepChange={setDivisionLevel}
                      />
                    )}

                    {activeStep === STEP.DOORS && (
                      <>
                        <StepSection title="Montage des façades" aside="Pour tout le meuble">
                          <MountingStyleSelector value={mountingStyle} onChange={setMountingStyle} />
                        </StepSection>

                        <StepSection title="Portes & tiroirs" aside="Pour le compartiment sélectionné">
                          {selectedZoneIds.length === 0 ? (
                            <ZoneEmptyState>
                              Cliquez sur un compartiment du meuble pour lui poser une porte, un tiroir ou une niche.
                            </ZoneEmptyState>
                          ) : (
                            <ZoneEditor
                              {...zoneEditorProps}
                              hideDimensions
                              controlSections={['facades']}
                            />
                          )}
                          <p className="text-[11px] leading-relaxed text-black/65">
                            {/* Un simple clic sur un voisin l'ajoute à la sélection (handleZoneClick) : Maj n'est pas nécessaire */}
                            Astuce : pour poser une seule porte sur plusieurs compartiments, cliquez ensuite sur un compartiment
                            voisin (entouré de pointillés dans la vue 3D). La croix du petit menu efface la sélection pour recommencer.
                          </p>
                        </StepSection>
                      </>
                    )}

                    {activeStep === STEP.MATERIALS && (
                      <>
                        <MaterialSelector
                          materialsMap={materialsMap}
                          selectedMaterialKey={selectedMaterialLabel}
                          onMaterialChange={handleMaterialChange}
                          loading={materialsLoading}
                          componentColors={displayedComponentColors}
                          onComponentColorChange={handleComponentColorChange}
                          onApplyToAll={handleApplyColorToAll}
                          hiddenComponents={[
                            ...(zoneStats.doors === 0 ? (['doors'] as const) : []),
                            ...(zoneStats.drawers === 0 ? (['drawers'] as const) : []),
                            ...(!worktop ? (['worktop'] as const) : []),
                          ]}
                        />

                        {isSelectedZoneColorizable && selectedZone ? (
                          <StepSection
                            title={selectedIsNiche ? 'Une niche en particulier' : 'Une porte ou un tiroir en particulier'}
                            aside="Compartiment sélectionné"
                          >
                            <ZoneColorPicker
                              inline
                              zone={selectedZone}
                              materialsMap={materialsMap}
                              selectedMaterialKey={selectedMaterialLabel}
                              defaultColor={
                                selectedIsNiche
                                  ? nicheDefaultColor(displayedComponentColors.back.hex || color)
                                  : selectedFacadeDefault.hex || color
                              }
                              defaultImageUrl={selectedIsNiche ? null : selectedFacadeDefault.imageUrl ?? null}
                              defaultColorName={selectedIsNiche ? null : selectedFacadeDefaultName}
                              onColorChange={setZoneColor}
                              onClose={() => setSelectedZoneIds([])}
                            />
                          </StepSection>
                        ) : (
                          zoneStats.doors + zoneStats.drawers + zoneStats.niches > 0 && (
                            <p className="text-[11px] leading-relaxed text-black/65">
                              Astuce : cliquez sur{' '}
                              {[
                                zoneStats.doors > 0 && 'une porte',
                                zoneStats.drawers > 0 && 'un tiroir',
                                zoneStats.niches > 0 && 'une niche',
                              ]
                                .filter(Boolean)
                                .join(', ')
                                .replace(/, ([^,]*)$/, ' ou $1')}{' '}
                              du meuble pour lui donner une couleur différente.
                            </p>
                          )
                        )}
                      </>
                    )}

                    {activeStep === STEP.HANDLES && (
                      <StepSection title="Poignées" aside="Tout le meuble ou une façade">
                        {hasHandleFacades ? (
                          <HandleSelector
                            rootZone={rootZone}
                            selectedZone={selectedZoneIds.length === 1 ? selectedZone : null}
                            models={handleModels}
                            loading={handleModelsLoading}
                            defaults={handleDefaults}
                            onDefaultsChange={setHandleDefaults}
                            onRootZoneChange={setRootZone}
                            openingType={openingType}
                            onOpeningTypeChange={setOpeningType}
                          />
                        ) : (
                          <ZoneEmptyState>
                            Ce meuble n&apos;a ni porte ni tiroir à poignée : rien à choisir ici. Ajoutez des façades à
                            l&apos;étape Portes ou Tiroirs, ou passez aux finitions.
                          </ZoneEmptyState>
                        )}
                      </StepSection>
                    )}

                    {activeStep === STEP.FINISHES && (
                      <>
                        <StepSection title="Accessoires" aside="Pour le compartiment sélectionné">
                          {selectedZoneIds.length === 0 ? (
                            <ZoneEmptyState>
                              Cliquez sur un compartiment du meuble pour y ajouter un éclairage, une penderie ou un passe-câble, ou rendre mobile une étagère voisine.
                            </ZoneEmptyState>
                          ) : (
                            <ZoneEditor
                              {...zoneEditorProps}
                              hideDimensions
                              controlSections={['accessories']}
                            />
                          )}
                        </StepSection>

                        {/* Sur ordinateur, ce choix est sous le prix du pied de page (PriceDisplay) */}
                        <div className="lg:hidden">
                          <StepSection title="En kit ou posé par un artisan ?" aside="Pour tout le meuble">
                            <InstallationToggle
                              checked={installation}
                              onChange={setInstallation}
                              price={priceEstimate?.installation ?? null}
                            />
                          </StepSection>
                        </div>

                        <StepSection title="Récapitulatif">
                          <ConfigRecap
                            width={width}
                            depth={depth}
                            height={height}
                            finish={finish}
                            colorLabel={colorLabel}
                            colorHex={color}
                            colorImage={selectedColorImage}
                            facadeColorLabel={facadeColorLabel}
                            mountingStyle={mountingStyle}
                            socle={socle}
                            socleHeight={socleHeight}
                            worktop={worktop}
                            stats={zoneStats}
                            handles={handlesSummary}
                            installation={installation}
                            estimate={priceEstimate}
                            priceError={priceError}
                          />
                        </StepSection>

                        <ArViewSection
                          furniture={arFurniture}
                          configKey={arConfigKey}
                          disabledReason={hasZoneIssues ? "Corrigez d'abord le meuble : il ne peut pas être fabriqué tel quel." : null}
                        />
                      </>
                    )}
                  </div>

                  <div className="-mx-4 flex items-center justify-between gap-3 border-t border-black/10 bg-am-paper px-4 py-3 sm:-mx-6 sm:px-6 sticky bottom-[69px] z-10 lg:bottom-0">
                    <button
                      type="button"
                      onClick={() => goToStep((activeStep - 1) as ConfigStep)}
                      disabled={activeStep === STEP.DIMENSIONS}
                      className="flex items-center gap-1.5 border border-black/10 px-4 py-2.5 text-xs font-medium text-black/65 transition-colors hover:border-am-navy hover:text-black disabled:cursor-not-allowed disabled:opacity-40"
                      style={{ borderRadius: '2px' }}
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Retour
                    </button>
                    {/* Dernière étape : le bouton du pied de page (prix + enregistrer) est l'action finale, pas besoin d'un second bouton identique */}
                    {activeStep < LAST_STEP && (
                      <button
                        type="button"
                        onClick={() => goToStep((activeStep + 1) as ConfigStep)}
                        className="flex items-center gap-1.5 bg-am-navy px-5 py-2.5 text-xs font-medium text-white transition-colors hover:bg-am-navy/90"
                        style={{ borderRadius: '2px' }}
                      >
                        Suivant : {CONFIG_STEPS[activeStep].label}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="hidden flex-shrink-0 border-t border-black/10 bg-am-paper px-6 py-4 lg:block">
                  <PriceDisplay
                    estimate={priceEstimate}
                    error={priceError}
                    savedQuote={isEditMode ? savedQuote : null}
                    installation={installation}
                    onInstallationChange={setInstallation}
                    onAddToCart={(isAdminCreateModel || isAdminEditModel) ? () => setIsCreateModelDialogOpen(true) : validateConfiguration}
                    isAdmin={isAdmin}
                    isAdminCreateModel={isAdminCreateModel}
                    isAdminEditModel={isAdminEditModel}
                  />
                </div>
              </>
            )}
          </div>
        </div>

        {!isViewMode && (
          <div className="fixed bottom-0 left-0 right-0 z-50 border-t border-black/10 bg-am-paper px-4 py-3 lg:hidden">
            <div className="flex items-center justify-between gap-3">
              <div className="flex-shrink-0">
                <span className="eyebrow text-black/65">Prix estimé</span>
                {priceError ? (
                  <div className="text-lg font-medium tracking-[-0.03em] text-am-wine">Prix indisponible</div>
                ) : (
                  <>
                    <div className="text-xl font-medium tracking-[-0.03em] text-black">
                      {priceEstimate ? formatPriceRange(priceEstimate) : '…'}
                    </div>
                    {/* La livraison n'est pas dans le prix du meuble : elle s'ajoute au panier */}
                    {priceEstimate && priceEstimate.delivery !== null && priceEstimate.delivery > 0 && (
                      <p className="text-[11px] text-black/65">+ livraison {formatPrice(priceEstimate.delivery)}</p>
                    )}
                  </>
                )}
              </div>
              {(!isAdminCreateModel && !isAdminEditModel) ? (
                <button
                  type="button"
                  onClick={validateConfiguration}
                  className="flex h-11 flex-1 max-w-[240px] items-center justify-center gap-2 bg-am-wine text-sm font-medium text-white transition-colors hover:bg-am-wine/90"
                  style={{ borderRadius: '2px' }}
                >
                  <Box className="h-4 w-4" />
                  <span>
                    {(isEditMode && editingConfigId) ? 'Enregistrer' : (isAdmin ? 'Terminer' : 'Valider')}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsCreateModelDialogOpen(true)}
                  className="flex h-11 flex-1 max-w-[200px] items-center justify-center gap-2 bg-am-navy text-sm font-medium text-white transition-colors hover:bg-am-navy/90"
                  style={{ borderRadius: '2px' }}
                >
                  <IconPlus className="h-4 w-4" />
                  <span>{isAdminEditModel ? 'Mettre à jour le modèle' : 'Enregistrer le modèle'}</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Fermer la fenêtre sans choisir laissait le configurateur en attente (initialConfigApplied jamais vrai) : plus aucune
          génération 3D ni sauvegarde. La croix vaut « Ignorer » ; un clic à côté ou Échap ne ferment pas, pour ne pas
          effacer une session par mégarde. */}
      <Dialog open={showRestoreDialog} onOpenChange={(open) => !open && discardPendingRestore()}>
        <DialogContent
          className="bg-white"
          onInteractOutside={(event) => event.preventDefault()}
          onEscapeKeyDown={(event) => event.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle>Reprendre votre session ?</DialogTitle>
            <DialogDescription>
              Une configuration non enregistrée a été trouvée pour ce modèle. 
              Voulez-vous la restaurer pour reprendre là où vous en étiez ?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex gap-2 sm:gap-0">
            <Button 
              variant="outline" 
              onClick={discardPendingRestore}
              className="border-black/10 text-black/65 hover:bg-am-mist/30 hover:text-black"
            >
              Ignorer
            </Button>
            <Button 
              onClick={applyPendingRestore}
              className="bg-am-navy text-white hover:bg-am-navy/90"
            >
              Restaurer ma session
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ProjectRequestDialog
        open={showRequestDialog}
        onOpenChange={setShowRequestDialog}
        getShare={shareCurrentConfiguration}
        price={priceError ? null : priceEstimate?.price ?? null}
        unavailableReason={priceError}
      />

      {showModelCreatedModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 px-4">
          <div className="max-w-md w-full bg-white shadow-2xl" style={{ borderRadius: '4px' }}>
            <div className="p-6 sm:p-8">
              <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center bg-amber-100" style={{ borderRadius: '50%' }}>
                {isAdminEditModel ? <IconEdit className="h-8 w-8 text-amber-600" /> : <IconPlus className="h-8 w-8 text-amber-600" />}
              </div>

              <h2 className="mb-4 text-center text-2xl text-black">
                {isAdminEditModel ? 'Modèle mis à jour !' : 'Modèle créé avec succès !'}
              </h2>
              <p className="mb-6 text-center text-base text-black/65">
                {isAdminEditModel 
                  ? <>Le modèle <span className="font-semibold text-black">&quot;{modelForm.name}&quot;</span> a été mis à jour avec succès dans le catalogue.</>
                  : <>Votre nouveau modèle <span className="font-semibold text-black">&quot;{modelForm.name}&quot;</span> a été ajouté au catalogue et est désormais visible par tous les clients.</>
                }
              </p>

              <div className="flex flex-col gap-3">
                <button
                  type="button"
                  onClick={() => goToAdmin('/dashboard?section=models')}
                  className="flex-1 bg-am-navy px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-am-navy/90"
                  style={{ borderRadius: '2px' }}
                >
                  Retour au catalogue
                </button>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setShowModelCreatedModal(false);
                      if (!isAdminEditModel) {
                        setModelForm({
                          name: '',
                          description: '',
                          category: 'dressing',
                          imageUrl: ''
                        });
                        resetConfiguration();
                      }
                    }}
                    className="border-2 border-black/10 bg-white px-4 py-3 text-sm font-medium text-black transition-colors hover:border-am-navy"
                    style={{ borderRadius: '2px' }}
                  >
                    {isAdminEditModel ? 'Continuer à modifier' : 'Créer un autre'}
                  </button>
                  <button
                    type="button"
                    onClick={() => goToAdmin('/dashboard')}
                    className="border-2 border-black/10 bg-white px-4 py-3 text-sm font-medium text-black transition-colors hover:border-am-navy"
                    style={{ borderRadius: '2px' }}
                  >
                    Dashboard
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {showConfirmationModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 px-4">
          <div className="max-w-md w-full bg-white shadow-2xl" style={{ borderRadius: '4px' }}>
            <div className="p-6 sm:p-8">
              <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center bg-green-100" style={{ borderRadius: '50%' }}>
                <svg className="h-8 w-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>

              {(isEditMode && editingConfigId) ? (
                <>
                  <h2 className="mb-4 text-center text-2xl text-black">
                    Configuration mise à jour !
                  </h2>
                  <p className="mb-6 text-center text-base text-black/65">
                    La configuration <span className="font-semibold text-black">&quot;{editingConfigName}&quot;</span> a été modifiée avec succès.
                  </p>
                </>
              ) : (
                <>
                  <h2 className="mb-4 text-center text-2xl text-black">
                    Configuration enregistrée !
                  </h2>
                  <p className="mb-6 text-center text-base text-black/65">
                    {customer?.civility === 'M' ? 'Monsieur' : customer?.civility === 'Mme' ? 'Madame' : ''}{' '}
                    <span className="font-semibold text-black">
                      {customer?.last_name}
                    </span>
                    , un menuisier va vous rappeler au plus vite pour valider votre projet et finaliser votre commande.
                  </p>
                </>
              )}

              {!(isEditMode && editingConfigId) && !isAdmin && (
                <div className="mb-6 border-t border-black/10 pt-4">
                  <p className="text-sm text-black/65">
                    <strong className="text-black">Prochaines étapes :</strong>
                  </p>
                  <ul className="mt-2 space-y-2 text-sm text-black/65">
                    <li className="flex items-start gap-2">
                      <span className="mt-0.5">📞</span>
                      <span>Notre menuisier vous contactera pour valider les détails du projet</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="mt-0.5">💳</span>
                      <span>Un lien de paiement sécurisé vous sera envoyé après validation</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="mt-0.5">🚚</span>
                      <span>Votre meuble sera fabriqué sur-mesure et livré chez vous</span>
                    </li>
                  </ul>
                </div>
              )}

              <div className="flex flex-col gap-3 sm:flex-row">
                {(isEditMode && editingConfigId) ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (isAdmin) goToAdmin('/dashboard?tab=configurations');
                        else router.push('/models');
                      }}
                      className="flex-1 bg-am-navy px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-am-navy/90"
                      style={{ borderRadius: '2px' }}
                    >
                      Retour aux configurations
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowConfirmationModal(false)}
                      className="flex-1 border-2 border-black/10 bg-white px-6 py-3 text-sm font-medium text-black transition-colors hover:border-am-navy"
                      style={{ borderRadius: '2px' }}
                    >
                      Continuer à modifier
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (isAdmin) goToAdmin('/dashboard');
                        else router.push('/models');
                      }}
                      className="flex-1 border-2 border-black/10 bg-white px-6 py-3 text-sm font-medium text-black transition-colors hover:border-am-navy"
                      style={{ borderRadius: '2px' }}
                    >
                      {isAdmin ? 'Retour au Dashboard' : 'Voir les modèles'}
                    </button>
                    <button
                      type="button"
                      onClick={() => router.push('/')}
                      className="flex-1 bg-am-navy px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-am-navy/90"
                      style={{ borderRadius: '2px' }}
                    >
                      Retour à l&apos;accueil
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {showErrorModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 px-4">
          <div className="max-w-md w-full bg-white shadow-2xl" style={{ borderRadius: '4px' }}>
            <div className="p-6 sm:p-8">
              <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center bg-red-100" style={{ borderRadius: '50%' }}>
                <svg className="h-8 w-8 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>

              <h2 className="mb-4 text-center text-2xl text-black">
                Erreur
              </h2>
              <div className="mb-6 text-center text-base text-black/65 whitespace-pre-line">
                {errorMessage}
              </div>

              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowErrorModal(false)}
                  className="bg-am-navy px-8 py-3 text-sm font-medium text-white transition-colors hover:bg-am-navy/90"
                  style={{ borderRadius: '2px' }}
                >
                  Fermer
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </LimitRulesProvider>
  );
}

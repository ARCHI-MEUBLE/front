import type { GetServerSideProps } from "next";
import { Seo } from "@/components/Seo";
import { businessJsonLd, faqJsonLd, websiteJsonLd } from "@/lib/seo";
import { PUBLIC_PAGE_CACHE, fetchBackend } from "@/lib/backendServer";
import type { Category, FurnitureModel } from "@/lib/apiClient";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import type { RealisationData } from "@/components/realisations/RealisationCard";
import { HeroSection } from "@/components/home/HeroSection";
import { RealisationsBand, pickHomeRealisations } from "@/components/home/RealisationsBand";
import { ProjectTypes, buildProjectTiles, type ProjectTile } from "@/components/home/ProjectTypes";
import { HowItWorks } from "@/components/home/HowItWorks";
import { StartPaths } from "@/components/home/StartPaths";
import { TestimonialsSection } from "@/components/home/TestimonialsSection";
import { WorkshopSection } from "@/components/home/WorkshopSection";
import { FaqSection } from "@/components/home/FaqSection";
import { FinalCtaSection } from "@/components/home/FinalCtaSection";

interface HomePageProps {
  // Tuiles « Que voulez-vous aménager ? » : les catégories du carrousel de /models qui ont un modèle ; null si le
  // backend n'a pas répondu
  projectTiles: ProjectTile[] | null;
  // Bandeau des réalisations : les projets de la page /realisations ; null (ou vide) masque le bandeau
  realisations: RealisationData[] | null;
}

export const getServerSideProps: GetServerSideProps<HomePageProps> = async ({ res }) => {
  // Mêmes données que la page des modèles, pour que les tuiles et le carrousel montrent les mêmes catégories
  const [modelsResult, categoriesResult, realisationsResult] = await Promise.all([
    fetchBackend("/backend/api/models.php"),
    fetchBackend("/backend/api/categories.php?active=true"),
    fetchBackend("/backend/api/realisations.php"),
  ]);
  const models = modelsResult.status === "ok" ? (modelsResult.data as { models?: unknown })?.models : null;
  const categories = categoriesResult.status === "ok" ? (categoriesResult.data as { categories?: unknown })?.categories : null;
  const allRealisations = realisationsResult.status === "ok" ? (realisationsResult.data as { realisations?: unknown })?.realisations : null;
  // Une panne des réalisations ne doit pas faire perdre les tuiles, ni l'inverse
  const realisations = Array.isArray(allRealisations) ? pickHomeRealisations(allRealisations as RealisationData[]) : null;
  const projectTiles =
    Array.isArray(models) && Array.isArray(categories) ? buildProjectTiles(models as FurnitureModel[], categories as Category[]) : null;
  // Page mise en cache seulement si tout est arrivé : sinon une réponse incomplète resterait servie
  if (projectTiles && realisations) res.setHeader("Cache-Control", PUBLIC_PAGE_CACHE);
  return { props: { projectTiles, realisations } };
};

export default function HomePage({ projectTiles = null, realisations = null }: Partial<HomePageProps>) {
  return (
    <div className="flex min-h-screen min-w-0 flex-col overflow-x-hidden bg-am-paper font-sans">
      <Seo
        title="Meubles sur mesure à Lille — ArchiMeuble, menuisier"
        description="Menuisier à Lille, ArchiMeuble conçoit, fabrique et pose vos meubles sur mesure : dressing, bibliothèque, buffet, bureau, meuble TV. Devis gratuit et maquette 3D."
        path="/"
        jsonLd={[businessJsonLd(), websiteJsonLd(), faqJsonLd()]}
      />
      <Header />
      {/* Le parcours du visiteur : ce que nous faisons (sur mesure, à Lille), la preuve par les réalisations, le déroulé
          d'un projet, puis la façon de commencer (photo et devis d'abord, configurateur pour gagner du temps), son
          projet, la preuve que tout se règle, et ce qui rassure (avis, interlocuteur, zone, questions). */}
      <main className="flex flex-1 flex-col">
        <HeroSection />
        <RealisationsBand realisations={realisations} />
        <HowItWorks />
        <StartPaths />
        <ProjectTypes tiles={projectTiles} />
        <WorkshopSection />
        <TestimonialsSection />
        <FaqSection />
        <FinalCtaSection />
      </main>
      <Footer />
    </div>
  );
}
